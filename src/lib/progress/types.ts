// Shapes for the weekly/over-time aggregation layer (SPEC §13 Part A). Pure
// data — the math lives in ./aggregate, computed entirely from already-logged
// data (no new storage). Feeds both the Progress charts and the Weekly Wrapped
// so the numbers can never disagree between the two.

import type { NutrientKey, NutrientProfile } from "@/lib/food/types";
import type { MacroTargets, MicroTargets } from "@/lib/goals/types";

/** A single day's summed nutrient totals (null = no data for that nutrient). */
export interface DayNutrition {
  date: string; // YYYY-MM-DD
  totals: NutrientProfile;
}

/** A {date, value} point — structurally the chart's ChartPoint. */
export interface SeriesPoint {
  date: string;
  value: number;
}

/** The goal context the aggregation scores against (subset of GoalDTO). */
export interface AggregateGoal {
  macroTargets: MacroTargets;
  microTargets: MicroTargets;
  /** Weight goal line (kg); null if unset. Used only for "toward goal" framing. */
  weightTargetKg?: number | null;
}

/** Per-macro share of goal for a day (null when that macro had no data). */
export interface MacroPct {
  kcal: number | null;
  protein: number | null;
  carbs: number | null;
  fat: number | null;
}

/** Everything derived for ONE logged day. */
export interface DayMetric {
  date: string;
  macroPct: MacroPct;
  /** Average of clamp(pct,0,1) across macros with data — overeating never
   *  inflates "completion". null when no macro data. */
  macroCompletion: number | null;
  /** Micro completeness 0..1 (share of tracked mins met), from scoreDay. */
  completeness: number;
  coverage: number;
  /** Tracked micros that ran under their min today (real gaps). */
  underMin: NutrientKey[];
  /** Micros over upper guidance / ceiling-only over their max today. */
  overMax: NutrientKey[];
  potassium_mg: number | null;
  sodium_mg: number | null;
  /** Did the day exceed the sodium ceiling? null when sodium unlogged. */
  sodiumOverCeiling: boolean | null;
  /** True if the day hit its protein min (totals.protein ≥ target). */
  hitProtein: boolean | null;
  /** True if calories landed within ±10% of target (over OR under). */
  hitCalories: boolean | null;
}

/** Smoothed weight trend + net change over the range. */
export interface WeightTrend {
  /** Centered moving-average line for the chart (never raw endpoints). */
  smoothed: SeriesPoint[];
  /** Raw points, for reference / scatter if ever needed. */
  raw: SeriesPoint[];
  /** Net change across the range from a least-squares fit (kg). null < 2 pts. */
  netChange: number | null;
}

/** The full range aggregate consumed by the Progress charts + Weekly Wrapped. */
export interface WeekAggregate {
  range: { from: string; to: string; days: number };
  loggedDays: number;
  /** days logged ÷ days in range (0..1). */
  adherence: number;

  perDay: DayMetric[]; // logged days only, oldest first

  // Chart series (numeric points only; gaps for unlogged days)
  weight: WeightTrend;
  sleep: SeriesPoint[];
  water: SeriesPoint[];
  macroCompletionSeries: SeriesPoint[]; // % per logged day
  microCompletenessSeries: SeriesPoint[]; // % per logged day

  // Averages
  sleepAvg: number | null;
  waterAvg: number | null;
  /** Mean energy (kcal) across logged days with calorie data; null when none.
   *  Feeds the Part B adaptive-coaching TDEE estimate. */
  avgDailyKcal: number | null;

  // Wins
  currentStreak: number; // consecutive logged days ending at `to`
  longestStreak: number;
  daysHitProtein: number;
  daysHitCalories: number;
  bestDay: { date: string; completeness: number } | null;

  // Balance
  /** Ratio of the week's TOTAL potassium to TOTAL sodium (not mean-of-ratios),
   *  over days with sodium data. null when no day carried sodium. */
  knaAvg: number | null;
  daysOverSodium: number;
  /** Sodium ceiling used for the day flags + count (mg). */
  sodiumCeiling: number;
}
