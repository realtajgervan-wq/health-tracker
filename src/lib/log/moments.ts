// Eating moments: the day's entries in time order, with entries that were
// eaten close together grouped as one moment and given a soft time-of-day
// name ("Morning", "Midday", "Evening"...). No fixed Breakfast/Lunch/Dinner
// slots: someone who skips breakfast simply has no morning moment, and two
// snacks an hour apart are two moments.

import { minutesOf } from "./time";

/** An entry joins the moment if it's within this of the moment's last entry... */
export const MOMENT_GAP_MIN = 45;
/** ...and the moment doesn't stretch past this from its first entry, so a
 *  day of grazing doesn't collapse into one long moment. */
export const MOMENT_SPAN_MIN = 90;

export type MomentPart = "night" | "morning" | "midday" | "afternoon" | "evening" | "late";

export const MOMENT_WORD: Record<MomentPart, string> = {
  night: "Night",
  morning: "Morning",
  midday: "Midday",
  afternoon: "Afternoon",
  evening: "Evening",
  late: "Late evening",
};

const at = (h: number, m = 0) => h * 60 + m;

/** Soft time-of-day for a minute of the day. */
export function partOfDay(minutes: number): MomentPart {
  if (minutes < at(5)) return "night";
  if (minutes < at(11)) return "morning";
  if (minutes < at(14, 30)) return "midday";
  if (minutes < at(17)) return "afternoon";
  if (minutes < at(21, 30)) return "evening";
  return "late";
}

export interface Moment<T> {
  /** Stable within a render: the first entry's id. */
  key: string;
  part: MomentPart;
  /** Local times of the first and last entries. */
  start: string;
  end: string;
  entries: T[];
}

/**
 * Sort by time (ties keep their input order, so insertion order breaks them)
 * and group. Entries must all be from one day.
 */
export function groupMoments<T extends { id: string; loggedAt: string }>(entries: T[]): Moment<T>[] {
  const sorted = entries
    .map((entry, i) => ({ entry, i, t: minutesOf(entry.loggedAt) }))
    .sort((a, b) => a.t - b.t || a.i - b.i);

  const moments: Moment<T>[] = [];
  let firstT = 0;
  let lastT = 0;
  for (const { entry, t } of sorted) {
    const current = moments.at(-1);
    if (current && t - lastT <= MOMENT_GAP_MIN && t - firstT <= MOMENT_SPAN_MIN) {
      current.entries.push(entry);
      current.end = entry.loggedAt;
      lastT = t;
      continue;
    }
    moments.push({
      key: entry.id,
      part: partOfDay(t),
      start: entry.loggedAt,
      end: entry.loggedAt,
      entries: [entry],
    });
    firstT = t;
    lastT = t;
  }
  return moments;
}
