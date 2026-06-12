// Display formatting for nutrient values (tabular-nums everywhere, §8).

import type { NutrientKey } from "@/lib/food/types";

export function fmt(value: number | null, decimals = 0): string {
  if (value === null) return "—";
  return value.toLocaleString("en-US", {
    minimumFractionDigits: 0,
    maximumFractionDigits: decimals,
  });
}

/** Micros adapt precision to magnitude: 0.38 mcg vs 358 mg. */
export function fmtMicro(value: number | null): string {
  if (value === null) return "—";
  return fmt(value, value < 1 ? 2 : value < 10 ? 1 : 0);
}

/** Micronutrients shown in the add-food preview, in SPEC §4 order. */
export const MICRO_LABELS: Array<[NutrientKey, string, string]> = [
  ["fiber_g", "fiber", "g"],
  ["sugar_g", "sugar", "g"],
  ["sat_fat_g", "sat fat", "g"],
  ["vitamin_a_mcg", "vit A", "mcg"],
  ["vitamin_c_mg", "vit C", "mg"],
  ["vitamin_d_mcg", "vit D", "mcg"],
  ["vitamin_e_mg", "vit E", "mg"],
  ["vitamin_k_mcg", "vit K", "mcg"],
  ["thiamin_mg", "thiamin", "mg"],
  ["riboflavin_mg", "riboflavin", "mg"],
  ["niacin_mg", "niacin", "mg"],
  ["b6_mg", "B6", "mg"],
  ["folate_mcg", "folate", "mcg"],
  ["b12_mcg", "B12", "mcg"],
  ["calcium_mg", "calcium", "mg"],
  ["iron_mg", "iron", "mg"],
  ["magnesium_mg", "magnesium", "mg"],
  ["phosphorus_mg", "phosphorus", "mg"],
  ["potassium_mg", "potassium", "mg"],
  ["sodium_mg", "sodium", "mg"],
  ["zinc_mg", "zinc", "mg"],
  ["copper_mg", "copper", "mg"],
  ["selenium_mcg", "selenium", "mcg"],
  ["manganese_mg", "manganese", "mg"],
  ["omega3_g", "omega-3", "g"],
];
