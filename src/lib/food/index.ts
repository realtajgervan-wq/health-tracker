// Phase 1 public API (SPEC.md §5): searchFoods + lookupBarcode, both
// normalized to the canonical per-100g profile and cached into Food.

import { cacheFoods, cacheFood, getCachedFood, type CachedFood } from "./cache";
import { searchCustomFoods } from "./custom-store";
import { lookupOffBarcode } from "./off";
import { hasCoreMacros } from "./types";
import { searchUsdaFoods } from "./usda";

export type { CachedFood } from "./cache";
export type {
  FoodSource,
  NormalizedFood,
  NutrientKey,
  NutrientProfile,
  ServingOption,
} from "./types";
export { parseCustomFoodInput, type CustomFoodInput } from "./custom";
export {
  createCustomFood,
  searchCustomFoods,
  updateCustomFood,
} from "./custom-store";

/**
 * Search foods: the user's own custom foods first (SPEC §11), then USDA. USDA results
 * are normalized and cached; records without core macros (some in-progress
 * Foundation entries have no proximate amounts at all) are dropped — they
 * can't be logged or cached. A USDA outage degrades to custom-only results
 * instead of failing the search — unless there are none to show.
 */
export async function searchFoods(userId: string, query: string): Promise<CachedFood[]> {
  const [custom, usda] = await Promise.all([
    searchCustomFoods(userId, query),
    searchUsdaFoods(query).then(
      (foods) => ({ foods }),
      (error) => ({ foods: null, error }),
    ),
  ]);
  if (usda.foods === null) {
    if (custom.length === 0) throw usda.error;
    console.error("searchUsdaFoods failed (serving custom only):", usda.error);
    return custom;
  }
  const cached = await cacheFoods(
    usda.foods.filter((f) => hasCoreMacros(f.per100g)),
  );
  return [...custom, ...cached];
}

/**
 * Resolve a barcode: Food cache first (OFF is crowd-sourced and rate-friendly,
 * but cached lookups also work offline), then Open Food Facts.
 */
export async function lookupBarcode(code: string): Promise<CachedFood | null> {
  const cached = await getCachedFood("off", code);
  if (cached) return cached;

  const food = await lookupOffBarcode(code);
  if (!food) return null;
  return cacheFood(food);
}
