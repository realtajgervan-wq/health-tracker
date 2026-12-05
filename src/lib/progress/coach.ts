// Adaptive macro coaching (SPEC §13 Part B). A pure, unit-tested function that
// estimates the user's expenditure from the week's data and suggests a calorie
// target for their chosen goal — MacroFactor-style. It is a SUGGESTION only:
// nothing here writes a goal; the user applies or declines in the Weekly Wrapped.
//
// Anti-noise + safety are the whole point, applied in a fixed order:
//   1. clamp the requested rate to a healthy range (warn if more aggressive),
//   2. cap the change vs the current target (±250 kcal / ±10% per week),
//   3. floor the result at the Mifflin–St Jeor BMR (or a hard floor) — the floor
//      always wins over the deficit.
// The trend it reads is the SMOOTHED weight series from Part A, never raw
// endpoints, and it refuses to guess without enough data (see SUFFICIENCY).
//
// General guidance, not medical advice.

import { evidenceBasedProtein, mifflinStJeor } from "@/lib/goals/suggest";
import type { GoalMode, MacroTargets, Sex } from "@/lib/goals/types";
import type { SeriesPoint } from "./types";
import { dayNumber, linregNetChange } from "./aggregate";

/** Energy density of body-mass change (kcal per kg). ~3,500 kcal/lb. */
export const KCAL_PER_KG = 7700;

// --- Anti-noise / safety constants -----------------------------------------

/** Per-week change cap vs the current target (whichever is smaller). */
export const MAX_ABS_DELTA_KCAL = 250;
export const MAX_PCT_DELTA = 0.1;

/** Absolute hard floor — never suggest below this regardless of BMR (kcal). */
export const HARD_FLOOR_KCAL = 1200;

/** Healthy-rate ceilings (both %bodyweight/week); a more aggressive request is
 *  clamped + warned. Cut and lean bulk are symmetric — same units, both rates. */
export const CUT_MAX_PCT_PER_WEEK = 1; // ≤ ~1% bodyweight/week
export const BULK_MAX_PCT_PER_WEEK = 0.5; // ≤ ~0.5% bodyweight/week

/** Sensible defaults when a mode is set with a null/zero rate. */
export const DEFAULT_CUT_PCT_PER_WEEK = 0.5;
export const DEFAULT_BULK_PCT_PER_WEEK = 0.3;

// --- Sufficiency gate (anti-noise) -----------------------------------------
// The smoothed trend can only smooth if it has enough points: with only a
// couple of weigh-ins a single salty/dehydrated day dominates and we'd chase
// noise. Require a real week of reasonably frequent weigh-ins AND enough logging.

/** Minimum weigh-ins across the span — enough for the average to actually smooth. */
export const MIN_WEIGH_INS = 4;
/** The weigh-ins must cover at least this many calendar days (≥1 full week). */
export const MIN_WEIGHT_SPAN_DAYS = 7;
/** Minimum logged days for a trustworthy average intake. */
export const MIN_LOGGED_DAYS = 5;

export interface SuggestInput {
  mode: GoalMode;
  /** Requested rate: cut → %/week of bodyweight; lean_bulk → lb/week. null =
   *  use the mode's default. Ignored for maintain. */
  targetRate: number | null;
  /** Current macro targets — what the suggestion adjusts from. */
  current: MacroTargets;
  /** Smoothed weight trend from Part A (agg.weight.smoothed), kg, date-sorted. */
  smoothedWeight: SeriesPoint[];
  /** Number of raw weigh-ins in the window (agg.weight.raw.length). */
  weighInCount: number;
  /** Mean energy (kcal) across logged days; null when nothing logged. */
  avgDailyKcal: number | null;
  /** Logged-day count in the window (agg.loggedDays). */
  loggedDays: number;
  /** Profile bits for the Mifflin–St Jeor BMR floor; null = hard floor only. */
  profile: { age: number; sex: Sex; heightCm: number } | null;
}

