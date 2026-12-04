// Food cache (SPEC.md §4): every fetched + normalized food is upserted into
// the Food table keyed on (source, sourceId), so logging in Phase 2 is instant
// and offline-tolerant, and USDA rate limits stay irrelevant in practice.

import { prisma } from "@/lib/db";
import type { Prisma } from "@/generated/prisma/client";
import {
  hasCoreMacros,
  NUTRIENT_KEYS,
  type FoodSource,
  type NormalizedFood,
  type NutrientProfile,
} from "./types";

/** NormalizedFood plus its internal Food.id once cached (null if uncacheable). */
export type CachedFood = NormalizedFood & { id: string | null };

/**
 * Upsert one normalized food. Foods missing any core macro (the DB requires
 * energy/protein/carbs/fat non-null — null means the source didn't report
 * them) are returned uncached rather than stored with invented zeros.
 */
export async function cacheFood(
  food: NormalizedFood,
  opts: { ownerId?: string } = {},
): Promise<CachedFood> {
  const p = food.per100g;
  if (!hasCoreMacros(p)) return { ...food, id: null };

  const profileData = {
    ...p,
    energy_kcal: p.energy_kcal!,
    protein_g: p.protein_g!,
    carbs_g: p.carbs_g!,
    fat_g: p.fat_g!,
  };

  const foodData = {
    name: food.name,
    brand: food.brand,
    // Prisma's Json input type requires an index signature that plain
    // interfaces don't carry; the array is JSON-safe by construction.
    servingOptions: food.servingOptions as unknown as Prisma.InputJsonValue,
    defaultServingG: food.defaultServingG,
    category: food.category ?? null,
  };

  const row = await prisma.food.upsert({
    where: {
      source_sourceId: { source: food.source, sourceId: food.sourceId },
    },
    create: {
      source: food.source,
      sourceId: food.sourceId,
      // Set only for custom foods; the shared cache stays owner-less.
      ownerId: opts.ownerId ?? null,
      ...foodData,
      per100g: { create: profileData },
    },
    update: {
      ...foodData,
      per100g: {
        upsert: { create: profileData, update: profileData },
      },
    },
  });

  return { ...food, id: row.id };
}

export async function cacheFoods(foods: NormalizedFood[]): Promise<CachedFood[]> {
  const cached: CachedFood[] = [];
  for (const food of foods) cached.push(await cacheFood(food));
  return cached;
}

/** Canonical profile from a stored NutrientProfile row (drops row ids). */
export function profileFromRow(
  stored: Record<keyof NutrientProfile, number | null>,
): NutrientProfile {
  return Object.fromEntries(
    NUTRIENT_KEYS.map((k) => [k, stored[k]]),
  ) as unknown as NutrientProfile;
}

/** Serve a barcode from cache without hitting Open Food Facts again. */
export async function getCachedFood(
  source: FoodSource,
  sourceId: string,
): Promise<CachedFood | null> {
  const row = await prisma.food.findUnique({
    where: { source_sourceId: { source, sourceId } },
    include: { per100g: true },
  });
  if (!row || !row.per100g) return null;

  const profile = profileFromRow(row.per100g);

  return {
    id: row.id,
    source: row.source,
    sourceId: row.sourceId,
    name: row.name,
    brand: row.brand,
    servingOptions:
      row.servingOptions as unknown as NormalizedFood["servingOptions"],
    defaultServingG: row.defaultServingG,
    per100g: profile,
    category: row.category,
  };
}
