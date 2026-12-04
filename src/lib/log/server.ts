// Server-side helpers for the /api/log route handlers.

import { profileFromRow } from "@/lib/food/cache";
import type { ServingOption } from "@/lib/food/types";
import type { Prisma } from "@/generated/prisma/client";
import { dbToLocalTime } from "./time";
import { isMeal, type LogEntryDTO } from "./types";

/** Day view order: by time eaten, then insertion (cuids are time-sortable). */
export const ENTRY_ORDER = [
  { loggedAt: "asc" },
  { id: "asc" },
] satisfies Prisma.LogEntryOrderByWithRelationInput[];

export const ENTRY_INCLUDE = {
  food: { include: { per100g: true } },
} satisfies Prisma.LogEntryInclude;

type EntryRow = Prisma.LogEntryGetPayload<{ include: typeof ENTRY_INCLUDE }>;

/**
 * The date column is date-only; Prisma surfaces it as a Date at UTC midnight.
 * Slicing the ISO string recovers the exact YYYY-MM-DD the client stored —
 * no timezone math on the server, ever.
 */
export function rowDay(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/** Parse a client YYYY-MM-DD into the value Prisma stores into @db.Date. */
export function dayToDbDate(day: string): Date {
  return new Date(`${day}T00:00:00.000Z`);
}

export function toLogEntryDTO(row: EntryRow): LogEntryDTO {
  if (!row.food.per100g) {
    // Unreachable for entries created through the API: only cached foods
    // (which always carry a profile) can be logged.
    throw new Error(`Food ${row.food.id} has no nutrient profile`);
  }
  if (!isMeal(row.meal)) throw new Error(`Unknown meal: ${row.meal}`);

  return {
    id: row.id,
    date: rowDay(row.date),
    loggedAt: dbToLocalTime(row.loggedAt),
    meal: row.meal,
    gramsConsumed: row.gramsConsumed,
    food: {
      id: row.food.id,
      source: row.food.source,
      name: row.food.name,
      brand: row.food.brand,
      servingOptions: row.food.servingOptions as unknown as ServingOption[],
      defaultServingG: row.food.defaultServingG,
      per100g: profileFromRow(row.food.per100g),
      category: row.food.category,
    },
  };
}
