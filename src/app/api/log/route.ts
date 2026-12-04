import { type NextRequest } from "next/server";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { visibleFoodWhere } from "@/lib/food/visibility";
import { DAY_RE } from "@/lib/date";
import { isMeal } from "@/lib/log/types";
import { dayToDbDate, ENTRY_INCLUDE, toLogEntryDTO } from "@/lib/log/server";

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
    orderBy: { id: "asc" }, // cuids are time-sortable: insertion order
  });
  return Response.json({ entries: rows.map(toLogEntryDTO) });
}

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

  const { date, meal, foodId, gramsConsumed } = (body ?? {}) as Record<string, unknown>;
  if (typeof date !== "string" || !DAY_RE.test(date)) {
    return Response.json({ error: "date must be YYYY-MM-DD" }, { status: 400 });
  }
  if (!isMeal(meal)) {
    return Response.json(
      { error: "meal must be breakfast | lunch | dinner | snack" },
      { status: 400 },
    );
  }
  if (typeof foodId !== "string" || !foodId) {
    return Response.json({ error: "foodId is required" }, { status: 400 });
  }
  if (typeof gramsConsumed !== "number" || !Number.isFinite(gramsConsumed) || gramsConsumed <= 0) {
    return Response.json({ error: "gramsConsumed must be a positive number" }, { status: 400 });
  }

  // A food is loggable if it's in the shared cache or is this user's own
  // custom food. Someone else's custom food is treated as unknown.
  const food = await prisma.food.findFirst({
    where: { id: foodId, ...visibleFoodWhere(userId) },
    select: { id: true },
  });
  if (!food) {
    return Response.json({ error: "Unknown foodId" }, { status: 400 });
  }

  try {
    const row = await prisma.logEntry.create({
      data: { userId, date: dayToDbDate(date), meal, foodId, gramsConsumed },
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
