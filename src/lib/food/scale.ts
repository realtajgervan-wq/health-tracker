// Nutrient math for log entries and daily totals (SPEC.md §4: computed
// nutrients = per100g * grams/100). Same null discipline as the normalizers:
// null means "unknown", 0 means "measured as zero" — totals must keep the
// distinction honest for the Phase 3 completeness score.

import { NUTRIENT_KEYS, type NutrientProfile } from "./types";

/** Scale a per-100g profile to a consumed amount. null scales to null. */
export function scaleProfile(
  per100g: NutrientProfile,
  grams: number,
): NutrientProfile {
  const factor = grams / 100;
  const out = {} as Record<keyof NutrientProfile, number | null>;
  for (const key of NUTRIENT_KEYS) {
    const value = per100g[key];
    out[key] = value === null ? null : value * factor;
  }
  return out as NutrientProfile;
}

/**
 * Sum profiles nutrient-by-nutrient. For each nutrient, non-null contributors
 * are summed; if every contributor is null (or there are no profiles), the
 * result is null — an unknown plus a known stays a partial known, but an
 * all-unknown column never masquerades as a measured 0.
 */
export function sumProfiles(profiles: NutrientProfile[]): NutrientProfile {
  const out = {} as Record<keyof NutrientProfile, number | null>;
  for (const key of NUTRIENT_KEYS) {
    let sum: number | null = null;
    for (const p of profiles) {
      const value = p[key];
      if (value !== null) sum = (sum ?? 0) + value;
    }
    out[key] = sum;
  }
  return out as NutrientProfile;
}
