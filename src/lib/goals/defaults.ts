// Default Goal seeded for Phase 3 so the dashboard has something to render
// against. Phase 4 builds the editing UI and personalizes by age/sex from
// UserProfile; until then these are generic-adult reference values.
//
// Micro mins are RDA/AI for a generic adult (NIH ODS DRI tables, adult 19–50,
// male values where sex-split — Phase 4 selects properly). Maxes are included
// only where SPEC.md §6 calls for upper guidance: fat-soluble vitamins A/D/E
// and minerals iron/zinc/selenium (ULs), plus sodium, which is a ceiling with
// no min at all. Units match the canonical nutrient keys (mg/mcg/g).

import type { MacroTargets, MicroTargets } from "./types";

// ~2,200 kcal generic-adult day; 140p/250c/73f ≈ 2,217 kcal by Atwater.
export const DEFAULT_MACRO_TARGETS: MacroTargets = {
  kcal: 2200,
  protein_g: 140,
  carbs_g: 250,
  fat_g: 73,
};

export const DEFAULT_MICRO_TARGETS: MicroTargets = {
  vitamin_a_mcg: { min: 900, max: 3000 },
  vitamin_c_mg: { min: 90 },
  vitamin_d_mcg: { min: 15, max: 100 },
  vitamin_e_mg: { min: 15, max: 1000 },
  vitamin_k_mcg: { min: 120 },
  thiamin_mg: { min: 1.2 },
  riboflavin_mg: { min: 1.3 },
  niacin_mg: { min: 16 },
  b6_mg: { min: 1.3 },
  folate_mcg: { min: 400 },
  b12_mcg: { min: 2.4 },
  calcium_mg: { min: 1000 },
  iron_mg: { min: 8, max: 45 },
  magnesium_mg: { min: 400 },
  phosphorus_mg: { min: 700 },
  potassium_mg: { min: 3400 },
  sodium_mg: { max: 2300 },
  zinc_mg: { min: 11, max: 40 },
  copper_mg: { min: 0.9 },
  selenium_mcg: { min: 55, max: 400 },
  manganese_mg: { min: 2.3 },
  omega3_g: { min: 1.6 },
};
