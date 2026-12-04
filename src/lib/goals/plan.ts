// Goal-based targets (onboarding and "Update my goal"). Pure functions only:
// everything the planner screen shows comes from planTargets(), so the
// numbers, the guardrails and the copy that explains them can't drift apart.
//
// Method
// - Maintenance: Mifflin-St Jeor BMR × activity factor, or the person's own
//   number when they know it ("I know my maintenance calories").
// - Calories: maintenance ± what the weekly pace needs, at ~7,700 kcal per kg
//   (the same constant the adaptive coach uses).
// - Protein: 1.6-2.2 g/kg, higher on a cut and when lifting. For a BMI of 30
//   or more it's sized on the weight at BMI 27 instead, so it tracks lean
//   mass rather than total weight.
// - Fat: at least 0.7 g/kg (same reference weight), or 25% of calories if
//   that's more. Carbs fill the rest.
//
// Guardrails (non-negotiable)
// - Under 18: maintenance only. No goal weight, no pace.
// - Pace caps: lose ≤ 1% of bodyweight a week, gain ≤ 0.5% (the coach's caps).
// - Calorie floor: never below 1,500 (men) / 1,200 (women), never below BMR.
// - No loss goal that lands under BMI 18.5, and no loss plan at all when BMI
//   is already under 18.5.

import { ACTIVITY_FACTORS, mifflinStJeor } from "./suggest";
import type { ActivityLevel, MacroTargets, Sex } from "./types";
import {
  BULK_MAX_PCT_PER_WEEK,
  CUT_MAX_PCT_PER_WEEK,
  KCAL_PER_KG,
} from "@/lib/progress/coach";

export type GoalType = "lose" | "maintain" | "gain";
export type PaceId = "slow" | "moderate" | "fast";
/** How often they lift (resistance training). */
export type LiftFreq = "none" | "1-2" | "3-4" | "5+";

export const ADULT_AGE = 18;
export const MIN_HEALTHY_BMI = 18.5;
export const PROTEIN_MIN_G_PER_KG = 1.6;
export const PROTEIN_MAX_G_PER_KG = 2.2;
export const FAT_FLOOR_G_PER_KG = 0.7;
const FAT_SHARE = 0.25;
/** BMI from which protein and fat are sized on a reference weight. */
const REFERENCE_FROM_BMI = 30;
const REFERENCE_BMI = 27;

export const CALORIE_FLOOR: Record<Sex, number> = { male: 1500, female: 1200 };

/** Pace presets and slider bounds, %bodyweight per week. */
export const PACE: Record<"lose" | "gain", { presets: Record<PaceId, number>; min: number; max: number; step: number }> = {
  lose: { presets: { slow: 0.25, moderate: 0.5, fast: 0.75 }, min: 0.1, max: CUT_MAX_PCT_PER_WEEK, step: 0.05 },
  gain: { presets: { slow: 0.1, moderate: 0.25, fast: 0.4 }, min: 0.05, max: BULK_MAX_PCT_PER_WEEK, step: 0.05 },
};

/** Sensible bounds for a self-reported maintenance figure. */
export const MAINTENANCE_RANGE = { min: 1000, max: 6000 } as const;

export interface PlanInput {
  age: number;
  sex: Sex;
  heightCm: number;
  weightKg: number;
  activityLevel: ActivityLevel;
  lifts: LiftFreq;
  goal: GoalType;
  /** Optional target weight (lose/gain only). */
  goalWeightKg: number | null;
  /** Requested pace, %bodyweight/week (lose/gain only). */
  pacePct: number | null;
  /** "I know my maintenance calories". */
  maintenanceKcal: number | null;
}

export type GoalIssue =
  | "minor" // under 18: maintenance only
  | "low_bmi_now" // already under BMI 18.5: no loss plan
  | "goal_below_healthy" // goal weight would be under BMI 18.5
  | "goal_wrong_side"; // goal weight isn't in the chosen direction

export interface ProjectionPoint {
  week: number;
  kg: number;
}

