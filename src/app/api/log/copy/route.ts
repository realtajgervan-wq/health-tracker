import { type NextRequest } from "next/server";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { parseCopy } from "@/lib/log/input";
import { dayOf, dbToLocalTime, localTimeToDb, mealForTime, shiftTimes } from "@/lib/log/time";
import { dayToDbDate, ENTRY_INCLUDE, ENTRY_ORDER, toLogEntryDTO } from "@/lib/log/server";

// POST /api/log/copy { ids: string[], loggedAt }
// Duplicates the signed-in user's own entries (one, or a whole eating moment)
// onto another time and/or day. The earliest copied entry lands at loggedAt
// and the rest keep their spacing. All-or-nothing: if any id isn't one of
// this user's entries the whole request is "not found" and nothing is copied.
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

  const parsed = parseCopy(body);
  if ("error" in parsed) return Response.json({ error: parsed.error }, { status: 400 });
  const { ids, loggedAt } = parsed.value;

  const sources = await prisma.logEntry.findMany({
    where: { id: { in: ids }, userId },
    orderBy: ENTRY_ORDER,
  });
  if (sources.length !== ids.length) {
    return Response.json({ error: "Entry not found" }, { status: 404 });
  }

  const times = shiftTimes(
    sources.map((s) => dbToLocalTime(s.loggedAt)),
    loggedAt,
  );
  const date = dayOf(loggedAt);
  const created = await prisma.$transaction(
    sources.map((s, i) =>
      prisma.logEntry.create({
        data: {
          userId,
          date: dayToDbDate(date),
          loggedAt: localTimeToDb(times[i]),
          meal: mealForTime(times[i]),
          foodId: s.foodId,
          gramsConsumed: s.gramsConsumed,
        },
        include: ENTRY_INCLUDE,
      }),
    ),
  );
  return Response.json({ entries: created.map(toLogEntryDTO) }, { status: 201 });
}
