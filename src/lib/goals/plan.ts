// Goal planner engine, v2 (onboarding and "Update my goal"). Pure functions:
// every number the planner shows comes from planTargets(), so the targets,
// the guardrails and the words that explain them can't drift apart.
//
// What's research and what's coaching guidance is spelled out in
// planCopy.ts ("Why these numbers"); the short version:
// - Maintenance: Mifflin-St Jeor (research) × an activity factor (coaching),
//   or the person's own number.
// - Calories: maintenance ± what the pace needs at ~7,700 kcal per kg (a rule
//   of thumb; the weekly coach corrects it against real logs).
// - Muscle-gain pace by training experience (coaching guidance, not trial
//   results): ~1-1.5% of bodyweight a month when new to lifting, 0.5-1% after
//   1-3 years, 0.25-0.5% after 3+. The weekly caps (gain 0.5%, loss 1%) are
//   safety limits only, never defaults.
// - Protein: a range, not one number. 1.6 g/kg (~0.73 g/lb) is where trials
//   stop finding extra muscle (Morton et al. 2018); ~1 g/lb is a common
//   ceiling. Sized on current weight, goal weight or a lean estimate.
// - Fat: at least ~0.3 g/lb and 20% of calories (default ~0.4 g/lb or 25%).
//   Carbs fill the rest, with a training minimum when there's room.
//
// Guardrails (non-negotiable)
// - Under 18: maintenance only. No goal weight, no pace.
// - Calorie floor: never below 1,500 (men) / 1,200 (women), never below BMR.
// - No loss goal under BMI 18.5, and no loss plan when BMI is already under it.

import { ACTIVITY_FACTORS, mifflinStJeor, proteinFloorWeightKg, PROTEIN_FLOOR_G_PER_KG } from "./suggest";
import type { ActivityLevel, MacroTargets, Sex } from "./types";
import { BULK_MAX_PCT_PER_WEEK, CUT_MAX_PCT_PER_WEEK, KCAL_PER_KG } from "@/lib/progress/coach";

export const KG_PER_LB = 0.45359237;
export const WEEKS_PER_MONTH = 30.44 / 7;

/** What they told us they want. */
export type MainGoal = "build" | "lose" | "recomp" | "track";
/** What the plan actually is (a minor or a blocked loss plan becomes maintain). */
export type PlanGoal = "build" | "lose" | "recomp" | "maintain";
/** Years of consistent lifting: under 1, 1-3, 3+. */
export type Experience = "new" | "some" | "seasoned";
export type ProteinBase = "current" | "goal" | "lean";
export type PaceBand = "slow" | "moderate" | "fast";

export const ADULT_AGE = 18;
export const MIN_HEALTHY_BMI = 18.5;
export const CALORIE_FLOOR: Record<Sex, number> = { male: 1500, female: 1200 };
export const MAINTENANCE_RANGE = { min: 1000, max: 6000 } as const;

/** Muscle-gain pace by experience, % of bodyweight per MONTH (coaching guidance). */
export const GAIN_PACE: Record<Experience, { min: number; max: number; default: number }> = {
  new: { min: 1, max: 1.5, default: 1.25 },
  some: { min: 0.5, max: 1, default: 0.75 },
  seasoned: { min: 0.25, max: 0.5, default: 0.375 },
};
/** Gain slider, %/month. The top is the weekly safety cap. */
export const GAIN_SLIDER = { min: 0.25, max: Math.floor(BULK_MAX_PCT_PER_WEEK * WEEKS_PER_MONTH * 20) / 20, step: 0.05 };
/** Loss pace, % of bodyweight per WEEK. */
export const LOSS_PACE = { presets: { slow: 0.25, moderate: 0.5, fast: 0.75 }, min: 0.1, max: CUT_MAX_PCT_PER_WEEK, step: 0.05 };

/** Protein presets, g per lb of the chosen base weight. */
export const PROTEIN_G_PER_LB = { evidenceMin: 0.73, high: 1.0, sliderMax: 1.2 } as const;
export const FAT = { floorGPerLb: 0.3, defaultGPerLb: 0.4, floorShare: 0.2, defaultShare: 0.25 } as const;
/** Carb minimum when there's room: ~2 g/kg for lifters (coaching), else 100 g. */
export const CARB_MIN = { liftingGPerKg: 2, other: 100 } as const;

