// Goal DTOs shared by the /api/goals route handler and the dashboard UI.
// Shapes mirror the Goal model's JSON columns (SPEC.md §4).

import type { NutrientKey } from "@/lib/food/types";

export interface MacroTargets {
  kcal: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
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

export interface GoalDTO {
  macroTargets: MacroTargets;
  microTargets: MicroTargets;
}
