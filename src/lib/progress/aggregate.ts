// Weekly / over-time aggregation (SPEC §13 Part A). Pure functions over
// already-fetched data — no prisma, no UI, no new storage — so every metric
// unit-tests in isolation. This is the ONE place the math lives; both the
// Progress charts and the Weekly Wrapped read its output, so the two can never
// disagree.

import { scoreDay } from "@/lib/goals/score";
import type { NutrientProfile } from "@/lib/food/types";
import type {
  AggregateGoal,
  DayMetric,
  DayNutrition,
  MacroPct,
  SeriesPoint,
  WeekAggregate,
  WeightTrend,
} from "./types";

/** Fallback sodium ceiling when the goal carries none (mg, the RDA default). */
const DEFAULT_SODIUM_CEILING = 2300;
/** Calories count as "hit" within this fraction of target, over or under. */
const CALORIE_BAND = 0.1;
/** Window (days) for the centered weight moving average. */
const WEIGHT_WINDOW = 7;

// --- Date helpers (string math, no timezone drift) -------------------------

/** Every calendar day in [from, to] inclusive, oldest first. */
export function enumerateDays(from: string, to: string): string[] {
  const out: string[] = [];
  const end = dayNumber(to);
  for (let n = dayNumber(from); n <= end; n++) out.push(dayFromNumber(n));
  return out;
}

/** YYYY-MM-DD → integer day count (days since the Unix epoch, UTC). */
export function dayNumber(date: string): number {
  const [y, m, d] = date.split("-").map(Number);
  return Math.round(Date.UTC(y, m - 1, d) / 86_400_000);
}

function dayFromNumber(n: number): string {
  return new Date(n * 86_400_000).toISOString().slice(0, 10);
}

// --- Generic numeric helpers ----------------------------------------------

/** Mean of a series' values, or null when empty. */
export function average(points: SeriesPoint[]): number | null {
  if (points.length === 0) return null;
  return points.reduce((s, p) => s + p.value, 0) / points.length;
}

/**
 * Centered moving average over a series. Each output point averages the values
 * within ±⌊window/2⌋ days (by date, so gaps don't shift the window). Smooths the
 * daily water/sodium bounce that would otherwise whipsaw a raw weight line.
 */
export function movingAverage(
  points: SeriesPoint[],
  window: number,
): SeriesPoint[] {
  if (points.length === 0) return [];
  const half = Math.floor(window / 2);
  return points.map((p, i) => {
    const center = dayNumber(p.date);
    let sum = 0;
    let count = 0;
    // Scan neighbours within the date window (points are date-sorted).
    for (let j = i; j >= 0 && center - dayNumber(points[j].date) <= half; j--) {
      sum += points[j].value;
      count++;
    }
    for (
      let j = i + 1;
      j < points.length && dayNumber(points[j].date) - center <= half;
      j++
    ) {
      sum += points[j].value;
      count++;
    }
    return { date: p.date, value: sum / count };
  });
}

/**
 * Net change across the range from a least-squares line fit (slope × span),
 * NOT raw last − first. Using the fit means a single heavy/light weigh-in at an
 * endpoint can't dominate the reported change. null with fewer than 2 points.
 */
export function linregNetChange(points: SeriesPoint[]): number | null {
  const n = points.length;
  if (n < 2) return null;
  const xs = points.map((p) => dayNumber(p.date));
  const x0 = xs[0];
  const mx = xs.reduce((s, x) => s + (x - x0), 0) / n;
  const my = points.reduce((s, p) => s + p.value, 0) / n;
  let num = 0;
  let den = 0;
  for (let i = 0; i < n; i++) {
    const dx = xs[i] - x0 - mx;
    num += dx * (points[i].value - my);
    den += dx * dx;
  }
  if (den === 0) return null; // all readings on the same day
  const slope = num / den;
  return slope * (xs[n - 1] - x0);
}

export function weightTrend(raw: SeriesPoint[]): WeightTrend {
  return {
    raw,
    smoothed: movingAverage(raw, WEIGHT_WINDOW),
    netChange: linregNetChange(raw),
  };
}

// --- Per-day metrics -------------------------------------------------------

function ratio(value: number | null, target: number): number | null {
  if (value === null || target <= 0) return null;
  return value / target;
}

function macroPct(totals: NutrientProfile, g: AggregateGoal): MacroPct {
  return {
    kcal: ratio(totals.energy_kcal, g.macroTargets.kcal),
    protein: ratio(totals.protein_g, g.macroTargets.protein_g),
    carbs: ratio(totals.carbs_g, g.macroTargets.carbs_g),
    fat: ratio(totals.fat_g, g.macroTargets.fat_g),
  };
}

/** Mean of clamp(pct,0,1) over the macros with data; null when none. */
function macroCompletion(pct: MacroPct): number | null {
  const present = [pct.kcal, pct.protein, pct.carbs, pct.fat].filter(
    (v): v is number => v !== null,
  );
  if (present.length === 0) return null;
  const sum = present.reduce((s, v) => s + Math.min(Math.max(v, 0), 1), 0);
  return sum / present.length;
}

