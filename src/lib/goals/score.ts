// Micronutrient completeness scoring (SPEC.md §6). Operates on the summed
// daily profile from sumProfiles, so it inherits the null discipline: null
// means "no data for this nutrient today" and must never read as a confident
// 0% — it scores as `unknown`, not `low`.

import type { NutrientKey, NutrientProfile } from "@/lib/food/types";
import type { MicroTargets } from "./types";

export type MicroStatus =
  | "met" // value ≥ min
  | "high" // value ≥ min but above upper guidance (max)
  | "low" // value known and < min — a real gap
  | "ok" // ceiling-only nutrient (sodium) known and ≤ max
  | "over" // ceiling-only nutrient above its max
  | "unknown"; // no data logged for this nutrient today

export interface MicroScore {
  key: NutrientKey;
  value: number | null;
  min?: number;
  max?: number;
  /** value/min (or value/max for ceiling-only). null when value is unknown. */
  pct: number | null;
  status: MicroStatus;
}

export interface DayScore {
  micros: MicroScore[];
  /** Micros with a min that are met (or high) — the §6 numerator. */
  metCount: number;
  /** Micros with a min — ceiling-only nutrients don't count toward completeness. */
  trackedCount: number;
  /** metCount / trackedCount, 0 when nothing is tracked. */
  completeness: number;
  /** Share of all targeted micros with any data today — low coverage means
   *  the completeness score may understate, not that intake was poor. */
  coverage: number;
}

export function scoreMicro(
  value: number | null,
  target: { min?: number; max?: number },
): Pick<MicroScore, "pct" | "status"> {
  const { min, max } = target;
  if (value === null) return { pct: null, status: "unknown" };

  if (min === undefined) {
    // Ceiling-only (sodium): pct is share of the ceiling used.
    if (max === undefined) return { pct: null, status: "unknown" };
    return { pct: value / max, status: value > max ? "over" : "ok" };
  }

  const pct = value / min;
  if (value < min) return { pct, status: "low" };
  if (max !== undefined && value > max) return { pct, status: "high" };
  return { pct, status: "met" };
}

export function scoreDay(day: NutrientProfile, targets: MicroTargets): DayScore {
  const micros: MicroScore[] = (
    Object.entries(targets) as [NutrientKey, { min?: number; max?: number }][]
  ).map(([key, target]) => {
    const value = day[key];
    return { key, value, min: target.min, max: target.max, ...scoreMicro(value, target) };
  });

  const tracked = micros.filter((m) => m.min !== undefined);
  const metCount = tracked.filter((m) => m.status === "met" || m.status === "high").length;
  const knownCount = micros.filter((m) => m.value !== null).length;

  return {
    micros,
    metCount,
    trackedCount: tracked.length,
    completeness: tracked.length === 0 ? 0 : metCount / tracked.length,
    coverage: micros.length === 0 ? 0 : knownCount / micros.length,
  };
}
