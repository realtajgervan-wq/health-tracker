// Adaptive coaching v2 helpers (pure): the three choices offered in the
// Weekly Wrapped, and an honest confidence read on the data behind them.
// Additive to coach.ts; every option stays inside the coach's own caps and
// floors (a "gentle" option is half the suggested change, never past it, and
// never under the floor the coach reported).

import type { MacroTargets } from "@/lib/goals/types";
import {
  MIN_LOGGED_DAYS,
  MIN_WEIGH_INS,
  MIN_WEIGHT_SPAN_DAYS,
  redistribute,
  type MacroSuggestion,
} from "./coach";

export type CoachOptionId = "gentle" | "suggested" | "keep";

export interface CoachOption {
  id: CoachOptionId;
  label: string;
  targets: MacroTargets;
  deltaKcal: number;
}

type OkSuggestion = Extract<MacroSuggestion, { status: "ok" }>;

/** Gentle (half the change), the suggestion, and keeping things as they are.
 *  With no change suggested, only "keep" is offered. */
export function coachOptions(s: OkSuggestion, current: MacroTargets): CoachOption[] {
  const keep: CoachOption = { id: "keep", label: "Keep current", targets: current, deltaKcal: 0 };
  if (s.deltaKcal === 0) return [keep];

  const halfKcal = Math.max(current.kcal + Math.round(s.deltaKcal / 2), s.floor);
  const gentleTargets = redistribute(halfKcal, current, s.suggested.protein_g);
  const options: CoachOption[] = [];
  if (gentleTargets.kcal !== current.kcal && gentleTargets.kcal !== s.suggested.kcal) {
    options.push({
      id: "gentle",
      label: "Gentle",
      targets: gentleTargets,
      deltaKcal: gentleTargets.kcal - current.kcal,
    });
  }
  options.push({ id: "suggested", label: "Suggested", targets: s.suggested, deltaKcal: s.deltaKcal });
  options.push(keep);
  return options;
}

export interface CoachConfidence {
  /** 1 (low) to 3 (high). */
  level: 1 | 2 | 3;
  label: "Low" | "Medium" | "High";
  /** "6 weigh-ins over 13 days, 7 days logged". */
  basis: string;
}

/** How much the estimate can be trusted, from the same data the coach gates
 *  on: weigh-ins, the span they cover, and logged days. */
export function coachConfidence(input: {
  weighIns: number;
  spanDays: number;
  loggedDays: number;
}): CoachConfidence {
  const { weighIns, spanDays, loggedDays } = input;
  let level: 1 | 2 | 3 = 1;
  if (weighIns >= MIN_WEIGH_INS && spanDays >= MIN_WEIGHT_SPAN_DAYS && loggedDays >= MIN_LOGGED_DAYS) {
    level = 2;
    if (weighIns >= MIN_WEIGH_INS * 2 && spanDays >= MIN_WEIGHT_SPAN_DAYS * 2 && loggedDays >= 7) level = 3;
  }
  const label = level === 3 ? "High" : level === 2 ? "Medium" : "Low";
  const basis = `${weighIns} weigh-in${weighIns === 1 ? "" : "s"}, ${loggedDays} day${loggedDays === 1 ? "" : "s"} logged`;
  return { level, label, basis };
}
