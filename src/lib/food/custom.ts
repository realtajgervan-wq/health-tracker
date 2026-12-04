// Custom foods (SPEC.md §11, Part A) — pure conversion + validation. The form
// collects PER-SERVING label values; storage is per-100g like every other
// food, so custom foods flow through logging/scoring unchanged. Null
// discipline holds: an unfilled label field is null (unknown), never 0.
// Prisma-backed CRUD lives in custom-store.ts so this module stays testable
// without a database.

import { isBarcode } from "./barcode";
import { scaleProfile } from "./scale";
import {
  NUTRIENT_KEYS,
  type NutrientKey,
  type NutrientProfile,
  type ServingOption,
} from "./types";

export interface CustomFoodInput {
  name: string;
  brand: string | null;
  /** Label serving size in grams; also becomes the default serving. */
  servingGrams: number;
  /** Label values per serving. null = not on the label. */
  perServing: NutrientProfile;
  /** Product barcode, when made from a scan ("Add it yourself"). */
  barcode?: string;
}

/** Core macros the DB requires non-null (and every label reports). */
const REQUIRED_KEYS: NutrientKey[] = [
  "energy_kcal",
  "protein_g",
  "carbs_g",
  "fat_g",
];

/**
 * Invert the per-serving label values to per-100g via the existing scale
 * helper: scaling a per-serving profile to 10000/grams "grams" multiplies by
 * 100/grams. Values are rounded to 4 decimals so storage doesn't accumulate
 * floating-point residue (scaling back to the serving is therefore
 * approximate within ~5e-5 * grams/100 — assert with tolerance, not equality).
 */
export function per100gFromServing(
  perServing: NutrientProfile,
  servingGrams: number,
): NutrientProfile {
  const per100g = scaleProfile(perServing, 10000 / servingGrams);
  for (const key of NUTRIENT_KEYS) {
    const value = per100g[key];
    if (value !== null) per100g[key] = Math.round(value * 1e4) / 1e4;
  }
  return per100g;
}

/**
 * Parse an API body into a CustomFoodInput, or explain why it isn't one.
 * Absent/null nutrient fields become null; values must be finite and >= 0;
 * the four core macros are required.
 */
export function parseCustomFoodInput(
  body: unknown,
): { input: CustomFoodInput } | { error: string } {
  const raw = (body ?? {}) as Record<string, unknown>;

  const name = typeof raw.name === "string" ? raw.name.trim() : "";
  if (!name) return { error: "name is required" };

  let brand: string | null = null;
  if (raw.brand !== undefined && raw.brand !== null) {
    if (typeof raw.brand !== "string") return { error: "brand must be a string" };
    brand = raw.brand.trim() || null;
  }

  const servingGrams = raw.servingGrams;
  if (
    typeof servingGrams !== "number" ||
    !Number.isFinite(servingGrams) ||
    servingGrams <= 0
  ) {
    return { error: "servingGrams must be a positive number" };
  }

  const rawProfile = (raw.perServing ?? {}) as Record<string, unknown>;
  const perServing = {} as Record<NutrientKey, number | null>;
  for (const key of NUTRIENT_KEYS) {
    const value = rawProfile[key];
    if (value === undefined || value === null) {
      perServing[key] = null;
      continue;
    }
    if (typeof value !== "number" || !Number.isFinite(value) || value < 0) {
      return { error: `${key} must be a non-negative number` };
    }
    perServing[key] = value;
  }

  for (const key of REQUIRED_KEYS) {
    if (perServing[key] === null) return { error: `${key} is required` };
  }

  let barcode: string | undefined;
  if (raw.barcode !== undefined && raw.barcode !== null) {
    if (typeof raw.barcode !== "string" || !isBarcode(raw.barcode)) {
      return { error: "barcode must be 6-14 digits" };
    }
    barcode = raw.barcode;
  }

  return {
    input: {
      name,
      brand,
      servingGrams,
      perServing: perServing as NutrientProfile,
      ...(barcode ? { barcode } : {}),
    },
  };
}

export function customServingOptions(grams: number): ServingOption[] {
  const options = [{ label: "1 serving", grams }];
  if (grams !== 100) options.push({ label: "100 g", grams: 100 });
  return options;
}
