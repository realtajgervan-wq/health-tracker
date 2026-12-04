// Trend time-ranges shared by the chart + range selector. `from` is derived
// from the client's local "today" so a range always ends on the current day.

import { addDays, shortDay, todayLocal } from "@/lib/date";

export type RangeId = "1M" | "3M" | "6M" | "1Y" | "all";

export const RANGES: { id: RangeId; label: string; days: number | null }[] = [
  { id: "1M", label: "1M", days: 30 },
  { id: "3M", label: "3M", days: 90 },
  { id: "6M", label: "6M", days: 180 },
  { id: "1Y", label: "1Y", days: 365 },
  { id: "all", label: "All", days: null },
];

/** Resolve a range id to an inclusive [from, to] day pair (ends today). */
export function rangeWindow(id: RangeId): { from: string; to: string } {
  const to = todayLocal();
  const days = RANGES.find((r) => r.id === id)?.days ?? null;
  const from = days === null ? "2000-01-01" : addDays(to, -(days - 1));
  return { from, to };
}

/** The window a range covers, as real dates ("6 Sep – today") rather than
 *  repeating the pill's "3M". Pass the first logged day for All time. */
export function spanText(from: string | null, to: string): string {
  if (!from) return "Everything you've logged";
  return `${shortDay(from, Number(to.slice(0, 4)))} \u2013 today`;
}