export type MacroSuggestion =
  | { status: "insufficient_data"; reason: string }
  | {
      status: "ok";
      /** Estimated total daily expenditure (kcal). */
      estimatedTdee: number;
      currentKcal: number;
      suggestedKcal: number;
      /** suggestedKcal − currentKcal (signed). */
      deltaKcal: number;
      /** Protein kept; the change applied to carbs/fat. */
      suggested: MacroTargets;
      /** Rate actually used after the healthy-range clamp. */
      effectiveRate: number;
      rateClamped: boolean;
      rateWarning: string | null;
      /** True if the ±250 / ±10% cap limited the change. */
      cappedByLimit: boolean;
      /** True if a floor lifted the target above what the goal implied. */
      flooredByBmr: boolean;
      flooredByHardFloor: boolean;
      /** The active lower bound (max of BMR and the hard floor). */
      floor: number;
      /** True if protein was raised to the evidence-based minimum (~1.6 g/kg)
       *  above the goal's current protein target — surfaced in the copy. */
      proteinFloored: boolean;
    };

function clamp(value: number, lo: number, hi: number): number {
  return Math.min(Math.max(value, lo), hi);
}

/**
 * Distribute `kcal` across macros holding protein at `protein_g`, splitting the
 * remaining energy between carbs and fat in the CURRENT carb:fat energy ratio
 * (§13: "keep the protein target, apply the change to carbs/fat"). Protein is
 * the evidence-based kept value, which may have been floored up (see caller).
 */
export function redistribute(
  kcal: number,
  current: MacroTargets,
  protein_g: number,
): MacroTargets {
  const nonProteinKcal = Math.max(0, kcal - protein_g * 4);

  const curCarbKcal = current.carbs_g * 4;
  const curFatKcal = current.fat_g * 9;
  const curNonProtein = curCarbKcal + curFatKcal;
  const carbShare = curNonProtein > 0 ? curCarbKcal / curNonProtein : 0.5;

  const carbs_g = Math.max(0, Math.round((nonProteinKcal * carbShare) / 4));
  const fat_g = Math.max(0, Math.round((nonProteinKcal * (1 - carbShare)) / 9));
  return { kcal: Math.round(kcal), protein_g, carbs_g, fat_g };
}

/**
 * Estimate expenditure from the trend, then suggest a calorie target for the
 * goal — within the anti-noise caps and safety floors. Returns
 * `insufficient_data` (rather than guessing) until there's a real week of data.
 */
