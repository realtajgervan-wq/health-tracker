// Contributors (micros on Today) — pure state words, ordering and the
// collapsed selection, kept out of the component so they're unit-tested.
// Guardrail: state words are gentle; warn/alert states always carry a word.

import type { NutrientKey } from "@/lib/food/types";
import type { MicroScore } from "@/lib/goals/score";

export type ContributorState =
  | "over" // over a real ceiling (sodium)
  | "high" // above upper guidance
  | "open" // low, under ALMOST_PCT of target
  | "almost" // low, ALMOST_PCT of target or more
  | "ok" // ceiling-only nutrient within its limit
  | "met"
  | "unknown";

/** Below this share of target a gap reads "Open"; at or above it, "Almost". */
export const ALMOST_PCT = 0.7;

/** Rows shown before "Show N more". */
export const COLLAPSED_ROWS = 5;

export function contributorState(m: MicroScore): ContributorState {
  switch (m.status) {
    case "low":
      return (m.pct ?? 0) >= ALMOST_PCT ? "almost" : "open";
    case "met":
      return "met";
    case "high":
      return "high";
    case "over":
      return "over";
    case "ok":
      return "ok";
    default:
      return "unknown";
  }
}

/** Display order: anything needing a look first, settled items last. */
const ORDER: ContributorState[] = ["over", "high", "open", "almost", "unknown", "ok", "met"];

function emphasisRank(emphasized: readonly NutrientKey[]) {
  return (key: NutrientKey) => {
    const i = emphasized.indexOf(key);
    return i === -1 ? emphasized.length : i;
  };
}

/** Every micro in display order: state, then preset emphasis, then widest gap. */
export function sortContributors(
  micros: readonly MicroScore[],
  emphasized: readonly NutrientKey[] = [],
): MicroScore[] {
  const rank = emphasisRank(emphasized);
  return [...micros].sort((a, b) => {
    const sa = ORDER.indexOf(contributorState(a));
    const sb = ORDER.indexOf(contributorState(b));
    if (sa !== sb) return sa - sb;
    const er = rank(a.key) - rank(b.key);
    if (er !== 0) return er;
    return (a.pct ?? 0) - (b.pct ?? 0);
  });
}

/**
 * The collapsed view: at most `cap` rows. Over-limit and above-guidance rows
 * are always included (they carry the warn/alert words); then open gaps on
 * preset-emphasized micros; then the widest remaining gaps. Returned in
 * display order.
 */
export function collapsedContributors(
  micros: readonly MicroScore[],
  emphasized: readonly NutrientKey[] = [],
  cap: number = COLLAPSED_ROWS,
): MicroScore[] {
  const picked = new Set<NutrientKey>();
  const flagged = micros.filter((m) => {
    const st = contributorState(m);
    return st === "over" || st === "high";
  });
  for (const m of flagged) picked.add(m.key);

  const gaps = micros.filter((m) => m.status === "low");
  const rank = emphasisRank(emphasized);
  const emphasizedGaps = gaps
    .filter((m) => emphasized.includes(m.key))
    .sort((a, b) => rank(a.key) - rank(b.key));
  const widest = [...gaps].sort((a, b) => (a.pct ?? 0) - (b.pct ?? 0));

  for (const m of [...emphasizedGaps, ...widest]) {
    if (picked.size >= cap) break;
    picked.add(m.key);
  }

  return sortContributors(micros, emphasized).filter((m) => picked.has(m.key));
}
