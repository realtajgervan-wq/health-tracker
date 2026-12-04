// Time-based log (loggedAt). Times are LOCAL wall-clock strings,
// "YYYY-MM-DDTHH:MM", exactly like log dates are local "YYYY-MM-DD" days: the
// client decides them from its own clock and the server stores them verbatim
// (in a timestamp column read back as if it were UTC, so no timezone math ever
// happens on the server). Pure, so both sides and the tests share it.

import { DAY_RE } from "@/lib/date";
import type { Meal } from "./types";

/** "2026-12-04T08:15" */
export const LOCAL_TIME_RE = /^(\d{4}-\d{2}-\d{2})T([01]\d|2[0-3]):([0-5]\d)$/;

export function isLocalTime(value: unknown): value is string {
  if (typeof value !== "string") return false;
  const m = LOCAL_TIME_RE.exec(value);
  return !!m && DAY_RE.test(m[1]) && isRealDay(m[1]);
}

function isRealDay(day: string): boolean {
  const [y, m, d] = day.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}

/** The calendar day of a local time. */
export function dayOf(time: string): string {
  return time.slice(0, 10);
}

/** "08:15" */
export function clockOf(time: string): string {
  return time.slice(11, 16);
}

/** Minutes since local midnight (0..1439). */
export function minutesOf(time: string): number {
  return Number(time.slice(11, 13)) * 60 + Number(time.slice(14, 16));
}

const pad = (n: number) => String(n).padStart(2, "0");

/** Join a day and a minute-of-day (clamped to the day) into a local time. */
export function atMinutes(day: string, minutes: number): string {
  const m = Math.min(24 * 60 - 1, Math.max(0, Math.round(minutes)));
  return `${day}T${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
}

/** Join a day and an "HH:MM" clock. */
export function atClock(day: string, clock: string): string {
  return `${day}T${clock.slice(0, 5)}`;
}

/** A Date's local wall-clock time (call on the client: it reads the device's zone). */
export function localTimeOf(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(
    date.getHours(),
  )}:${pad(date.getMinutes())}`;
}

/** Now, on this device's clock. Client only. */
export function nowLocal(): string {
  return localTimeOf(new Date());
}

// ---- storage ---------------------------------------------------------------

/** The value Prisma writes into logged_at (wall clock read as UTC). */
export function localTimeToDb(time: string): Date {
  return new Date(`${time}:00.000Z`);
}

/** Back from the column: the same wall-clock string the client sent. */
export function dbToLocalTime(value: Date): string {
  return value.toISOString().slice(0, 16);
}

// ---- meals <-> times --------------------------------------------------------

/** Typical clock time for each old meal: used when an old client sends a meal
 *  but no time, and by the backfill migration (same values). */
export const MEAL_CLOCK: Record<Meal, string> = {
  breakfast: "08:00",
  lunch: "12:30",
  snack: "15:30",
  dinner: "18:30",
};

const at = (h: number, m = 0) => h * 60 + m;

/**
 * The meal a time of day falls in, for the legacy `meal` column (nothing in
 * the UI asks for one any more). Each boundary belongs to the later meal.
 *   breakfast < 10:30 ≤ lunch < 15:00 ≤ snack < 17:00 ≤ dinner < 21:30 ≤ snack
 */
export function mealForMinutes(minutes: number): Meal {
  if (minutes < at(10, 30)) return "breakfast";
  if (minutes < at(15)) return "lunch";
  if (minutes < at(17)) return "snack";
  if (minutes < at(21, 30)) return "dinner";
  return "snack";
}

export function mealForTime(time: string): Meal {
  return mealForMinutes(minutesOf(time));
}

// ---- moving and copying ------------------------------------------------------

/**
 * Where each of a set of entries lands when the set is copied (or moved) so
 * that its earliest entry sits at `target`: the others keep their offsets
 * from the earliest one, clamped to the target day (a 23:30 paste of a meal
 * that spans an hour ends at 23:59, never on the next day).
 */
export function shiftTimes(times: string[], target: string): string[] {
  if (times.length === 0) return [];
  const abs = times.map(absoluteMinutes);
  const first = Math.min(...abs);
  const day = dayOf(target);
  const base = minutesOf(target);
  return abs.map((t) => atMinutes(day, base + (t - first)));
}

/** Minutes since the epoch day, so offsets work across midnight. */
function absoluteMinutes(time: string): number {
  const [y, m, d] = dayOf(time).split("-").map(Number);
  return (Date.UTC(y, m - 1, d) / 60_000) + minutesOf(time);
}

// ---- display -----------------------------------------------------------------

/** "8:15 am" / "12:30 pm": the friendly clock used on rows. */
export function formatClock(time: string): string {
  const minutes = minutesOf(time);
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${pad(m)} ${h < 12 ? "am" : "pm"}`;
}