export interface PlanInput {
  age: number;
  sex: Sex;
  heightCm: number;
  weightKg: number;
  activityLevel: ActivityLevel;
  /** Resistance-training days per week (0-7). */
  liftDays: number;
  experience: Experience;
  goal: MainGoal;
  goalWeightKg: number | null;
  /** Build: % bodyweight per month. Lose: % per week. Null → the default for them. */
  pace: number | null;
  proteinBase: ProteinBase | null;
  /** g per lb of the base weight; null → recommended. */
  proteinGPerLb: number | null;
  /** "I know my maintenance calories". */
  maintenanceKcal: number | null;
}

export type GoalIssue = "minor" | "low_bmi_now" | "goal_below_healthy" | "goal_wrong_side";

export interface ProjectionPoint {
  week: number;
  /** Expected path, and the slower / faster ends of the range. */
  kg: number;
  slowKg: number;
  fastKg: number;
}

export interface Plan {
  goal: PlanGoal;
  issue: GoalIssue | null;
  bmr: number;
  maintenance: number;
  maintenanceSource: "estimate" | "yours";
  pace: {
    /** In the unit the person sees: %/month for build, %/week for lose; 0 otherwise. */
    value: number;
    unit: "month" | "week" | null;
    pctPerWeek: number;
    /** Signed kg/week the calories support (after any floor). */
    kgPerWeek: number;
    defaultValue: number | null;
    min: number;
    max: number;
    /** The safety cap, in the same unit. */
    cap: number | null;
    capped: boolean;
    band: PaceBand | null;
    /** Build: is the pace inside the guidance range for their experience? */
    inGuidance: boolean | null;
  };
  energy: {
    kcal: number;
    /** Signed surplus/deficit vs maintenance, kcal/day and % of maintenance. */
    delta: number;
    deltaPct: number;
    floor: number;
    flooredBy: "minimum" | "bmr" | null;
  };
  protein: {
    grams: number;
    gPerLb: number;
    base: ProteinBase;
    baseKg: number;
    recommendedGPerLb: number;
    sliderMin: number;
    /** Raised to 1.6 g/kg of (reference) bodyweight, the training-mode floor. */
    floored: boolean;
    floorG: number;
  };
  fat: { grams: number; floorG: number };
  carbs: { grams: number; minG: number; belowMin: boolean };
  targets: MacroTargets;
  goalWeightKg: number | null;
  minHealthyKg: number;
  leanEstimateKg: number;
  weeksToGoal: number | null;
  /** Faster and slower ends of the estimate; null = beyond the projection horizon. */
  weeksRange: { fast: number | null; slow: number | null } | null;
  projection: ProjectionPoint[];
  /** Build only: rough share of gained weight that's lean tissue (coaching estimate). */
  leanShare: { min: number; max: number } | null;
  mode: "cut" | "maintain" | "lean_bulk";
  /** What the goal row stores as targetRate (%/week), or null. */
  storedRate: number | null;
}

const round = (n: number, to = 1) => Math.round(n / to) * to;

export function bmi(weightKg: number, heightCm: number): number {
  const m = heightCm / 100;
  return weightKg / (m * m);
}

export function weightAtBmi(target: number, heightCm: number): number {
  const m = heightCm / 100;
  return target * m * m;
}

export function maintenanceEstimate(input: Pick<PlanInput, "age" | "sex" | "heightCm" | "weightKg" | "activityLevel">): number {
  return mifflinStJeor(input) * ACTIVITY_FACTORS[input.activityLevel];
}

/**
 * A lean estimate of bodyweight: lean mass from the Boer formula, scaled to a
 * typical lean body-fat (15% men, 25% women), never above current weight.
 * An estimate for sizing protein, not a target.
 */
export function leanEstimateKg(sex: Sex, weightKg: number, heightCm: number): number {
  const lbm = sex === "male" ? 0.407 * weightKg + 0.267 * heightCm - 19.2 : 0.252 * weightKg + 0.473 * heightCm - 48.3;
  const est = lbm / (sex === "male" ? 0.85 : 0.75);
  return Math.min(weightKg, Math.max(est, weightKg * 0.6));
}

