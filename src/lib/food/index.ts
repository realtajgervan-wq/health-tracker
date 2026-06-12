// Phase 1 public API (SPEC.md §5): searchFoods + lookupBarcode, both
// normalized to the canonical per-100g profile and cached into Food.

import { cacheFoods, cacheFood, getCachedFood, type CachedFood } from "./cache";
import { lookupOffBarcode } from "./off";
import { hasCoreMacros } from "./types";
import { searchUsdaFoods } from "./usda";

export type { CachedFood } from "./cache";
export type {
  NormalizedFood,
  NutrientKey,
  NutrientProfile,
  ServingOption,
} from "./types";

/**
 * Search whole/generic foods via USDA; results are normalized and cached.
 * Records without core macros (some in-progress Foundation entries have no
 * proximate amounts at all) are dropped — they can't be logged or cached.
 */
export async function searchFoods(query: string): Promise<CachedFood[]> {
  const foods = await searchUsdaFoods(query);
  return cacheFoods(foods.filter((f) => hasCoreMacros(f.per100g)));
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
