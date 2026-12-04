import { type NextRequest } from "next/server";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { visibleFoodWhere } from "@/lib/food/visibility";
import { DAY_RE } from "@/lib/date";
import { parseNewEntry } from "@/lib/log/input";
import { localTimeToDb } from "@/lib/log/time";
import { dayToDbDate, ENTRY_INCLUDE, ENTRY_ORDER, toLogEntryDTO } from "@/lib/log/server";

export async function GET(request: NextRequest) {
  const auth = await requireUser();
  if (auth instanceof Response) return auth;
  const userId = auth;

  const date = request.nextUrl.searchParams.get("date");
  if (!date || !DAY_RE.test(date)) {
    return Response.json({ error: "Missing or invalid ?date=YYYY-MM-DD" }, { status: 400 });
  }

  const rows = await prisma.logEntry.findMany({
    where: { userId, date: dayToDbDate(date) },
    include: ENTRY_INCLUDE,
    orderBy: ENTRY_ORDER,
  });
  return Response.json({ entries: rows.map(toLogEntryDTO) });
}

// POST /api/log { date, loggedAt?, meal?, foodId, gramsConsumed }
// The app sends a local time and no meal (the meal is derived from the time);
// older clients that send only a meal get a typical time for it.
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

  const parsed = parseNewEntry(body);
  if ("error" in parsed) return Response.json({ error: parsed.error }, { status: 400 });
  const { date, loggedAt, meal, foodId, gramsConsumed } = parsed.value;

  // A food is loggable if it's in the shared cache or is this user's own
  // food (custom or quick add). Someone else's is treated as unknown.
  const food = await prisma.food.findFirst({
    where: { id: foodId, ...visibleFoodWhere(userId) },
    select: { id: true },
  });
  if (!food) {
    return Response.json({ error: "Unknown foodId" }, { status: 400 });
  }

  try {
    const row = await prisma.logEntry.create({
      data: {
        userId,
        date: dayToDbDate(date),
        loggedAt: localTimeToDb(loggedAt),
        meal,
        foodId,
        gramsConsumed,
      },
      include: ENTRY_INCLUDE,
    });
    return Response.json({ entry: toLogEntryDTO(row) }, { status: 201 });
  } catch (error) {
    if ((error as { code?: string }).code === "P2003") {
      return Response.json({ error: "Unknown foodId" }, { status: 400 });
    }
    throw error;
  }
}
