// Derived day metrics surfaced in the preset focus strip (§12): ratio targets
// (e.g. potassium:sodium) and soft advisory ceilings (e.g. total sugar).
//
// Deliberately SEPARATE from score.ts: these never enter microTargets or the
// completeness score. The score stays a simple "share of mins met"; these are
// advisory context shown alongside it. Pure (no prisma/UI), so the null
// handling is unit-tested in isolation.

import type { NutrientProfile } from "@/lib/food/types";
import type {
  RatioResult,
  RatioTarget,
  SoftCeiling,
  SoftCeilingResult,
} from "./types";

/**
 * The numerator:denominator ratio by mass for the day's summed totals.
 * Returns ratio/met = null (unknown) when either total is null/unknown or the
 * denominator is 0 — never a misleading number (§12).
 */
export function computeRatio(
  totals: NutrientProfile,
  target: RatioTarget,
): RatioResult {
  const num = totals[target.numerator];
  const den = totals[target.denominator];

  if (num == null || den == null || den === 0) {
    return { target, ratio: null, met: null };
  }

  const ratio = num / den;
  return { target, ratio, met: ratio >= target.min };
}

/**
 * Whether the day's total exceeds a soft ceiling. `over` is null when the total
 * is unknown (no foods carrying that nutrient logged) — an unknown total must
 * not read as "fine" or "over".
 */
export function evaluateSoftCeiling(
  totals: NutrientProfile,
  ceiling: SoftCeiling,
): SoftCeilingResult {
  const value = totals[ceiling.key];
  if (value == null) return { ceiling, value: null, over: null };
  return { ceiling, value, over: value > ceiling.soft };
}
