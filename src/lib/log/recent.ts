// "Recent" foods for the add-food overlay (DESIGN-v2 §Faster logging): the
// foods most recently logged, one per food, newest first, each with the
// serving and meal it was last logged with. Quick adds are left out. Pure so it can be unit-tested; the
// route handler feeds it the newest ~60 entries.

import type { LogEntryDTO, LogFood, Meal } from "./types";

export interface RecentFood {
  food: LogFood;
  /** The serving the food was last logged with (the remembered serving). */
  gramsConsumed: number;
  meal: Meal;
  /** Local calendar day of that last use, YYYY-MM-DD. */
  date: string;
}

export const RECENT_DEFAULT_LIMIT = 30;
export const RECENT_MAX_LIMIT = 60;
/** How many entries the route scans before deduping. */
export const RECENT_SCAN = 60;

/** Parse ?limit=, clamped to 1..RECENT_MAX_LIMIT; anything invalid → default. */
export function parseRecentLimit(raw: string | null): number {
  if (raw === null || raw.trim() === "") return RECENT_DEFAULT_LIMIT;
  const n = Number(raw);
  if (!Number.isFinite(n)) return RECENT_DEFAULT_LIMIT;
  return Math.min(RECENT_MAX_LIMIT, Math.max(1, Math.floor(n)));
}

/**
 * Dedupe entries by food. `entries` must be NEWEST FIRST; the first (most
 * recent) use of each food wins and the output keeps that order.
 */
export function dedupeRecent(
  entries: LogEntryDTO[],
  limit: number = RECENT_DEFAULT_LIMIT,
): RecentFood[] {
  const seen = new Set<string>();
  const out: RecentFood[] = [];
  for (const e of entries) {
    if (out.length >= limit) break;
    if (seen.has(e.food.id)) continue;
    // Quick adds are one-offs with no serving to remember: not chips.
    if (e.food.source === "quick") continue;
    seen.add(e.food.id);
    out.push({ food: e.food, gramsConsumed: e.gramsConsumed, meal: e.meal, date: e.date });
  }
  return out;
}