export interface Plan {
  /** The goal actually planned (a blocked loss plan falls back to maintain). */
  goal: GoalType;
  issue: GoalIssue | null;
  bmr: number;
  maintenance: number;
  maintenanceSource: "estimate" | "yours";
  /** Effective pace, %bodyweight/week (0 for maintain). */
  pacePct: number;
  /** The requested pace was above the cap and was lowered to it. */
  paceCapped: boolean;
  paceCapPct: number | null;
  /** Signed planned change, kg/week (after any calorie floor). */
  kgPerWeek: number;
  floor: number;
  /** Calories were raised to the floor ("minimum" or "bmr"), or null. */
  flooredBy: "minimum" | "bmr" | null;
  targets: MacroTargets;
  proteinPerKg: number;
  /** The weight protein and fat are sized on (kg). */
  referenceKg: number;
  goalWeightKg: number | null;
  /** The lowest goal weight that keeps BMI at 18.5 or above. */
  minHealthyKg: number;
  weeksToGoal: number | null;
  projection: ProjectionPoint[];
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

/** Protein per kg: 1.6 base, more for a cut and for lifting, capped at 2.2. */
export function proteinPerKg(goal: GoalType, lifts: LiftFreq): number {
  const base = goal === "lose" ? 1.8 : PROTEIN_MIN_G_PER_KG;
  const lifting = lifts === "none" ? 0 : lifts === "1-2" ? 0.2 : 0.4;
  return Math.min(PROTEIN_MAX_G_PER_KG, Math.max(PROTEIN_MIN_G_PER_KG, base + lifting));
}

/** Protein and fat are sized on this weight (see header). */
export function referenceWeightKg(weightKg: number, heightCm: number): number {
  return bmi(weightKg, heightCm) >= REFERENCE_FROM_BMI
    ? Math.min(weightKg, weightAtBmi(REFERENCE_BMI, heightCm))
    : weightKg;
}

/** Split calories into macros: protein set, fat ≥ floor, carbs the rest. */
export function splitMacros(kcal: number, proteinG: number, fatFloorG: number): MacroTargets {
  const protein_g = round(proteinG);
  let fat_g = round(Math.max(fatFloorG, (FAT_SHARE * kcal) / 9));
  let carbs_g = (kcal - protein_g * 4 - fat_g * 9) / 4;
  if (carbs_g < 0) {
    fat_g = round(fatFloorG);
    carbs_g = Math.max(0, (kcal - protein_g * 4 - fat_g * 9) / 4);
  }
  return { kcal: round(kcal), protein_g, carbs_g: round(carbs_g), fat_g };
}

export function kcalFromMacros(m: Pick<MacroTargets, "protein_g" | "carbs_g" | "fat_g">): number {
  return m.protein_g * 4 + m.carbs_g * 4 + m.fat_g * 9;
}

export function presetFor(goal: "lose" | "gain", pacePct: number): PaceId | null {
  const hit = (Object.entries(PACE[goal].presets) as [PaceId, number][]).find(([, v]) => Math.abs(v - pacePct) < 1e-6);
  return hit ? hit[0] : null;
}

/** Which word best describes a pace (for copy), even between presets. */
export function paceBand(goal: "lose" | "gain", pacePct: number): PaceId {
  const p = PACE[goal].presets;
  if (pacePct <= (p.slow + p.moderate) / 2) return "slow";
  if (pacePct < (p.moderate + p.fast) / 2) return "moderate";
  return "fast";
}

function issueFor(input: PlanInput): GoalIssue | null {
  if (input.age < ADULT_AGE) return "minor";
  if (input.goal === "lose" && bmi(input.weightKg, input.heightCm) < MIN_HEALTHY_BMI) return "low_bmi_now";
  const g = input.goalWeightKg;
  if (g == null || input.goal === "maintain") return null;
  if (input.goal === "lose" && g >= input.weightKg) return "goal_wrong_side";
  if (input.goal === "gain" && g <= input.weightKg) return "goal_wrong_side";
  if (input.goal === "lose" && bmi(g, input.heightCm) < MIN_HEALTHY_BMI) return "goal_below_healthy";
  return null;
}

const MAX_PROJECTION_WEEKS = 104;

export function planTargets(input: PlanInput): Plan {
  const issue = issueFor(input);
  // A blocked plan never runs a deficit: minors and low BMI get maintenance.
  // A goal weight on the wrong side or below a healthy BMI keeps the
  // direction but drops the goal weight until it's fixed.
  const goal: GoalType = issue === "minor" || issue === "low_bmi_now" ? "maintain" : input.goal;
  const goalWeightKg = goal === "maintain" || issue === "goal_wrong_side" || issue === "goal_below_healthy" ? null : input.goalWeightKg;

  const bmr = mifflinStJeor(input);
  const own = input.maintenanceKcal;
  const ownValid = own != null && own >= MAINTENANCE_RANGE.min && own <= MAINTENANCE_RANGE.max;
  const maintenance = ownValid ? own : maintenanceEstimate(input);

  let pacePct = 0;
  let paceCapped = false;
  let paceCapPct: number | null = null;
  if (goal !== "maintain") {
    const b = PACE[goal];
    paceCapPct = b.max;
    const requested = input.pacePct != null && input.pacePct > 0 ? input.pacePct : b.presets.moderate;
    paceCapped = requested > b.max + 1e-9;
    pacePct = Math.min(Math.max(requested, b.min), b.max);
  }

  const sign = goal === "lose" ? -1 : goal === "gain" ? 1 : 0;
  const weeklyKg = (input.weightKg * pacePct) / 100;
  const rawKcal = maintenance + (sign * weeklyKg * KCAL_PER_KG) / 7;

  const sexFloor = CALORIE_FLOOR[input.sex];
  const floor = Math.max(sexFloor, Math.round(bmr));
  let kcal = rawKcal;
  let flooredBy: Plan["flooredBy"] = null;
  if (kcal < floor) {
    kcal = floor;
    flooredBy = Math.round(bmr) > sexFloor ? "bmr" : "minimum";
  }
  kcal = round(kcal, 10);

  // The pace the calories actually support (a floor slows a cut).
  const kgPerWeek = goal === "maintain" ? 0 : ((kcal - maintenance) * 7) / KCAL_PER_KG;

  const referenceKg = referenceWeightKg(input.weightKg, input.heightCm);
  const perKg = proteinPerKg(goal, input.lifts);
  const targets = splitMacros(kcal, perKg * referenceKg, FAT_FLOOR_G_PER_KG * referenceKg);

  let weeksToGoal: number | null = null;
  const projection: ProjectionPoint[] = [];
  if (goalWeightKg != null && Math.abs(kgPerWeek) > 1e-6) {
    const distance = goalWeightKg - input.weightKg;
    if (Math.sign(distance) === Math.sign(kgPerWeek)) {
      weeksToGoal = Math.abs(distance / kgPerWeek);
      const weeks = Math.min(Math.ceil(weeksToGoal), MAX_PROJECTION_WEEKS);
      for (let w = 0; w <= weeks; w++) {
        const kg = input.weightKg + kgPerWeek * w;
        projection.push({ week: w, kg: kgPerWeek < 0 ? Math.max(kg, goalWeightKg) : Math.min(kg, goalWeightKg) });
      }
    }
  }

  return {
    goal,
    issue,
    bmr,
    maintenance,
    maintenanceSource: ownValid ? "yours" : "estimate",
    pacePct,
    paceCapped,
    paceCapPct,
    kgPerWeek,
    floor,
    flooredBy,
    targets,
    proteinPerKg: perKg,
    referenceKg,
    goalWeightKg,
    minHealthyKg: Math.ceil(weightAtBmi(MIN_HEALTHY_BMI, input.heightCm) * 10) / 10,
    weeksToGoal,
    projection,
  };
}

/** Bounds for the "yours" editor, so customising can't break the guardrails. */
export function editorBounds(plan: Plan, weightKg: number) {
  const ref = plan.referenceKg;
  // Cut and gain modes keep protein at ≥ 1.6 g/kg (the coach floors it there).
  const proteinMin = round((plan.goal === "maintain" ? 0.8 : PROTEIN_MIN_G_PER_KG) * ref, 5);
  return {
    kcal: { min: plan.floor, max: round(Math.max(plan.maintenance + 1500, plan.targets.kcal + 500), 10) },
    protein: { min: proteinMin, max: Math.max(proteinMin + 5, round(3 * Math.max(ref, weightKg * 0.6), 5)) },
    fat: { min: Math.ceil(FAT_FLOOR_G_PER_KG * ref), max: Math.max(Math.ceil(FAT_FLOOR_G_PER_KG * ref) + 5, round(2.5 * ref, 5)) },
    carbs: { min: 0, max: 900 },
  };
}

/**
 * Apply one edit to the user's targets, keeping calories = sum of macros and
 * calories at or above the floor. Editing calories moves carbs; editing a
 * macro moves calories (and carbs give way if that would cross the floor).
 */
export function editTargets(
  current: MacroTargets,
  field: keyof MacroTargets,
  value: number,
  floor: number,
): MacroTargets {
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

/** %/week → the rate the goal row stores (both modes are %/week). */
export function storedRate(plan: Plan): number | null {
  return plan.goal === "maintain" ? null : Math.round(plan.pacePct * 100) / 100;
}

export function goalModeFor(goal: GoalType): "cut" | "maintain" | "lean_bulk" {
  return goal === "lose" ? "cut" : goal === "gain" ? "lean_bulk" : "maintain";
}

export function goalTypeFor(mode: "cut" | "maintain" | "lean_bulk"): GoalType {
  return mode === "cut" ? "lose" : mode === "lean_bulk" ? "gain" : "maintain";
}