export function dayMetric(
  day: DayNutrition,
  goal: AggregateGoal,
  sodiumCeiling: number,
): DayMetric {
  const pct = macroPct(day.totals, goal);
  const score = scoreDay(day.totals, goal.microTargets);

  const underMin = score.micros.filter((m) => m.status === "low").map((m) => m.key);
  const overMax = score.micros
    .filter((m) => m.status === "high" || m.status === "over")
    .map((m) => m.key);

  const sodium = day.totals.sodium_mg;
  const protein = day.totals.protein_g;
  const kcal = day.totals.energy_kcal;

  return {
    date: day.date,
    macroPct: pct,
    macroCompletion: macroCompletion(pct),
    completeness: score.completeness,
    coverage: score.coverage,
    underMin,
    overMax,
    potassium_mg: day.totals.potassium_mg,
    sodium_mg: sodium,
    sodiumOverCeiling: sodium === null ? null : sodium > sodiumCeiling,
    hitProtein: protein === null ? null : protein >= goal.macroTargets.protein_g,
    hitCalories:
      kcal === null
        ? null
        : Math.abs(kcal - goal.macroTargets.kcal) <=
          goal.macroTargets.kcal * CALORIE_BAND,
  };
}

// --- Streaks ---------------------------------------------------------------

/** Consecutive logged days ending exactly at `to` (0 if `to` isn't logged). */
export function currentStreak(loggedDates: Set<string>, to: string): number {
  let streak = 0;
  for (let n = dayNumber(to); loggedDates.has(dayFromNumber(n)); n--) streak++;
  return streak;
}

/** Longest run of consecutive logged days anywhere in the range. */
export function longestStreak(loggedDates: Set<string>): number {
  let best = 0;
  for (const date of loggedDates) {
    // Only start counting from a run's first day (no predecessor).
    if (loggedDates.has(dayFromNumber(dayNumber(date) - 1))) continue;
    let run = 0;
    for (let n = dayNumber(date); loggedDates.has(dayFromNumber(n)); n++) run++;
    best = Math.max(best, run);
  }
  return best;
}

// --- K:Na (ratio of TOTALS, not mean of ratios) ----------------------------

/**
 * Weekly potassium:sodium balance as (Σ potassium) ÷ (Σ sodium) over days that
 * carry sodium data. Deliberately NOT the mean of per-day ratios: one very
 * low-sodium day would spike a per-day ratio and distort the average, whereas
 * ratio-of-totals reflects the real weekly balance. null when no day had sodium.
 */
export function knaRatioOfTotals(days: DayNutrition[]): number | null {
  let sumK = 0;
  let sumNa = 0;
  let any = false;
  for (const d of days) {
    if (d.totals.sodium_mg === null) continue; // skip — never divide by missing
    any = true;
    sumNa += d.totals.sodium_mg;
    sumK += d.totals.potassium_mg ?? 0;
  }
  if (!any || sumNa <= 0) return null;
  return sumK / sumNa;
}

// --- Top-level assembly ----------------------------------------------------

export interface AggregateInput {
  from: string;
  to: string;
  /** Logged days only (each with real summed totals), any order. */
  nutrition: DayNutrition[];
  weight: SeriesPoint[];
  sleep: SeriesPoint[];
  water: SeriesPoint[];
  goal: AggregateGoal;
}

export function aggregateWeek(input: AggregateInput): WeekAggregate {
  const { from, to, goal } = input;
  const sodiumCeiling =
    goal.microTargets.sodium_mg?.max ?? DEFAULT_SODIUM_CEILING;

  const nutrition = [...input.nutrition].sort((a, b) =>
    a.date < b.date ? -1 : a.date > b.date ? 1 : 0,
  );
  const perDay = nutrition.map((d) => dayMetric(d, goal, sodiumCeiling));

  const totalDays = enumerateDays(from, to).length;
  const loggedDates = new Set(nutrition.map((d) => d.date));

  const macroCompletionSeries: SeriesPoint[] = perDay
    .filter((d) => d.macroCompletion !== null)
    .map((d) => ({ date: d.date, value: d.macroCompletion! * 100 }));
  const microCompletenessSeries: SeriesPoint[] = perDay.map((d) => ({
    date: d.date,
    value: d.completeness * 100,
  }));

  const bestDay = perDay.reduce<{ date: string; completeness: number } | null>(
    (best, d) =>
      best === null || d.completeness > best.completeness
        ? { date: d.date, completeness: d.completeness }
        : best,
    null,
  );

  const sortedWeight = [...input.weight].sort((a, b) =>
    a.date < b.date ? -1 : 1,
  );

  const kcalDays = nutrition
    .map((d) => d.totals.energy_kcal)
    .filter((v): v is number => v !== null);
  const avgDailyKcal =
    kcalDays.length === 0
      ? null
      : kcalDays.reduce((s, v) => s + v, 0) / kcalDays.length;

  return {
    range: { from, to, days: totalDays },
    loggedDays: nutrition.length,
    adherence: totalDays === 0 ? 0 : nutrition.length / totalDays,

    perDay,
    weight: weightTrend(sortedWeight),
    sleep: input.sleep,
    water: input.water,
    macroCompletionSeries,
    microCompletenessSeries,

    sleepAvg: average(input.sleep),
    waterAvg: average(input.water),
    avgDailyKcal,

    currentStreak: currentStreak(loggedDates, to),
    longestStreak: longestStreak(loggedDates),
    daysHitProtein: perDay.filter((d) => d.hitProtein === true).length,
    daysHitCalories: perDay.filter((d) => d.hitCalories === true).length,
    bestDay,

    knaAvg: knaRatioOfTotals(nutrition),
    daysOverSodium: perDay.filter((d) => d.sodiumOverCeiling === true).length,
    sodiumCeiling,
  };
}
