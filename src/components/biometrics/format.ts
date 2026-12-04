// Neutral number phrasing for Body cards (DESIGN-v2 guardrail: weight is data).
// A change reads as a plain signed number over a span of days, never as a
// judgment: "−1.8 lb over 30 days".

import { fmt } from "@/components/log/format";

const MINUS = "−";

/** "+0.4" / "−1.8" / "0" with a true minus sign. */
export function signed(value: number, decimals: number): string {
  const rounded = Number(value.toFixed(decimals));
  if (rounded === 0) return "0";
  return `${rounded > 0 ? "+" : MINUS}${fmt(Math.abs(rounded), decimals)}`;
}

/** Whole days between two YYYY-MM-DD dates (b − a). */
export function daysBetween(a: string, b: string): number {
  const [ay, am, ad] = a.split("-").map(Number);
  const [by, bm, bd] = b.split("-").map(Number);
  return Math.round((Date.UTC(by, bm - 1, bd) - Date.UTC(ay, am - 1, ad)) / 86_400_000);
}

/** "over 30 days" / "over 1 day". */
export function overDays(days: number): string {
  return `over ${days} day${days === 1 ? "" : "s"}`;
}

/** "−1.8 lb over 30 days", or null when there's no span to compare. */
export function changeLine(
  points: Array<{ date: string; value: number }>,
  unit: string,
  decimals: number,
): string | null {
  if (points.length < 2) return null;
  const first = points[0];
  const last = points[points.length - 1];
  const days = daysBetween(first.date, last.date);
  if (days <= 0) return null;
  const delta = last.value - first.value;
  const n = signed(delta, decimals);
  return n === "0" ? `No change ${overDays(days)}` : `${n} ${unit} ${overDays(days)}`;
}
