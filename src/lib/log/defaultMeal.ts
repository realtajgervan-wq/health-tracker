// The legacy meal slot for a local wall-clock time. Logging no longer asks
// for a meal: the `meal` column is derived from the time eaten (see
// time.ts, mealForMinutes) so old data and old clients keep working.
//
// Depends on the device clock and timezone, so call it on the CLIENT only.

import { mealForMinutes } from "./time";
import type { Meal } from "./types";

/** Meal for a minute-of-day (0..1439). */
export const defaultMealForMinutes = mealForMinutes;

/** Meal for a local wall-clock time (defaults to now). */
export function defaultMeal(now: Date = new Date()): Meal {
  return mealForMinutes(now.getHours() * 60 + now.getMinutes());
}
