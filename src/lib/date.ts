// Calendar-day handling. Log dates are LOCAL calendar days as YYYY-MM-DD
// strings, decided by the client (a late-evening Toronto entry belongs to
// that Toronto day, not the UTC day). The server stores the string into a
// date-only column verbatim and never derives "today" itself.

export const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Today as YYYY-MM-DD in the *runtime's local* timezone (call client-side). */
export function todayLocal(): string {
  return new Date().toLocaleDateString("en-CA");
}

export function addDays(day: string, delta: number): string {
  const [y, m, d] = day.split("-").map(Number);
  const date = new Date(y, m - 1, d + delta); // local-time arithmetic
  return date.toLocaleDateString("en-CA");
}

/** "Thu, Jun 12" style label; "Today"/"Yesterday"/"Tomorrow" when applicable. */
export function dayLabel(day: string): string {
  if (day === todayLocal()) return "Today";
  if (day === addDays(todayLocal(), -1)) return "Yesterday";
  if (day === addDays(todayLocal(), 1)) return "Tomorrow";
  const [y, m, d] = day.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "6 Sep", with the year only when it differs from `thisYear` ("6 Sep 2025").
 *  Fixed month names: newer ICU spells September "Sept" in en-GB. */
export function shortDay(day: string, thisYear: number): string {
  const [y, m, d] = day.split("-").map(Number);
  return y === thisYear ? `${d} ${MONTHS[m - 1]}` : `${d} ${MONTHS[m - 1]} ${y}`;
}
