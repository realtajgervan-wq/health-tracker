import { type NextRequest } from "next/server";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { parseCopy } from "@/lib/log/input";
import { dayOf, dbToLocalTime, localTimeToDb, mealForTime, shiftTimes } from "@/lib/log/time";
import { dayToDbDate, ENTRY_INCLUDE, ENTRY_ORDER, toLogEntryDTO } from "@/lib/log/server";

// POST /api/log/move { ids: string[], loggedAt }
// Moves a whole eating moment to another time and/or day in one step (a
// single entry can also use PATCH /api/log/[id]). Same rules as copy: the
// earliest lands at loggedAt, the rest keep their spacing, and if any id isn't
// one of this user's entries nothing moves.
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

  const rows = await prisma.logEntry.findMany({
    where: { id: { in: ids }, userId },
    orderBy: ENTRY_ORDER,
  });
  if (rows.length !== ids.length) {
    return Response.json({ error: "Entry not found" }, { status: 404 });
  }

  const times = shiftTimes(rows.map((r) => dbToLocalTime(r.loggedAt)), loggedAt);
  const date = dayToDbDate(dayOf(loggedAt));
  const moved = await prisma.$transaction(
    rows.map((r, i) =>
      prisma.logEntry.update({
        // Still owner-scoped, even though the rows were just checked.
        where: { id: r.id, userId },
        data: { date, loggedAt: localTimeToDb(times[i]), meal: mealForTime(times[i]) },
        include: ENTRY_INCLUDE,
      }),
    ),
  );
  return Response.json({ entries: moved.map(toLogEntryDTO) });
}
