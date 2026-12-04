// Moment rules (DESIGN-v2 §Reward moments items 2-4, PLAN §4). Pure: given the
// day on screen, which celebrations are DUE right now. The RewardProvider's
// ledger decides whether a due moment actually plays (once per (date, type)),
// so a moment fires when its condition holds for TODAY and its key hasn't
// fired yet.
//
// Deliberately NOT "rising edge in this session": people usually log on /log
// and come back to Today, so the home page mounts with the day already locked
// and must still celebrate it once. Past days never fire; they show the static
// locked state.
//
// Guardrails encoded here:
// - Day locked comes only from isDayLocked (90% calorie floor, 110% ceiling).
// - Macro hits reward REACHING a target. Carbs and fat only count while inside
//   the same "Met" band the pills show (<= 110%); a big overshoot isn't
//   celebrated. Protein has no ceiling.
// - Week complete counts days LOGGED (showing up), never restriction.
// - Nothing here reads, or is ever keyed on, body weight.

import type { MacroTargets } from "@/lib/goals/types";
import type { CelebrationType } from "./ledger";
import {
  MACROS,
  isDayLocked,
  macroHit,
  macroPct,
  type Macro,
  type MacroTotals,
} from "./criteria";

/** Carbs/fat past this share of target read "N g over" on the pill, so a
 *  first visit at that point gets no "target met" moment. Mirrors the pills'
 *  Met band. */
export const MACRO_HIT_MAX_PCT: Record<Macro, number> = {
  protein: Infinity,
  carbs: 1.1,
  fat: 1.1,
};

/** How long each moment holds the stage (the queue clamps to 2s). */
export const MOMENT_MS: Record<"macro-hit" | "day-locked" | "week-complete", number> = {
  "macro-hit": 1200,
  "day-locked": 2000,
  "week-complete": 1800,
};

export interface MomentInput {
  /** The day on screen. */
  date: string;
  /** Today's local date. Moments only ever fire for today. */
  today: string;
  totals: MacroTotals | null | undefined;
  macroTargets: MacroTargets | null | undefined;
  /** The day's log and the goal have loaded. Nothing is due before that. */
  loaded: boolean;
  /** The current week (from useWeekStatus). Optional. */
  week?: { allLogged: boolean; loaded: boolean };
}

/** True while a macro counts as freshly "met": at or past 100%, and (for
 *  carbs and fat) not beyond the Met band. */
export function macroMet(
  macro: Macro,
  totals: MacroTotals | null | undefined,
  targets: MacroTargets | null | undefined,
): boolean {
  if (!macroHit(macro, totals, targets)) return false;
  const pct = macroPct(macro, totals, targets);
  return pct !== null && pct <= MACRO_HIT_MAX_PCT[macro];
}

/**
 * The celebrations due for the day on screen, in play order: macro hits
 * (protein, carbs, fat), then day-locked, then week-complete. Empty for any
 * day but today and while data is loading.
 */
export function dueMoments(input: MomentInput): CelebrationType[] {
  const { date, today, totals, macroTargets, loaded, week } = input;
  if (!loaded || date !== today) return [];

  const due: CelebrationType[] = [];
  for (const m of MACROS) {
    if (macroMet(m, totals, macroTargets)) due.push(`macro-hit:${m}`);
  }
  if (isDayLocked(totals, macroTargets)) due.push("day-locked");
  if (week?.loaded && week.allLogged) due.push("week-complete");
  return due;
}

const NAME: Record<Macro, string> = { protein: "Protein", carbs: "Carbs", fat: "Fat" };

const GRAMS: Record<Macro, keyof MacroTotals> = {
  protein: "protein_g",
  carbs: "carbs_g",
  fat: "fat_g",
};

function grams(totals: MacroTotals | null | undefined, macro: Macro): string {
  const g = Math.round(totals?.[GRAMS[macro]] ?? 0);
  return g.toLocaleString("en-US");
}

/** Calm, factual copy for each moment (announced via aria-live). */
export function momentMessage(
  type: CelebrationType,
  totals: MacroTotals | null | undefined,
): string {
  if (type === "day-locked") {
    return `Day locked. Protein ${grams(totals, "protein")} g, calories on target.`;
  }
  if (type === "week-complete") return "Week complete. 7 of 7 days logged.";
  const macro = type.slice("macro-hit:".length) as Macro;
  return `${NAME[macro]} target met. ${grams(totals, macro)} g.`;
}

/** Hold time for a moment type. */
export function momentDuration(type: CelebrationType): number {
  return type.startsWith("macro-hit:")
    ? MOMENT_MS["macro-hit"]
    : MOMENT_MS[type as "day-locked" | "week-complete"];
}
