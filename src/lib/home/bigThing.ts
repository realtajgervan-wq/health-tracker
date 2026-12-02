// "One big thing" (DESIGN-v2 §Home item 5, PLAN §8): the single most useful,
// calm, factual line for the top of the Today feed. Pure, so the copy rules
// are unit-tested.
//
// Copy rules (guardrails):
// - Never about weight, restriction or eating less. Over target is stated as
//   a fact, never with a nudge to compensate.
// - From LATE_HOUR on, a calm summary replaces any "to go" push, so the app
//   never prompts eating more (or less) late at night.
// - No guilt, no loss framing. Protein leads whenever it's the open Day-locked
//   criterion (it lost its place in the hero to calories, PLAN §2).

import type { NutrientKey } from "@/lib/food/types";
import type { DayScore, MicroScore } from "@/lib/goals/score";
import type { MacroTargets } from "@/lib/goals/types";
import { DAY_LOCK, macroPct, type MacroTotals } from "@/lib/rewards/criteria";
import { capitalize, microDisplay } from "./microDisplay";

/** From this local hour the card switches to a summary of the day. */
export const LATE_HOUR = 21;

export interface BigThingInput {
  totals: MacroTotals;
  macroTargets: MacroTargets | null | undefined;
  microScore: DayScore | null | undefined;
  /** Local hour 0-23. */
  hour: number;
  locked: boolean;
  isToday: boolean;
  hasEntries: boolean;
  /** Preset-emphasized micros, preferred when picking an open one. */
  emphasized?: readonly NutrientKey[];
}

export interface BigThing {
  title: string;
  detail?: string;
}

function n(value: number): string {
  return Math.round(value).toLocaleString("en-US");
}

/** Micros adapt precision to magnitude: 0.38 mcg vs 358 mg. */
function nMicro(value: number): string {
  const decimals = value < 1 ? 2 : value < 10 ? 1 : 0;
  return value.toLocaleString("en-US", { maximumFractionDigits: decimals });
}

/** Plain facts about what's already true; never a push. */
function facts(totals: MacroTotals, targets: MacroTargets | null | undefined): string | undefined {
  const parts: string[] = [];
  const protein = macroPct("protein", totals, targets);
  const kcal = macroPct("kcal", totals, targets);
  if (protein !== null && protein >= DAY_LOCK.proteinMinPct) parts.push("Protein target met");
  if (kcal !== null && kcal >= DAY_LOCK.kcalMinPct && kcal <= DAY_LOCK.kcalMaxPct) {
    parts.push("calories on target");
  }
  if (parts.length === 0) return undefined;
  const joined = parts.join(", ");
  return `${capitalize(joined)}.`;
}

function summary(totals: MacroTotals): string {
  return `${n(totals.protein_g ?? 0)} g protein, ${n(totals.energy_kcal ?? 0)} kcal logged.`;
}

/** The open micro most worth a mention: preset emphasis first, then the
 *  widest gap. Unknown micros never count as open (unknown ≠ 0%). */
export function pickOpenMicro(
  score: DayScore | null | undefined,
  emphasized: readonly NutrientKey[] = [],
): MicroScore | null {
  const open = (score?.micros ?? []).filter((m) => m.status === "low" && m.value !== null);
  if (open.length === 0) return null;
  const rank = (m: MicroScore) => {
    const i = emphasized.indexOf(m.key);
    return i === -1 ? emphasized.length : i;
  };
  return [...open].sort((a, b) => rank(a) - rank(b) || (a.pct ?? 0) - (b.pct ?? 0))[0];
}

export function bigThing(input: BigThingInput): BigThing {
  const { totals, macroTargets: targets, hour, locked, isToday, hasEntries } = input;

  if (locked) {
    return {
      title: "Day locked.",
      detail: `Protein ${n(totals.protein_g ?? 0)} g, calories on target.`,
    };
  }

  if (!isToday) {
    if (!hasEntries) return { title: "Nothing logged this day." };
    return { title: summary(totals), detail: facts(totals, targets) };
  }

  const late = hour >= LATE_HOUR;

  if (!hasEntries) {
    if (late) {
      return { title: "Nothing logged today.", detail: "Meals from earlier can still be added." };
    }
    return {
      title: "Log your first meal to start the day.",
      detail: targets
        ? `Today's targets: ${n(targets.protein_g)} g protein, ${n(targets.kcal)} kcal.`
        : undefined,
    };
  }

  if (late) {
    return { title: `Today: ${summary(totals)}`, detail: facts(totals, targets) };
  }

  const protein = macroPct("protein", totals, targets);
  if (targets && protein !== null && protein < DAY_LOCK.proteinMinPct) {
    const toGo = Math.max(Math.ceil(targets.protein_g - (totals.protein_g ?? 0)), 1);
    return {
      title: `${n(toGo)} g protein to go.`,
      detail: `${n(totals.protein_g ?? 0)} of ${n(targets.protein_g)} g so far.`,
    };
  }

  const kcal = macroPct("kcal", totals, targets);
  if (targets && kcal !== null && kcal < DAY_LOCK.kcalMinPct) {
    const toGo = Math.max(Math.ceil(targets.kcal - (totals.energy_kcal ?? 0)), 1);
    return { title: `${n(toGo)} kcal to go.`, detail: facts(totals, targets) };
  }

  if (kcal !== null && kcal > DAY_LOCK.kcalMaxPct) {
    return { title: "Calories past target today.", detail: facts(totals, targets) };
  }

  const micro = pickOpenMicro(input.microScore, input.emphasized);
  if (micro) {
    const [label, unit] = microDisplay(micro.key);
    return {
      title: `${capitalize(label)} is still open today.`,
      detail:
        micro.min !== undefined
          ? `${nMicro(micro.value ?? 0)} of ${nMicro(micro.min)} ${unit} so far.`
          : undefined,
    };
  }

  return { title: "Everything's on track." };
}
