// Display names + units for scored micronutrients (the table the old MicroPanel
// used), shared by the home Contributors card and the "one big thing" copy.

import type { NutrientKey } from "@/lib/food/types";

export const MICRO_DISPLAY: Partial<Record<NutrientKey, [label: string, unit: string]>> = {
  fiber_g: ["fiber", "g"],
  vitamin_a_mcg: ["vitamin A", "mcg"],
  vitamin_c_mg: ["vitamin C", "mg"],
  vitamin_d_mcg: ["vitamin D", "mcg"],
  vitamin_e_mg: ["vitamin E", "mg"],
  vitamin_k_mcg: ["vitamin K", "mcg"],
  thiamin_mg: ["thiamin", "mg"],
  riboflavin_mg: ["riboflavin", "mg"],
  niacin_mg: ["niacin", "mg"],
  b6_mg: ["vitamin B6", "mg"],
  folate_mcg: ["folate", "mcg"],
  b12_mcg: ["vitamin B12", "mcg"],
  calcium_mg: ["calcium", "mg"],
  iron_mg: ["iron", "mg"],
  magnesium_mg: ["magnesium", "mg"],
  phosphorus_mg: ["phosphorus", "mg"],
  potassium_mg: ["potassium", "mg"],
  sodium_mg: ["sodium", "mg"],
  zinc_mg: ["zinc", "mg"],
  copper_mg: ["copper", "mg"],
  selenium_mcg: ["selenium", "mcg"],
  manganese_mg: ["manganese", "mg"],
  omega3_g: ["omega-3", "g"],
};

/** [label, unit] for a micro; falls back to the raw key with no unit. */
export function microDisplay(key: NutrientKey): [string, string] {
  return MICRO_DISPLAY[key] ?? [key, ""];
}

/** Sentence-case a label for the start of a sentence ("vitamin C" → "Vitamin C"). */
export function capitalize(label: string): string {
  return label.charAt(0).toUpperCase() + label.slice(1);
}