export function isMinor(age: number): boolean {
  return age < ADULT_AGE;
}

/** Recommended protein, g/lb, by goal and whether they lift. */
export function recommendedProteinGPerLb(goal: PlanGoal, lifting: boolean, minor: boolean): number {
  if (minor) return lifting ? PROTEIN_G_PER_LB.evidenceMin : 0.55;
  if (!lifting) return goal === "maintain" ? 0.6 : 0.8;
  return 0.9;
}

export function defaultPace(goal: "build" | "lose", experience: Experience): number {
  return goal === "build" ? GAIN_PACE[experience].default : LOSS_PACE.presets.moderate;
}

export function gainBand(pctPerMonth: number, experience: Experience): PaceBand {
  const g = GAIN_PACE[experience];
  if (pctPerMonth < g.min - 1e-9) return "slow";
  if (pctPerMonth > g.max + 1e-9) return "fast";
  return pctPerMonth < g.default - 0.05 ? "slow" : pctPerMonth > g.default + 0.05 ? "fast" : "moderate";
}

export function lossBand(pctPerWeek: number): PaceBand {
  const p = LOSS_PACE.presets;
  if (pctPerWeek <= (p.slow + p.moderate) / 2) return "slow";
  if (pctPerWeek < (p.moderate + p.fast) / 2) return "moderate";
  return "fast";
}

/** Years of lifting an experience answer starts from (for the projection). */
const START_YEARS: Record<Experience, number> = { new: 0.25, some: 1.75, seasoned: 4 };
/** Typical gain pace (%/month) at a given training age; slows as they advance (coaching guidance). */
const PACE_CURVE: Array<[number, number]> = [
  [0, 1.5],
  [1, 1],
  [2.5, 0.6],
  [4, 0.375],
  [8, 0.25],
];
export function typicalGainPctPerMonth(trainingYears: number): number {
  const c = PACE_CURVE;
  if (trainingYears <= c[0][0]) return c[0][1];
  for (let i = 1; i < c.length; i++) {
    const [x1, y1] = c[i];
    const [x0, y0] = c[i - 1];
    if (trainingYears <= x1) return y0 + ((y1 - y0) * (trainingYears - x0)) / (x1 - x0);
  }
  return c[c.length - 1][1];
}

/** Rough lean share of a gain, by pace vs their guidance, experience and lifting (coaching estimate). */
export function leanShareRange(pctPerMonth: number, experience: Experience, liftDays: number): { min: number; max: number } {
  if (liftDays === 0) return { min: 0, max: 0.25 };
  const r = pctPerMonth / GAIN_PACE[experience].default;
  let range = r < 0.85 ? [0.5, 0.75] : r <= 1.15 ? [0.4, 0.65] : r <= 1.5 ? [0.3, 0.55] : [0.2, 0.45];
  if (experience === "seasoned") range = range.map((v) => Math.max(0.1, v - 0.1));
  if (liftDays <= 1) range = range.map((v) => Math.max(0.05, v - 0.1));
  return { min: range[0], max: range[1] };
}

function issueFor(input: PlanInput): GoalIssue | null {
  if (isMinor(input.age)) return "minor";
  if (input.goal === "lose" && bmi(input.weightKg, input.heightCm) < MIN_HEALTHY_BMI) return "low_bmi_now";
  const g = input.goalWeightKg;
  if (g == null || (input.goal !== "lose" && input.goal !== "build")) return null;
  if (input.goal === "lose" && g >= input.weightKg) return "goal_wrong_side";
  if (input.goal === "build" && g <= input.weightKg) return "goal_wrong_side";
  if (input.goal === "lose" && bmi(g, input.heightCm) < MIN_HEALTHY_BMI) return "goal_below_healthy";
  return null;
}

const HORIZON_WEEKS = 156;
const NO_GOAL_WEEKS = 26;

