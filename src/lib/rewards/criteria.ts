// Reward criteria (DESIGN-v2 §Reward moments, PLAN §5). The ONE home of the
// Day-locked window: the hero's 90% tick, the week strip's locked pips, the
// Day-locked moment and the header state all import from here, so they can
// never disagree. Pure functions over the existing totals/targets shapes.
//
// Guardrails encoded here: under-eating never locks a day (90% calorie
// floor), a large overshoot never locks it (110% ceiling), and macro hits only
// ever reward REACHING a target, never staying under one.

import type { NutrientProfile } from "@/lib/food/types";
import type { MacroTargets } from "@/lib/goals/types";

export const DAY_LOCK = {
  kcalMinPct: 0.9, // floor: under-eating never qualifies
  kcalMaxPct: 1.1, // ceiling: large overshoot never qualifies
  proteinMinPct: 1.0, // protein >= 100% of target
} as const;

/** Macros that get a once-per-day "hit" moment. Calories deliberately have
 *  none: their only celebration is Day locked, which carries the floor. */
export type Macro = "protein" | "carbs" | "fat";
export const MACROS: readonly Macro[] = ["protein", "carbs", "fat"];

/** Anything we can compute a share of target for. */
export type Metric = Macro | "kcal";

/** The slice of a day's totals the criteria read (a full NutrientProfile fits). */
export type MacroTotals = Pick<
  NutrientProfile,
  "energy_kcal" | "protein_g" | "carbs_g" | "fat_g"
>;

const TOTAL_KEY: Record<Metric, keyof MacroTotals> = {
  kcal: "energy_kcal",
  protein: "protein_g",
  carbs: "carbs_g",
  fat: "fat_g",
};

const TARGET_KEY: Record<Metric, keyof MacroTargets> = {
  kcal: "kcal",
  protein: "protein_g",
  carbs: "carbs_g",
  fat: "fat_g",
};

/**
 * A metric's share of its target (1 = exactly on target). null when the total
 * is unknown or the target is missing, zero or not a finite number, so callers
 * can't mistake "no target" for "0%".
 */
export function macroPct(
  metric: Metric,
  totals: MacroTotals | null | undefined,
  targets: MacroTargets | null | undefined,
): number | null {
  const total = totals?.[TOTAL_KEY[metric]];
  const target = targets?.[TARGET_KEY[metric]];
  if (total == null || !Number.isFinite(total)) return null;
  if (target == null || !Number.isFinite(target) || target <= 0) return null;
  return total / target;
}

/** True once a macro has reached 100% of its target. */
export function macroHit(
  macro: Macro,
  totals: MacroTotals | null | undefined,
  targets: MacroTargets | null | undefined,
): boolean {
  const pct = macroPct(macro, totals, targets);
  return pct !== null && pct >= 1;
}

/**
 * Day locked: protein at or above target AND calories inside the 90-110%
 * window (both ends inclusive). Any missing total or target → not locked.
 */
export function isDayLocked(
  totals: MacroTotals | null | undefined,
  targets: MacroTargets | null | undefined,
): boolean {
  const kcal = macroPct("kcal", totals, targets);
  const protein = macroPct("protein", totals, targets);
  if (kcal === null || protein === null) return false;
  return (
    kcal >= DAY_LOCK.kcalMinPct &&
    kcal <= DAY_LOCK.kcalMaxPct &&
    protein >= DAY_LOCK.proteinMinPct
  );
}
