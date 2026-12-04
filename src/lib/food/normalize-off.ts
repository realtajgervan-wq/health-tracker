// Open Food Facts product → canonical NormalizedFood (SPEC.md §4).
//
// OFF unit convention (verified against live products): every `<key>_100g`
// value in `nutriments` is normalized by OFF to GRAMS per 100 g — including
// vitamins and minerals (e.g. calcium_100g: 0.12 means 120 mg) — except
// energy, where `energy_100g` is kJ and `energy-kcal_100g` is kcal. The
// per-key `_unit` field is only the label's display unit; ignore it.

import {
  emptyProfile,
  type NormalizedFood,
  type NutrientKey,
  type NutrientProfile,
  type ServingOption,
} from "./types";
import { convertMass, KCAL_PER_KJ, type MassUnit } from "./units";

export interface OffProduct {
  code: string;
  product_name?: string;
  brands?: string;
  nutriments?: Record<string, unknown>;
  serving_size?: string;
  serving_quantity?: number | string;
  serving_quantity_unit?: string;
  /** e.g. ["en:dairies", "en:cheeses", "en:cheddar-cheese"], general first. */
  categories_tags?: string[];
}

/** OFF nutriment key (without `_100g`) → canonical key + target unit. */
const OFF_MAP: Array<[offKey: string, key: NutrientKey, unit: MassUnit]> = [
  ["proteins", "protein_g", "g"],
  ["carbohydrates", "carbs_g", "g"],
  ["fat", "fat_g", "g"],
  ["fiber", "fiber_g", "g"],
  ["sugars", "sugar_g", "g"],
  ["saturated-fat", "sat_fat_g", "g"],
  ["vitamin-a", "vitamin_a_mcg", "mcg"],
  ["vitamin-c", "vitamin_c_mg", "mg"],
  ["vitamin-d", "vitamin_d_mcg", "mcg"],
  ["vitamin-e", "vitamin_e_mg", "mg"],
  ["vitamin-k", "vitamin_k_mcg", "mcg"],
  ["vitamin-b1", "thiamin_mg", "mg"],
  ["vitamin-b2", "riboflavin_mg", "mg"],
  ["vitamin-pp", "niacin_mg", "mg"], // OFF's key for niacin (B3)
  ["vitamin-b6", "b6_mg", "mg"],
  ["vitamin-b9", "folate_mcg", "mcg"], // OFF's key for folate
  ["vitamin-b12", "b12_mcg", "mcg"],
  ["calcium", "calcium_mg", "mg"],
  ["iron", "iron_mg", "mg"],
  ["magnesium", "magnesium_mg", "mg"],
  ["phosphorus", "phosphorus_mg", "mg"],
  ["potassium", "potassium_mg", "mg"],
  ["sodium", "sodium_mg", "mg"],
  ["zinc", "zinc_mg", "mg"],
  ["copper", "copper_mg", "mg"],
  ["selenium", "selenium_mcg", "mcg"],
  ["manganese", "manganese_mg", "mg"],
  ["omega-3-fat", "omega3_g", "g"],
];

function read100g(
  nutriments: Record<string, unknown>,
  offKey: string,
): number | null {
  const raw = nutriments[`${offKey}_100g`];
  const value = typeof raw === "string" ? Number(raw) : raw;
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

export function normalizeOffNutrients(
  nutriments: Record<string, unknown>,
): NutrientProfile {
  const profile = emptyProfile();

  const kcal = read100g(nutriments, "energy-kcal");
  if (kcal !== null) {
    profile.energy_kcal = kcal;
  } else {
    const kj = read100g(nutriments, "energy"); // energy_100g is always kJ
    if (kj !== null) profile.energy_kcal = kj * KCAL_PER_KJ;
  }

  for (const [offKey, key, unit] of OFF_MAP) {
    const grams = read100g(nutriments, offKey);
    if (grams !== null) profile[key] = convertMass(grams, "g", unit);
  }

  // Many EU labels list salt, not sodium: sodium = salt / 2.5.
  if (profile.sodium_mg === null) {
    const saltG = read100g(nutriments, "salt");
    if (saltG !== null) profile.sodium_mg = convertMass(saltG / 2.5, "g", "mg");
  }

  return profile;
}

const FALLBACK_SERVING: ServingOption = { label: "100 g", grams: 100 };

export function deriveOffServings(product: OffProduct): ServingOption[] {
  const options: ServingOption[] = [];

  const quantity = Number(product.serving_quantity);
  const unit = (product.serving_quantity_unit ?? "g").trim().toLowerCase();
  // Only grams are usable directly; ml servings would need density we don't have.
  if (Number.isFinite(quantity) && quantity > 0 && unit === "g") {
    options.push({
      label: product.serving_size?.trim() || `${quantity} g`,
      grams: quantity,
    });
  }

  // Guaranteed fallback: every food has at least a 100 g serving.
  if (!options.some((o) => o.grams === 100)) options.push(FALLBACK_SERVING);
  return options;
}

export function normalizeOffProduct(product: OffProduct): NormalizedFood {
  const servingOptions = deriveOffServings(product);
  return {
    source: "off",
    sourceId: product.code,
    name: product.product_name?.trim() || `Product ${product.code}`,
    brand: product.brands?.split(",")[0]?.trim() || null,
    servingOptions,
    defaultServingG: servingOptions[0].grams,
    per100g: normalizeOffNutrients(product.nutriments ?? {}),
    category: offCategory(product),
  };
}

/** The most specific category tags, readable: "dairies, cheeses, cheddar
 *  cheese". English tags only (other languages are often untranslated). */
export function offCategory(product: OffProduct): string | null {
  const tags = (product.categories_tags ?? [])
    .filter((t) => typeof t === "string" && t.startsWith("en:"))
    .map((t) => t.slice(3).replace(/-/g, " "))
    .slice(-6);
  return tags.length ? tags.join(", ").slice(0, 300) : null;
}