/** Weekly weights along a path; returns weeks to reach the goal (or null) and the series. */
function simulate(
  startKg: number,
  goalKg: number | null,
  weeklyPct: (week: number, kg: number) => number,
  direction: 1 | -1,
): { weeks: number | null; series: number[] } {
  const series = [startKg];
  let kg = startKg;
  const horizon = goalKg == null ? NO_GOAL_WEEKS : HORIZON_WEEKS;
  for (let w = 1; w <= horizon; w++) {
    const next = kg * (1 + (direction * weeklyPct(w, kg)) / 100);
    if (goalKg != null && (direction > 0 ? next >= goalKg : next <= goalKg)) {
      const frac = (goalKg - kg) / (next - kg);
      series.push(goalKg);
      return { weeks: w - 1 + frac, series };
    }
    kg = next;
    series.push(kg);
  }
  return { weeks: null, series };
}

export function planTargets(input: PlanInput): Plan {
  const issue = issueFor(input);
  const minor = issue === "minor";
  const goal: PlanGoal =
    minor || issue === "low_bmi_now" || input.goal === "track" ? "maintain" : input.goal;
  const directional = goal === "build" || goal === "lose";
  const goalWeightKg =
    !directional || issue === "goal_wrong_side" || issue === "goal_below_healthy" ? null : input.goalWeightKg;
  const lifting = input.liftDays > 0;

  const bmr = mifflinStJeor(input);
  const own = input.maintenanceKcal;
  const ownValid = own != null && own >= MAINTENANCE_RANGE.min && own <= MAINTENANCE_RANGE.max;
  const maintenance = ownValid ? own : maintenanceEstimate(input);

  // ---- pace ----
  let value = 0;
  let unit: Plan["pace"]["unit"] = null;
  let pctPerWeek = 0;
  let capped = false;
  let cap: number | null = null;
  let defaultValue: number | null = null;
  let min = 0;
  let max = 0;
  let band: PaceBand | null = null;
  let inGuidance: boolean | null = null;
  if (goal === "build") {
    unit = "month";
    defaultValue = GAIN_PACE[input.experience].default;
    cap = BULK_MAX_PCT_PER_WEEK * WEEKS_PER_MONTH;
    min = GAIN_SLIDER.min;
    max = GAIN_SLIDER.max;
    const requested = input.pace != null && input.pace > 0 ? input.pace : defaultValue;
    capped = requested > cap + 1e-9;
    value = Math.min(Math.max(requested, min), Math.min(max, cap));
    pctPerWeek = value / WEEKS_PER_MONTH;
    band = gainBand(value, input.experience);
    const g = GAIN_PACE[input.experience];
    inGuidance = value >= g.min - 1e-9 && value <= g.max + 1e-9;
  } else if (goal === "lose") {
    unit = "week";
    defaultValue = LOSS_PACE.presets.moderate;
    cap = LOSS_PACE.max;
    min = LOSS_PACE.min;
    max = LOSS_PACE.max;
    const requested = input.pace != null && input.pace > 0 ? input.pace : defaultValue;
    capped = requested > cap + 1e-9;
    value = Math.min(Math.max(requested, min), max);
    pctPerWeek = value;
    band = lossBand(value);
  }

  // ---- energy ----
  const sign = goal === "lose" ? -1 : goal === "build" ? 1 : 0;
  const weeklyKg = (input.weightKg * pctPerWeek) / 100;
  const rawKcal = maintenance + (sign * weeklyKg * KCAL_PER_KG) / 7;
  const sexFloor = CALORIE_FLOOR[input.sex];
  const floor = Math.max(sexFloor, Math.round(bmr));
  let kcal = rawKcal;
  let flooredBy: Plan["energy"]["flooredBy"] = null;
  if (kcal < floor) {
    kcal = floor;
    flooredBy = Math.round(bmr) > sexFloor ? "bmr" : "minimum";
  }
  // Round to 10 kcal, but never down through the floor.
  kcal = flooredBy ? Math.ceil(kcal / 10) * 10 : round(kcal, 10);
  // If the floor sits at or above maintenance, a loss plan can't set a
  // deficit: it holds steady instead of drifting the other way.
  const clampDir = (v: number) => (sign < 0 ? Math.min(0, v) : sign > 0 ? Math.max(0, v) : 0);
  const delta = clampDir(kcal - Math.round(maintenance));
  const kgPerWeek = clampDir(((kcal - maintenance) * 7) / KCAL_PER_KG);

  // ---- protein ----
  const lean = leanEstimateKg(input.sex, input.weightKg, input.heightCm);
  let base: ProteinBase = input.proteinBase ?? (bmi(input.weightKg, input.heightCm) >= 30 ? "lean" : "current");
  if (base === "goal" && goalWeightKg == null) base = "current";
  const baseKg = base === "goal" ? goalWeightKg! : base === "lean" ? lean : input.weightKg;
  const recommendedGPerLb = recommendedProteinGPerLb(goal, lifting, minor);
  const trainingMode = goal === "build" || goal === "lose";
  const sliderMin = trainingMode || lifting ? PROTEIN_G_PER_LB.evidenceMin : 0.5;
  const gPerLb = Math.min(
    PROTEIN_G_PER_LB.sliderMax,
    Math.max(sliderMin, input.proteinGPerLb ?? recommendedGPerLb),
  );
  const fromBase = gPerLb * (baseKg / KG_PER_LB);
  // The server keeps training-mode protein at ≥ 1.6 g/kg of (reference)
  // bodyweight; plan to the same floor so saved targets stay as shown.
  const floorG = trainingMode
    ? Math.round(PROTEIN_FLOOR_G_PER_KG * proteinFloorWeightKg(input.weightKg, input.heightCm))
    : 0;
  const proteinG = Math.round(Math.max(fromBase, floorG));
  const proteinFloored = trainingMode && floorG > Math.round(fromBase);

  // ---- fat and carbs ----
  const refLb = proteinFloorWeightKg(input.weightKg, input.heightCm) / KG_PER_LB;
  const fatFloorG = Math.ceil(Math.max(FAT.floorGPerLb * refLb, (FAT.floorShare * kcal) / 9));
  let fatG = Math.round(Math.max(FAT.defaultGPerLb * refLb, (FAT.defaultShare * kcal) / 9));
  const carbMinG = Math.round(
    lifting ? CARB_MIN.liftingGPerKg * proteinFloorWeightKg(input.weightKg, input.heightCm) : CARB_MIN.other,
  );
  let carbsG = (kcal - proteinG * 4 - fatG * 9) / 4;
  if (carbsG < carbMinG) {
    // Give carbs room by bringing fat toward its floor, never below it.
    const need = (carbMinG - carbsG) * 4;
    fatG = Math.max(fatFloorG, Math.round(fatG - need / 9));
    carbsG = (kcal - proteinG * 4 - fatG * 9) / 4;
  }
  carbsG = Math.max(0, Math.round(carbsG));
  const targets: MacroTargets = { kcal, protein_g: proteinG, carbs_g: carbsG, fat_g: fatG };

  // ---- projection ----
  let weeksToGoal: number | null = null;
  let weeksRange: Plan["weeksRange"] = null;
  const projection: ProjectionPoint[] = [];
  let leanShare: Plan["leanShare"] = null;
  if (directional) {
    const capWeek = goal === "build" ? BULK_MAX_PCT_PER_WEEK : CUT_MAX_PCT_PER_WEEK;
    const effectivePctWeek = (Math.abs(kgPerWeek) / input.weightKg) * 100;
    const dir = goal === "build" ? 1 : -1;
    let path: (factor: number) => (week: number) => number;
    if (goal === "build") {
      // The pace they chose relative to what's typical for their training
      // age, carried forward as they gain training years (so it slows).
      const scale = value / typicalGainPctPerMonth(START_YEARS[input.experience]);
      path = (factor) => (week) =>
        Math.min(capWeek, (typicalGainPctPerMonth(START_YEARS[input.experience] + week / 52) * scale * factor) / WEEKS_PER_MONTH);
      leanShare = leanShareRange(value, input.experience, input.liftDays);
    } else {
      path = (factor) => () => Math.min(capWeek, effectivePctWeek * factor);
    }
    if (effectivePctWeek > 1e-6) {
      const mid = simulate(input.weightKg, goalWeightKg, path(1), dir);
      const slow = simulate(input.weightKg, goalWeightKg, path(goal === "build" ? 0.7 : 0.75), dir);
      const fast = simulate(input.weightKg, goalWeightKg, path(goal === "build" ? 1.3 : 1.25), dir);
      const len = Math.max(mid.series.length, fast.series.length);
      const at = (s: number[], i: number) => s[Math.min(i, s.length - 1)];
      const n = goalWeightKg == null ? NO_GOAL_WEEKS + 1 : Math.min(len, HORIZON_WEEKS + 1);
      for (let w = 0; w < n; w++) {
        projection.push({ week: w, kg: at(mid.series, w), slowKg: at(slow.series, w), fastKg: at(fast.series, w) });
      }
      if (goalWeightKg != null) {
        weeksToGoal = mid.weeks;
        weeksRange = { fast: fast.weeks, slow: slow.weeks };
      }
    }
  }

  const mode = goal === "lose" ? "cut" : goal === "build" ? "lean_bulk" : "maintain";
  return {
    goal,
    issue,
    bmr,
    maintenance,
    maintenanceSource: ownValid ? "yours" : "estimate",
    pace: { value, unit, pctPerWeek, kgPerWeek, defaultValue, min, max, cap, capped, band, inGuidance },
    energy: { kcal, delta, deltaPct: maintenance > 0 ? (delta / maintenance) * 100 : 0, floor, flooredBy },
    protein: {
      grams: proteinG,
      gPerLb,
      base,
      baseKg,
      recommendedGPerLb,
      sliderMin,
      floored: proteinFloored,
      floorG,
    },
    fat: { grams: fatG, floorG: fatFloorG },
    carbs: { grams: carbsG, minG: carbMinG, belowMin: carbsG < carbMinG },
    targets,
    goalWeightKg,
    minHealthyKg: Math.ceil(weightAtBmi(MIN_HEALTHY_BMI, input.heightCm) * 10) / 10,
    leanEstimateKg: lean,
    weeksToGoal,
    weeksRange,
    projection,
    leanShare,
    mode,
    storedRate: directional ? Math.round(pctPerWeek * 100) / 100 : null,
  };
}

