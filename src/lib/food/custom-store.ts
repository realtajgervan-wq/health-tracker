// Custom-food persistence (SPEC.md §11): create/update/search against the
// same Food + NutrientProfile tables as fetched foods. Conversion and
// validation are pure functions in custom.ts.

import { randomUUID } from "node:crypto";
import { prisma } from "@/lib/db";
import type { Prisma } from "@/generated/prisma/client";
import { cacheFood, profileFromRow, type CachedFood } from "./cache";
import {
  customServingOptions,
  per100gFromServing,
  type CustomFoodInput,
} from "./custom";

/**
 * Create a custom food and return it cached (id non-null — core macros are
 * validated upstream) so the add flow can log it immediately.
 */
export async function createCustomFood(
  input: CustomFoodInput,
): Promise<CachedFood> {
  return cacheFood({
    source: "custom",
    sourceId: randomUUID(),
    name: input.name,
    brand: input.brand,
    servingOptions: customServingOptions(input.servingGrams),
    defaultServingG: input.servingGrams,
    per100g: per100gFromServing(input.perServing, input.servingGrams),
  });
}

/**
 * Re-run the conversion and overwrite a custom food in place. Only foods with
 * source='custom' are editable; returns null if the id doesn't match one.
 */
export async function updateCustomFood(
  id: string,
  input: CustomFoodInput,
): Promise<CachedFood | null> {
  const existing = await prisma.food.findUnique({ where: { id } });
  if (!existing || existing.source !== "custom") return null;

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
    where: { id },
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
 * Local custom foods matching a search query (name or brand, case-
 * insensitive). Search surfaces these BEFORE remote results (SPEC §11).
 */
export async function searchCustomFoods(query: string): Promise<CachedFood[]> {
  const rows = await prisma.food.findMany({
    where: {
      source: "custom",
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
