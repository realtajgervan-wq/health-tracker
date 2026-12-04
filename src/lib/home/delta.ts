// Log feedback, quiet channel (DESIGN-v2 §Reward moments item 1, PLAN §4):
// the delta chip ("+32 g protein") shown on Today after food was logged,
// wherever the logging happened. Pure: snapshot comparison, the pick rule and
// the per-date last-seen store over an injectable Storage.

import type { MacroTargets } from "@/lib/goals/types";
import type { MacroTotals } from "@/lib/rewards/criteria";

export type DeltaMetric = "kcal" | "protein" | "carbs" | "fat";

/** The four numbers the chip compares, per date. */
export type Snapshot = Record<DeltaMetric, number>;

export interface Delta {
  metric: DeltaMetric;
  /** Rounded, always >= 1. */
  amount: number;
  /** "+32 g protein" / "+240 kcal". */
  label: string;
}

const MACROS = ["protein", "carbs", "fat"] as const;

/** Rounded to 0.1 so float noise never reads as a change. */
export function snapshotOf(totals: MacroTotals | null | undefined): Snapshot {
  const r = (n: number | null | undefined) => Math.round((n ?? 0) * 10) / 10;
  return {
    kcal: r(totals?.energy_kcal),
    protein: r(totals?.protein_g),
    carbs: r(totals?.carbs_g),
    fat: r(totals?.fat_g),
  };
}

const TARGET: Record<(typeof MACROS)[number], keyof MacroTargets> = {
  protein: "protein_g",
  carbs: "carbs_g",
  fat: "fat_g",
};

/**
 * The chip for an increase: the macro with the largest increase relative to
 * its target (so 30 g protein outranks 30 g carbs), else calories when no
 * macro moved by a whole gram. null when nothing went up.
 */
const PROTEIN_LEAD = 0.1;

export function pickDelta(
  increase: Partial<Snapshot>,
  targets: MacroTargets | null | undefined,
): Delta | null {
  // Protein leads whenever it moved meaningfully (>= 10% of its target): a
  // salmon fillet should read "+38 g protein", not "+21 g fat".
  const protein = Math.round(increase.protein ?? 0);
  const proteinTarget = targets?.protein_g;
  if (protein >= 1 && proteinTarget && protein / proteinTarget >= PROTEIN_LEAD) {
    return { metric: "protein", amount: protein, label: `+${fmt(protein)} g protein` };
  }
  let best: { metric: (typeof MACROS)[number]; amount: number; rel: number } | null = null;
  for (const m of MACROS) {
    const amount = Math.round(increase[m] ?? 0);
    if (amount < 1) continue;
    const target = targets?.[TARGET[m]];
    const rel = target && target > 0 ? amount / target : amount / 100;
    if (!best || rel > best.rel) best = { metric: m, amount, rel };
  }
  if (best) {
    return { metric: best.metric, amount: best.amount, label: `+${fmt(best.amount)} g ${best.metric}` };
  }
  const kcal = Math.round(increase.kcal ?? 0);
  if (kcal >= 1) return { metric: "kcal", amount: kcal, label: `+${fmt(kcal)} kcal` };
  return null;
}

/** next - prev, keeping only increases. */
export function increaseBetween(prev: Snapshot, next: Snapshot): Partial<Snapshot> {
  const out: Partial<Snapshot> = {};
  for (const k of ["kcal", ...MACROS] as const) {
    const d = next[k] - prev[k];
    if (d > 0) out[k] = d;
  }
  return out;
}

/** prev + a logged delta (for a feedback event that arrives before the refetch). */
export function addTo(prev: Snapshot, delta: Partial<Snapshot>): Snapshot {
  return {
    kcal: prev.kcal + (delta.kcal ?? 0),
    protein: prev.protein + (delta.protein ?? 0),
    carbs: prev.carbs + (delta.carbs ?? 0),
    fat: prev.fat + (delta.fat ?? 0),
  };
}

function fmt(n: number): string {
  return n.toLocaleString("en-US");
}

// ------------------------------------------------------------ last-seen store

export const LAST_SEEN_KEY = "ht:lastseen:v1";
/** Dates kept; older ones drop off on write. */
const KEEP = 8;

export interface SeenStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

function readAll(storage: SeenStorage | null): Record<string, Snapshot> {
  if (!storage) return {};
  try {
    const parsed: unknown = JSON.parse(storage.getItem(LAST_SEEN_KEY) ?? "{}");
    return parsed && typeof parsed === "object" ? (parsed as Record<string, Snapshot>) : {};
  } catch {
    return {};
  }
}

function isSnapshot(v: unknown): v is Snapshot {
  if (!v || typeof v !== "object") return false;
  const s = v as Record<string, unknown>;
  return ["kcal", ...MACROS].every((k) => typeof s[k] === "number" && Number.isFinite(s[k]));
}

/** The last-seen snapshot for a date, or null (first look this session). */
export function readSeen(storage: SeenStorage | null, date: string): Snapshot | null {
  const v = readAll(storage)[date];
  return isSnapshot(v) ? v : null;
}

/** Store a date's snapshot, keeping the most recent KEEP dates. Never throws. */
export function writeSeen(storage: SeenStorage | null, date: string, snap: Snapshot): void {
  if (!storage) return;
  try {
    const all = readAll(storage);
    all[date] = snap;
    const dates = Object.keys(all).sort().slice(-KEEP);
    storage.setItem(LAST_SEEN_KEY, JSON.stringify(Object.fromEntries(dates.map((d) => [d, all[d]]))));
  } catch {
    // quota / private mode: no chip next time, nothing breaks
  }
}
