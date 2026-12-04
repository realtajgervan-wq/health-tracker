// Quick add (calories and macros typed straight in): pure validation, the
// macro arithmetic behind the "calculate from macros" helper and the gentle
// "these don't add up" note, and the hidden food a quick add is stored as.

import { emptyProfile, type NormalizedFood, type NutrientProfile } from "./types";

export const QUICK_NAME = "Quick add";
/** A quick add is stored as this many grams of its own food, so the typed
 *  numbers are exactly the food's per-100 g profile. */
export const QUICK_GRAMS = 100;

export interface QuickValues {
  /** Optional label; blank means "Quick add". */
  name: string;
  kcal: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
}

const LIMITS = { kcal: 10_000, protein_g: 1_000, carbs_g: 1_000, fat_g: 1_000 } as const;

/** Atwater factors: 4 kcal/g protein and carbohydrate, 9 kcal/g fat. */
export function kcalFromMacros(protein: number, carbs: number, fat: number): number {
  return Math.round(protein * 4 + carbs * 4 + fat * 9);
}

/**
 * The gentle mismatch note: null when the calories and macros roughly agree
 * (or no macros were given), otherwise what the macros add up to. Labels
 * legitimately differ (fibre counts for less, alcohol adds 7 kcal/g, rounding),
 * so only a gap over 20% and over 50 kcal is worth mentioning.
 */
export function macroMismatch(v: Pick<QuickValues, "kcal" | "protein_g" | "carbs_g" | "fat_g">): number | null {
  const fromMacros = kcalFromMacros(v.protein_g, v.carbs_g, v.fat_g);
  if (fromMacros === 0) return null;
  const gap = Math.abs(v.kcal - fromMacros);
  const scale = Math.max(v.kcal, fromMacros);
  return gap > 50 && gap > 0.2 * scale ? fromMacros : null;
}

type Parsed<T> = { value: T } | { error: string };

/** Body → QuickValues. Calories are required; a blank macro counts as 0. */
export function parseQuickValues(raw: Record<string, unknown>): Parsed<QuickValues> {
  const out = { name: "" } as QuickValues;
  if (raw.name !== undefined && raw.name !== null) {
    if (typeof raw.name !== "string") return { error: "name must be a string" };
    out.name = raw.name.trim().slice(0, 80);
  }
  for (const key of ["kcal", "protein_g", "carbs_g", "fat_g"] as const) {
    const v = raw[key];
    if (key !== "kcal" && (v === undefined || v === null)) {
      out[key] = 0;
      continue;
    }
    if (typeof v !== "number" || !Number.isFinite(v) || v < 0 || v > LIMITS[key]) {
      return { error: `${key} must be a number from 0 to ${LIMITS[key]}` };
    }
    out[key] = v;
  }
  if (out.kcal === 0 && out.protein_g + out.carbs_g + out.fat_g === 0) {
    return { error: "Enter calories or at least one macro" };
  }
  return { value: out };
}

/** The per-100 g profile: the typed numbers; everything else unknown. */
export function quickProfile(v: QuickValues): NutrientProfile {
  return {
    ...emptyProfile(),
    energy_kcal: v.kcal,
    protein_g: v.protein_g,
    carbs_g: v.carbs_g,
    fat_g: v.fat_g,
  };
}

export function quickFood(v: QuickValues, sourceId: string): NormalizedFood {
  return {
    source: "quick",
    sourceId,
    name: v.name || QUICK_NAME,
    brand: null,
    servingOptions: [],
    defaultServingG: QUICK_GRAMS,
    per100g: quickProfile(v),
  };
}
