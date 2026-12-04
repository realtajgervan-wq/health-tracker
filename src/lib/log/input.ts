// Request-body parsing for the /api/log routes: pure, so the rules (what a
// valid time is, how a missing meal or time is filled in) are unit-tested
// without a database.

import { DAY_RE } from "@/lib/date";
import { atClock, dayOf, isLocalTime, MEAL_CLOCK, mealForTime } from "./time";
import { isMeal, type Meal } from "./types";

type Parsed<T> = { value: T } | { error: string };

const MEAL_ERROR = "meal must be breakfast | lunch | dinner | snack";
const TIME_ERROR = "loggedAt must be a local time YYYY-MM-DDTHH:MM";

function positiveGrams(v: unknown): v is number {
  return typeof v === "number" && Number.isFinite(v) && v > 0 && v <= 100_000;
}

export interface NewEntryWhen {
  date: string;
  loggedAt: string;
  meal: Meal;
}

/**
 * The when of a new entry. Accepts any of:
 *   { date, loggedAt }        → meal derived from the time (the app)
 *   { date, loggedAt, meal }  → both as given
 *   { date, meal }            → a typical time for that meal (older clients)
 * loggedAt must fall on `date`.
 */
export function parseWhen(raw: Record<string, unknown>): Parsed<NewEntryWhen> {
  const { date, loggedAt, meal } = raw;
  if (typeof date !== "string" || !DAY_RE.test(date)) return { error: "date must be YYYY-MM-DD" };
  if (meal !== undefined && meal !== null && !isMeal(meal)) return { error: MEAL_ERROR };

  if (loggedAt !== undefined && loggedAt !== null) {
    if (!isLocalTime(loggedAt)) return { error: TIME_ERROR };
    if (dayOf(loggedAt) !== date) return { error: "loggedAt must be on date" };
    return { value: { date, loggedAt, meal: isMeal(meal) ? meal : mealForTime(loggedAt) } };
  }
  if (!isMeal(meal)) return { error: "loggedAt (or meal) is required" };
  return { value: { date, loggedAt: atClock(date, MEAL_CLOCK[meal]), meal } };
}

export interface NewEntry extends NewEntryWhen {
  foodId: string;
  gramsConsumed: number;
}

export function parseNewEntry(body: unknown): Parsed<NewEntry> {
  const raw = (body ?? {}) as Record<string, unknown>;
  const when = parseWhen(raw);
  if ("error" in when) return when;
  const { foodId, gramsConsumed } = raw;
  if (typeof foodId !== "string" || !foodId) return { error: "foodId is required" };
  if (!positiveGrams(gramsConsumed)) return { error: "gramsConsumed must be a positive number" };
  return { value: { ...when.value, foodId, gramsConsumed } };
}

export interface EntryPatch {
  gramsConsumed?: number;
  meal?: Meal;
  /** A move: the new local time; the entry's date follows it. */
  loggedAt?: string;
}

/**
 * PATCH /api/log/[id]: change the amount, the time (which can be on another
 * day: a move), or the legacy meal. A new time without a meal re-derives the
 * meal from it. `date`, if sent, must agree with loggedAt.
 */
export function parseEntryPatch(
  body: unknown,
  opts: { allowEmpty?: boolean } = {},
): Parsed<EntryPatch & { date?: string }> {
  const raw = (body ?? {}) as Record<string, unknown>;
  const out: EntryPatch & { date?: string } = {};

  if (raw.gramsConsumed !== undefined) {
    if (!positiveGrams(raw.gramsConsumed)) return { error: "gramsConsumed must be a positive number" };
    out.gramsConsumed = raw.gramsConsumed;
  }
  if (raw.meal !== undefined) {
    if (!isMeal(raw.meal)) return { error: MEAL_ERROR };
    out.meal = raw.meal;
  }
  if (raw.loggedAt !== undefined) {
    if (!isLocalTime(raw.loggedAt)) return { error: TIME_ERROR };
    if (raw.date !== undefined && raw.date !== dayOf(raw.loggedAt)) {
      return { error: "loggedAt must be on date" };
    }
    out.loggedAt = raw.loggedAt;
    out.date = dayOf(raw.loggedAt);
    out.meal ??= mealForTime(raw.loggedAt);
  } else if (raw.date !== undefined) {
    return { error: "To move an entry, send loggedAt" };
  }
  if (Object.keys(out).length === 0 && !opts.allowEmpty) return { error: "Nothing to update" };
  return { value: out };
}

/** Most entries one copy request may duplicate (a big meal is ~15). */
export const COPY_MAX = 50;

export interface CopyRequest {
  ids: string[];
  /** Where the earliest copied entry lands; the rest keep their spacing. */
  loggedAt: string;
}

export function parseCopy(body: unknown): Parsed<CopyRequest> {
  const raw = (body ?? {}) as Record<string, unknown>;
  const { ids, loggedAt } = raw;
  if (!Array.isArray(ids) || ids.length === 0) return { error: "ids must be a non-empty array" };
  if (ids.length > COPY_MAX) return { error: `At most ${COPY_MAX} entries per copy` };
  if (!ids.every((id) => typeof id === "string" && id.length > 0 && id.length <= 64)) {
    return { error: "ids must be entry ids" };
  }
  if (!isLocalTime(loggedAt)) return { error: TIME_ERROR };
  return { value: { ids: [...new Set(ids as string[])], loggedAt } };
}
