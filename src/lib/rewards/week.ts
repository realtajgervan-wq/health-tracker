// Week strip + logging streak (DESIGN-v2 §Reward moments item 4, PLAN §4).
// Pure functions over the existing /api/progress shape (one summed profile per
// LOGGED day), so the strip needs no new storage.
//
// Guardrails encoded here:
// - A missed day is just "empty": no failure state exists.
// - "Locked" comes only from isDayLocked (90% calorie floor), so an
//   under-eating day is "logged", never "locked".
// - The streak counts showing up (any food logged). If today isn't logged
//   yet it counts through yesterday, so it is never shown as broken mid-day.

import { addDays } from "@/lib/date";
import type { MacroTargets } from "@/lib/goals/types";
import { isDayLocked, type MacroTotals } from "./criteria";

export type PipState = "empty" | "logged" | "locked";

/** Monday-first index (Mon = 0 … Sun = 6) of a local YYYY-MM-DD day. */
function mondayIndex(day: string): number {
  const [y, m, d] = day.split("-").map(Number);
  return (new Date(y, m - 1, d).getDay() + 6) % 7;
}

/** The seven local dates, Monday to Sunday, of the week containing `today`. */
export function weekDays(today: string): string[] {
  const monday = addDays(today, -mondayIndex(today));
  return Array.from({ length: 7 }, (_, i) => addDays(monday, i));
}

/**
 * One pip. `dayTotals` is the day's entry from /api/progress, or undefined
 * when the day has no log rows. Any logged food makes the day "logged"; only
 * the Day-locked criteria make it "locked".
 */
export function pipState(
  dayTotals: MacroTotals | undefined,
  targets: MacroTargets | null | undefined,
): PipState {
  if (!dayTotals) return "empty";
  return isDayLocked(dayTotals, targets) ? "locked" : "logged";
}

/**
 * Consecutive days with any food logged, ending today, or ending yesterday
 * when today has nothing yet. 0 when neither today nor yesterday is logged.
 */
export function loggingStreak(loggedDates: readonly string[], today: string): number {
  const logged = new Set(loggedDates);
  let day = logged.has(today) ? today : addDays(today, -1);
  let count = 0;
  while (logged.has(day)) {
    count += 1;
    day = addDays(day, -1);
  }
  return count;
}

/** How many pips are locked. */
export function lockedCount(states: readonly PipState[]): number {
  return states.filter((s) => s === "locked").length;
}

export interface WeekPip {
  date: string;
  state: PipState;
  isToday: boolean;
  /** After today: nothing to show and nothing to jump to. */
  isFuture: boolean;
}

/** The full strip: Mon-Sun pips for the week containing `today`. */
export function weekPips(
  days: ReadonlyArray<{ date: string; totals: MacroTotals }>,
  targets: MacroTargets | null | undefined,
  today: string,
): WeekPip[] {
  const byDate = new Map(days.map((d) => [d.date, d.totals]));
  return weekDays(today).map((date) => ({
    date,
    state: date > today ? "empty" : pipState(byDate.get(date), targets),
    isToday: date === today,
    isFuture: date > today,
  }));
}
