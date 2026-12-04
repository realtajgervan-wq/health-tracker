// Custom-food persistence (SPEC.md §11): create/update/search against the
// same Food + NutrientProfile tables as fetched foods. Conversion and
// validation are pure functions in custom.ts.

import { randomUUID } from "node:crypto";
import { prisma } from "@/lib/db";
import type { Prisma } from "@/generated/prisma/client";
import { ownBarcodeSourceId } from "./barcode";
import { cacheFood, profileFromRow, type CachedFood } from "./cache";
import {
  customServingOptions,
  per100gFromServing,
  type CustomFoodInput,
} from "./custom";

/**
 * Create a custom food and return it cached (id non-null — core macros are
 * validated upstream) so the add flow can log it immediately. With a barcode
 * it's that user's own food for the code ("Add it yourself"): the sourceId
 * carries the user id, so it never collides with anyone else's, and saving
 * the same code again updates it.
 */
export async function createCustomFood(
  userId: string,
  input: CustomFoodInput,
): Promise<CachedFood> {
  return cacheFood(
    {
      source: "custom",
      sourceId: input.barcode ? ownBarcodeSourceId(input.barcode, userId) : randomUUID(),
      name: input.name,
      brand: input.brand,
      servingOptions: customServingOptions(input.servingGrams),
      defaultServingG: input.servingGrams,
      per100g: per100gFromServing(input.perServing, input.servingGrams),
    },
    { ownerId: userId },
  );
}

/**
 * Re-run the conversion and overwrite a custom food in place. Only foods with
 * source='custom' owned by `userId` are editable; returns null otherwise.
 */
export async function updateCustomFood(
  userId: string,
  id: string,
  input: CustomFoodInput,
): Promise<CachedFood | null> {
  // Only the owner can edit; anyone else's food is "not found".
  const existing = await prisma.food.findFirst({
    where: { id, source: "custom", ownerId: userId },
  });
  if (!existing) return null;

  const per100g = per100gFromServing(input.perServing, input.servingGrams);
  const profileData = {
    ...per100g,
    energy_kcal: per100g.energy_kcal!,
    protein_g: per100g.protein_g!,
    carbs_g: per100g.carbs_g!,
    fat_g: per100g.fat_g!,
  };
  const options = customServingOptions(input.servingGrams);

  const row = await prisma.food.update({
    where: { id, ownerId: userId },
    data: {
      name: input.name,
      brand: input.brand,
      // Same Json input cast as cache.ts: the array is JSON-safe by construction.
      servingOptions: options as unknown as Prisma.InputJsonValue,
      defaultServingG: input.servingGrams,
      per100g: { upsert: { create: profileData, update: profileData } },
    },
    include: { per100g: true },
  });

  return {
    id: row.id,
    source: "custom",
    sourceId: row.sourceId,
    name: row.name,
    brand: row.brand,
    servingOptions: options,
    defaultServingG: row.defaultServingG,
    per100g: profileFromRow(row.per100g!),
  };
}

/**
 * This user's custom foods matching a search query (name or brand, case-
 * insensitive). Search surfaces these BEFORE remote results (SPEC §11).
 */
export async function searchCustomFoods(
  userId: string,
  query: string,
): Promise<CachedFood[]> {
  const rows = await prisma.food.findMany({
    where: {
      source: "custom",
      ownerId: userId,
      OR: [
        { name: { contains: query, mode: "insensitive" } },
        { brand: { contains: query, mode: "insensitive" } },
      ],
    },
    include: { per100g: true },
    orderBy: { createdAt: "desc" },
  });

  return rows
    .filter((row) => row.per100g !== null)
    .map((row) => ({
      id: row.id,
      source: "custom" as const,
      sourceId: row.sourceId,
      name: row.name,
      brand: row.brand,
      servingOptions:
        row.servingOptions as unknown as CachedFood["servingOptions"],
      defaultServingG: row.defaultServingG,
      per100g: profileFromRow(row.per100g!),
    }));
}
