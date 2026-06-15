// Goal + profile DTOs shared by the API route handlers and the UI.
// Shapes mirror the Goal model's JSON columns and UserProfile (SPEC.md §4).

import type { NutrientKey } from "@/lib/food/types";

export interface MacroTargets {
  kcal: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
}

// String unions mirroring the prisma enums, safe to import client-side.
export type Sex = "male" | "female";
/** Adaptive-coaching goal mode (§13 Part B). */
export type GoalMode = "cut" | "maintain" | "lean_bulk";
export type ActivityLevel =
  | "sedentary"
  | "light"
  | "moderate"
  | "active"
  | "very_active";
export type UnitsPref = "metric" | "imperial";

export interface ProfileDTO {
  age: number;
  sex: Sex;
  heightCm: number;
  activityLevel: ActivityLevel;
  units: UnitsPref;
}

export type PresetId = "skin" | "debloat" | "general" | "clearSkin";

export const PRESET_IDS: PresetId[] = ["skin", "debloat", "general", "clearSkin"];

export function isPresetId(value: unknown): value is PresetId {
  return PRESET_IDS.includes(value as PresetId);
}

/**
 * A target on the RATIO of two nutrients' daily totals, by mass (§12). First
 * use: potassium:sodium. Surfaced in the focus strip only — deliberately kept
 * OUT of the completeness score (see derived.ts), so it never inflates or
 * deflates the headline number.
 */
export interface RatioTarget {
  id: string;
  numerator: NutrientKey;
  denominator: NutrientKey;
  /** Minimum acceptable numerator/denominator ratio by mass. */
  min: number;
  label: string;
}

/** Computed ratio for a day. `ratio`/`met` are null when either total is
 *  unknown or the denominator is 0 — never a misleading number (§12). */
export interface RatioResult {
  target: RatioTarget;
  ratio: number | null;
  met: boolean | null;
}

/**
 * A SOFT advisory ceiling (§12). Unlike a scored `max`, this never enters
 * microTargets or the completeness score and never renders as "over" — it only
 * surfaces an advisory note when exceeded. Used for total sugar, which is an
 * imperfect proxy (added vs whole-food), so it must stay a soft flag.
 */
export interface SoftCeiling {
  key: NutrientKey;
  /** Surface the note once the day's total exceeds this. */
  soft: number;
  unit: string;
  note: string;
}

/** Evaluated soft ceiling for a day; `over` is null when the total is unknown. */
export interface SoftCeilingResult {
  ceiling: SoftCeiling;
  value: number | null;
  over: boolean | null;
}

/**
 * Per-nutrient target. `min` is the adequacy floor (RDA/AI); `max` is upper
 * guidance (UL or ceiling). Sodium is max-only — it's a ceiling, never a
 * target to maximize (SPEC.md §6).
 */
export interface MicroTarget {
  min?: number;
  max?: number;
}

export type MicroTargets = Partial<Record<NutrientKey, MicroTarget>>;

/**
 * Resolved goal state (Phase 4). `microTargets` is the EFFECTIVE per-nutrient
 * target set the dashboard scores against, resolved in this order:
 * RDA/AI defaults from the profile → active preset adjustments → user
 * overrides LAST (an explicit override always wins; presets only adjust
 * nutrients the user hasn't overridden).
 */
export interface GoalDTO {
  macroTargets: MacroTargets;
  /** Effective targets — what the dashboard consumes. */
  microTargets: MicroTargets;
  /** RDA defaults + preset adjustments, ignoring overrides — what a nutrient
   *  resets to when its override is cleared. */
  microDefaults: MicroTargets;
  /** Sparse user overrides exactly as stored. */
  microOverrides: MicroTargets;
  activePresets: PresetId[];
  /** Optional weight goal line for the biometrics trend (kg); null if unset. */
  weightTargetKg: number | null;
  /** Adaptive-coaching goal mode (§13 Part B). Default "maintain". */
  mode: GoalMode;
  /** Target rate of change: cut → %/week of bodyweight; lean_bulk → lb/week;
   *  null/maintain → not applicable. */
  targetRate: number | null;
}
