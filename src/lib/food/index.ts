// Phase 1 public API (SPEC.md §5): searchFoods + lookupBarcode, both
// normalized to the canonical per-100g profile and cached into Food.

import { cacheFoods, cacheFood, getCachedFood, type CachedFood } from "./cache";
import { searchCustomFoods } from "./custom-store";
import { lookupOffBarcode } from "./off";
import { barcodeVariants, ownBarcodeSourceId } from "./barcode";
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
export { barcodeVariants, isBarcode, ownBarcodeSourceId } from "./barcode";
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

export type BarcodeResult =
  | { status: "found"; food: CachedFood }
  /** On Open Food Facts but without the four core macros: can't be logged. */
  | { status: "incomplete"; name: string; brand: string | null }
  | { status: "not_found" };

/**
 * Resolve a barcode for one user, trying every form of the code
 * (barcodeVariants): the user's own food for it first (made with "Add it
 * yourself"), then the shared Food cache, then Open Food Facts (world
 * database, so Canadian and US products resolve too).
 */
export async function lookupBarcode(userId: string, code: string): Promise<BarcodeResult> {
  const variants = barcodeVariants(code);

  for (const v of variants) {
    const own = await getCachedFood("custom", ownBarcodeSourceId(v, userId));
    if (own) return { status: "found", food: own };
  }
  for (const v of variants) {
    const cached = await getCachedFood("off", v);
    if (cached) return { status: "found", food: cached };
  }
  for (const v of variants) {
    const food = await lookupOffBarcode(v);
    if (!food) continue;
    const cached = await cacheFood(food);
    if (cached.id === null) return { status: "incomplete", name: food.name, brand: food.brand };
    return { status: "found", food: cached };
  }
  return { status: "not_found" };
}