export function suggestMacroAdjustment(input: SuggestInput): MacroSuggestion {
  const {
    mode,
    targetRate,
    current,
    smoothedWeight,
    weighInCount,
    avgDailyKcal,
    loggedDays,
    profile,
  } = input;

  // --- Sufficiency gate --------------------------------------------------
  if (weighInCount < MIN_WEIGH_INS || smoothedWeight.length < 2) {
    return {
      status: "insufficient_data",
      reason: `Weigh in a few more times — about ${MIN_WEIGH_INS} over the week lets the trend settle before we suggest a change.`,
    };
  }
  const first = smoothedWeight[0];
  const last = smoothedWeight[smoothedWeight.length - 1];
  const daysElapsed = dayNumber(last.date) - dayNumber(first.date);
  if (daysElapsed < MIN_WEIGHT_SPAN_DAYS) {
    return {
      status: "insufficient_data",
      reason: "Keep logging weight for at least a full week so the trend is meaningful.",
    };
  }
  if (loggedDays < MIN_LOGGED_DAYS || avgDailyKcal === null) {
    return {
      status: "insufficient_data",
      reason: `Log a few more days of food — at least ${MIN_LOGGED_DAYS} gives a reliable average intake.`,
    };
  }

  const weightChangeKg = linregNetChange(smoothedWeight);
  if (weightChangeKg === null) {
    return {
      status: "insufficient_data",
      reason: "Not enough spread in your weigh-ins yet to read a trend.",
    };
  }

  const currentWeightKg = last.value;

  // --- Estimate expenditure ---------------------------------------------
  // Daily energy balance implied by the smoothed change; TDEE backs it out of
  // average intake. Gaining ⇒ ate above expenditure ⇒ TDEE below intake.
  const dailyBalance = (weightChangeKg * KCAL_PER_KG) / daysElapsed;
  const estimatedTdee = avgDailyKcal - dailyBalance;

  // --- 1. Clamp the requested rate to a healthy range -------------------
  let effectiveRate = 0;
  let rateClamped = false;
  let rateWarning: string | null = null;
  let goalAdjustmentKcal = 0; // daily deficit (−) or surplus (+)

  if (mode === "cut") {
    // null/0 rate falls back to the default — never a zero delta for a real goal.
    const requested = targetRate && targetRate > 0 ? targetRate : DEFAULT_CUT_PCT_PER_WEEK;
    effectiveRate = Math.min(requested, CUT_MAX_PCT_PER_WEEK);
    rateClamped = requested > CUT_MAX_PCT_PER_WEEK;
    if (rateClamped) {
      rateWarning = `Losing ${requested}%/week is faster than is generally recommended — capped to ${CUT_MAX_PCT_PER_WEEK}%/week for a steadier, more sustainable cut.`;
    }
    const weeklyKg = currentWeightKg * (effectiveRate / 100);
    goalAdjustmentKcal = -(weeklyKg * KCAL_PER_KG) / 7;
  } else if (mode === "lean_bulk") {
    const requested = targetRate && targetRate > 0 ? targetRate : DEFAULT_BULK_PCT_PER_WEEK;
    effectiveRate = Math.min(requested, BULK_MAX_PCT_PER_WEEK);
    rateClamped = requested > BULK_MAX_PCT_PER_WEEK;
    if (rateClamped) {
      rateWarning = `Gaining ${requested}%/week tends to add more fat than muscle — capped to ${BULK_MAX_PCT_PER_WEEK}%/week for a leaner gain.`;
    }
    const weeklyKg = currentWeightKg * (effectiveRate / 100);
    goalAdjustmentKcal = (weeklyKg * KCAL_PER_KG) / 7;
  }
  // maintain: effectiveRate 0, goalAdjustmentKcal 0 → target = TDEE.

  const rawTarget = estimatedTdee + goalAdjustmentKcal;

  // --- 2. Cap the change vs the current target --------------------------
  const currentKcal = current.kcal;
  const cap = Math.min(MAX_ABS_DELTA_KCAL, currentKcal * MAX_PCT_DELTA);
  const cappedTarget = clamp(rawTarget, currentKcal - cap, currentKcal + cap);
  const cappedByLimit = Math.abs(cappedTarget - rawTarget) > 1e-6;

  // --- 3. Floor at BMR / hard floor (safety wins) -----------------------
  const bmr = profile
    ? mifflinStJeor({ ...profile, weightKg: currentWeightKg })
    : 0;
  const floor = Math.max(bmr, HARD_FLOOR_KCAL);
  const finalKcalRaw = Math.max(cappedTarget, floor);
  const floored = finalKcalRaw > cappedTarget + 1e-6;
  const flooredByBmr = floored && bmr >= HARD_FLOOR_KCAL;
  const flooredByHardFloor = floored && bmr < HARD_FLOOR_KCAL;

  // Protein floor for training modes: the coach keeps protein, so it must be
  // evidence-based. Raise a below-minimum target up to ~1.6 g/kg (never lowering
  // a higher value); the lift is flagged + surfaced so it's transparent, not
  // silent. Derivation also floors the default, so this usually only fires when
  // bodyweight has since risen past the last derivation.
  const keptProtein =
    mode === "cut" || mode === "lean_bulk"
      ? evidenceBasedProtein(currentWeightKg, current.protein_g, profile?.heightCm)
      : current.protein_g;
  const proteinFloored = keptProtein > current.protein_g;

  const suggested = redistribute(finalKcalRaw, current, keptProtein);
  const suggestedKcal = suggested.kcal;

  return {
    status: "ok",
    estimatedTdee: Math.round(estimatedTdee),
    currentKcal,
    suggestedKcal,
    deltaKcal: suggestedKcal - currentKcal,
    suggested,
    effectiveRate,
    rateClamped,
    rateWarning,
    cappedByLimit,
    flooredByBmr,
    flooredByHardFloor,
    floor: Math.round(floor),
    proteinFloored,
  };
}