// ---------------------------------------------------------------- editing

export function kcalFromMacros(m: Pick<MacroTargets, "protein_g" | "carbs_g" | "fat_g">): number {
  return m.protein_g * 4 + m.carbs_g * 4 + m.fat_g * 9;
}

/** Bounds for the "yours" editor, so customising can't break the guardrails. */
export function editorBounds(plan: Plan) {
  const p = plan.protein;
  const proteinMin = Math.max(p.floorG, round(p.sliderMin * (p.baseKg / KG_PER_LB), 5));
  return {
    kcal: { min: plan.energy.floor, max: round(Math.max(plan.maintenance + 1500, plan.targets.kcal + 500), 10) },
    protein: { min: proteinMin, max: Math.max(proteinMin + 10, round(PROTEIN_G_PER_LB.sliderMax * (p.baseKg / KG_PER_LB) + 20, 5)) },
    fat: { min: plan.fat.floorG, max: Math.max(plan.fat.floorG + 10, round(plan.fat.floorG * 3, 5)) },
    carbs: { min: 0, max: 900 },
  };
}

/**
 * Apply one edit, keeping calories = sum of macros and calories at or above
 * the floor. Editing calories moves carbs; editing a macro moves calories
 * (and carbs give way if that would cross the floor).
 */
export function editTargets(current: MacroTargets, field: keyof MacroTargets, value: number, floor: number): MacroTargets {
  const next = { ...current, [field]: Math.max(0, Math.round(value)) };
  if (field === "kcal") {
    const kcal = Math.max(floor, next.kcal);
    const carbs = Math.max(0, Math.round((kcal - next.protein_g * 4 - next.fat_g * 9) / 4));
    return { ...next, carbs_g: carbs, kcal: kcalFromMacros({ ...next, carbs_g: carbs }) };
  }
  let kcal = kcalFromMacros(next);
  if (kcal < floor) {
    next.carbs_g = Math.max(next.carbs_g, Math.ceil((floor - next.protein_g * 4 - next.fat_g * 9) / 4));
    kcal = kcalFromMacros(next);
  }
  return { ...next, kcal };
}

export function mainGoalForMode(mode: "cut" | "maintain" | "lean_bulk"): MainGoal {
  return mode === "cut" ? "lose" : mode === "lean_bulk" ? "build" : "track";
}
