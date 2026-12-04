import { type NextRequest } from "next/server";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { parseQuickValues, QUICK_GRAMS } from "@/lib/food/quick";
import { createQuickFood } from "@/lib/food/quick-store";
import { parseWhen } from "@/lib/log/input";
import { localTimeToDb } from "@/lib/log/time";
import { dayToDbDate, ENTRY_INCLUDE, toLogEntryDTO } from "@/lib/log/server";

// POST /api/log/quick { date, loggedAt, kcal, protein_g?, carbs_g?, fat_g?, name? }
// Logs calories and macros typed straight in. Stored as a log entry backed by
// a private quick-add food (micros unknown) that only this user can see.
export async function POST(request: NextRequest) {
  const auth = await requireUser();
  if (auth instanceof Response) return auth;
  const userId = auth;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 });
  }
  const raw = (body ?? {}) as Record<string, unknown>;
  const when = parseWhen(raw);
  if ("error" in when) return Response.json({ error: when.error }, { status: 400 });
  const values = parseQuickValues(raw);
  if ("error" in values) return Response.json({ error: values.error }, { status: 400 });
  const { date, loggedAt, meal } = when.value;

  const row = await prisma.$transaction(async (tx) => {
    const foodId = await createQuickFood(tx, userId, values.value);
    return tx.logEntry.create({
      data: {
        userId,
        date: dayToDbDate(date),
        loggedAt: localTimeToDb(loggedAt),
        meal,
        foodId,
        gramsConsumed: QUICK_GRAMS,
      },
      include: ENTRY_INCLUDE,
    });
  });
  return Response.json({ entry: toLogEntryDTO(row) }, { status: 201 });
}
