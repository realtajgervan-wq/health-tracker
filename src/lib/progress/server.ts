// Server edge for the Progress area (SPEC §13 Part A). Reads existing log rows
// and returns ONE summed nutrient profile per logged day in the range — no new
// storage. The pure aggregation (./aggregate) runs client-side over this, so
// the database work here stays a plain read + per-day sum.

import { prisma } from "@/lib/db";
import { profileFromRow } from "@/lib/food/cache";
import { scaleProfile, sumProfiles } from "@/lib/food/scale";
import { dayToDbDate, rowDay } from "@/lib/log/server";
import type { DayNutrition } from "./types";

/**
 * Summed daily totals for every day in [from, to] that has log entries. Days
 * with no entries are omitted (the aggregation treats them as unlogged gaps).
 */
export async function dailyNutrition(
  userId: string,
  from: string,
  to: string,
): Promise<DayNutrition[]> {
  const rows = await prisma.logEntry.findMany({
    where: { userId, date: { gte: dayToDbDate(from), lte: dayToDbDate(to) } },
    include: { food: { include: { per100g: true } } },
    orderBy: { date: "asc" },
  });

  // Group scaled per-entry profiles by calendar day, then sum each day.
  const byDay = new Map<string, ReturnType<typeof scaleProfile>[]>();
  for (const row of rows) {
    if (!row.food.per100g) continue; // only cached foods carry a profile
    const day = rowDay(row.date);
    const scaled = scaleProfile(
      profileFromRow(row.food.per100g),
      row.gramsConsumed,
    );
    const list = byDay.get(day);
    if (list) list.push(scaled);
    else byDay.set(day, [scaled]);
  }

  return [...byDay.entries()]
    .map(([date, profiles]) => ({ date, totals: sumProfiles(profiles) }))
    .sort((a, b) => (a.date < b.date ? -1 : 1));
}
