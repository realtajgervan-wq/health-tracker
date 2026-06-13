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

export type PresetId = "skin" | "debloat" | "general";

export const PRESET_IDS: PresetId[] = ["skin", "debloat", "general"];

export function isPresetId(value: unknown): value is PresetId {
  return PRESET_IDS.includes(value as PresetId);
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
}
