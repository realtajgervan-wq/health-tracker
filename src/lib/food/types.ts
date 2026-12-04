// Canonical food types (SPEC.md §4). Field names match prisma/schema.prisma's
// NutrientProfile model exactly — the normalizers, cache, and Goal.microTargets
// all key on them.

/**
 * Per-100g nutrient profile. `null` means "source had no data for this
 * nutrient"; `0` means "measured as zero". Micronutrient-completeness scoring
 * (Phase 3) depends on that distinction, so normalizers must never coerce a
 * missing value to 0.
 */
export interface NutrientProfile {
  energy_kcal: number | null;
  protein_g: number | null;
  carbs_g: number | null;
  fat_g: number | null;
  fiber_g: number | null;
  sugar_g: number | null;
  sat_fat_g: number | null;

  vitamin_a_mcg: number | null;
  vitamin_c_mg: number | null;
  vitamin_d_mcg: number | null;
  vitamin_e_mg: number | null;
  vitamin_k_mcg: number | null;
  thiamin_mg: number | null;
  riboflavin_mg: number | null;
  niacin_mg: number | null;
  b6_mg: number | null;
  folate_mcg: number | null;
  b12_mcg: number | null;
  calcium_mg: number | null;
  iron_mg: number | null;
  magnesium_mg: number | null;
  phosphorus_mg: number | null;
  potassium_mg: number | null;
  sodium_mg: number | null;
  zinc_mg: number | null;
  copper_mg: number | null;
  selenium_mcg: number | null;
  manganese_mg: number | null;
  omega3_g: number | null;
}

export type NutrientKey = keyof NutrientProfile;

export const NUTRIENT_KEYS: NutrientKey[] = [
  "energy_kcal",
  "protein_g",
  "carbs_g",
  "fat_g",
  "fiber_g",
  "sugar_g",
  "sat_fat_g",
  "vitamin_a_mcg",
  "vitamin_c_mg",
  "vitamin_d_mcg",
  "vitamin_e_mg",
  "vitamin_k_mcg",
  "thiamin_mg",
  "riboflavin_mg",
  "niacin_mg",
  "b6_mg",
  "folate_mcg",
  "b12_mcg",
  "calcium_mg",
  "iron_mg",
  "magnesium_mg",
  "phosphorus_mg",
  "potassium_mg",
  "sodium_mg",
  "zinc_mg",
  "copper_mg",
  "selenium_mcg",
  "manganese_mg",
  "omega3_g",
];

export function emptyProfile(): NutrientProfile {
  return Object.fromEntries(
    NUTRIENT_KEYS.map((k) => [k, null]),
  ) as unknown as NutrientProfile;
}

export interface ServingOption {
  label: string;
  grams: number;
}

export type FoodSource = "usda" | "off" | "custom" | "quick";

/** Output of the normalization layer; shape mirrors the Food table. */
export interface NormalizedFood {
  source: FoodSource;
  sourceId: string;
  name: string;
  brand: string | null;
  /** Always contains at least a "100 g" fallback option. */
  servingOptions: ServingOption[];
  defaultServingG: number;
  per100g: NutrientProfile;
  /** The source's category (USDA food category, Open Food Facts category
   *  tags), for the food icon. Absent/null when the source has none. */
  category?: string | null;
}

/**
 * The four values the Food cache requires (non-null in the DB schema). Foods
 * missing any of these are still returned to callers but are not cached.
 */
export function hasCoreMacros(p: NutrientProfile): boolean {
  return (
    p.energy_kcal !== null &&
    p.protein_g !== null &&
    p.carbs_g !== null &&
    p.fat_g !== null
  );
}
