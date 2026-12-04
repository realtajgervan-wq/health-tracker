// LogEntry DTOs shared by the /api/log route handlers and the client UI.

import type { FoodSource, NutrientProfile, ServingOption } from "@/lib/food/types";

export const MEALS = ["breakfast", "lunch", "dinner", "snack"] as const;
export type Meal = (typeof MEALS)[number];

export function isMeal(value: unknown): value is Meal {
  return typeof value === "string" && (MEALS as readonly string[]).includes(value);
}

export interface LogFood {
  id: string;
  /** "quick" marks a quick add (typed calories; micros unknown). */
  source: FoodSource;
  name: string;
  brand: string | null;
  servingOptions: ServingOption[];
  defaultServingG: number;
  per100g: NutrientProfile;
  /** Source category, for the icon (null when unknown). */
  category: string | null;
}

export interface LogEntryDTO {
  id: string;
  date: string; // local calendar day, YYYY-MM-DD
  /** When it was eaten: local wall-clock "YYYY-MM-DDTHH:MM", on `date`. */
  loggedAt: string;
  /** Legacy meal slot, derived from the time; the UI never asks for it. */
  meal: Meal;
  gramsConsumed: number;
  food: LogFood;
}
