// Default meal by local time of day (DESIGN-v2 §Faster logging):
//   breakfast  before 10:30
//   lunch      10:30 – 15:00
//   snack      15:00 – 17:00
//   dinner     17:00 – 21:30
//   snack      21:30 onwards
// Each boundary belongs to the LATER meal (10:30 is lunch).
//
// Depends on the device clock and timezone, so call it on the CLIENT only
// (after hydration or inside an event handler); computing it during SSR gives
// the server's hour and a hydration mismatch.

import type { Meal } from "./types";

const at = (h: number, m = 0) => h * 60 + m;

/** Meal for a minute-of-day (0..1439). */
export function defaultMealForMinutes(minutes: number): Meal {
  if (minutes < at(10, 30)) return "breakfast";
  if (minutes < at(15)) return "lunch";
  if (minutes < at(17)) return "snack";
  if (minutes < at(21, 30)) return "dinner";
  return "snack";
}

/** Meal for a local wall-clock time (defaults to now). */
export function defaultMeal(now: Date = new Date()): Meal {
  return defaultMealForMinutes(now.getHours() * 60 + now.getMinutes());
}
