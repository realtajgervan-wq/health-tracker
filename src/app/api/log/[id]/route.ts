import { type NextRequest } from "next/server";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { parseQuickValues, QUICK_GRAMS } from "@/lib/food/quick";
import { createQuickFood, dropQuickFoodIfUnused } from "@/lib/food/quick-store";
import { parseEntryPatch } from "@/lib/log/input";
import { localTimeToDb } from "@/lib/log/time";
import { dayToDbDate, ENTRY_INCLUDE, toLogEntryDTO } from "@/lib/log/server";

const notFound = () => Response.json({ error: "Entry not found" }, { status: 404 });

// PATCH /api/log/[id] { gramsConsumed?, loggedAt?, meal?, quick? }
// loggedAt changes the time; on another day it's a move (date follows it).
// quick { kcal, protein_g, carbs_g, fat_g, name } re-types a quick add: the
// entry gets a fresh quick food (copies of it keep theirs).
export async function PATCH(
  request: NextRequest,
  ctx: RouteContext<"/api/log/[id]">,
) {
  const auth = await requireUser();
  if (auth instanceof Response) return auth;
  const userId = auth;
  const { id } = await ctx.params;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 });
  }
  const raw = (body ?? {}) as Record<string, unknown>;

  let quick = null;
  if (raw.quick !== undefined) {
    if (!raw.quick || typeof raw.quick !== "object") {
      return Response.json({ error: "quick must be an object" }, { status: 400 });
    }
    const parsedQuick = parseQuickValues(raw.quick as Record<string, unknown>);
    if ("error" in parsedQuick) return Response.json({ error: parsedQuick.error }, { status: 400 });
    quick = parsedQuick.value;
  }
  const parsed = parseEntryPatch(raw, { allowEmpty: quick !== null });
  if ("error" in parsed) return Response.json({ error: parsed.error }, { status: 400 });
  const { gramsConsumed, meal, loggedAt, date } = parsed.value;

  // Scoped by owner: another user's entry id is simply "not found".
  const current = await prisma.logEntry.findFirst({
    where: { id, userId },
    include: { food: { select: { id: true, source: true } } },
  });
  if (!current) return notFound();
  if (quick && current.food.source !== "quick") {
    return Response.json({ error: "Only quick adds take calories directly" }, { status: 400 });
  }
  if (gramsConsumed !== undefined && current.food.source === "quick") {
    return Response.json({ error: "Change a quick add's calories instead" }, { status: 400 });
  }

  const row = await prisma.$transaction(async (tx) => {
    const foodId = quick ? await createQuickFood(tx, userId, quick) : undefined;
    const updated = await tx.logEntry.update({
      where: { id, userId },
      data: {
        ...(gramsConsumed !== undefined && { gramsConsumed }),
        ...(meal !== undefined && { meal }),
        ...(loggedAt !== undefined && { loggedAt: localTimeToDb(loggedAt) }),
        ...(date !== undefined && { date: dayToDbDate(date) }),
        ...(foodId && { foodId, gramsConsumed: QUICK_GRAMS }),
      },
      include: ENTRY_INCLUDE,
    });
    if (foodId) await dropQuickFoodIfUnused(tx, userId, current.foodId);
    return updated;
  });
  return Response.json({ entry: toLogEntryDTO(row) });
}

export async function DELETE(
  _request: NextRequest,
  ctx: RouteContext<"/api/log/[id]">,
) {
  const auth = await requireUser();
  if (auth instanceof Response) return auth;
  const userId = auth;
  const { id } = await ctx.params;

  const entry = await prisma.logEntry.findFirst({ where: { id, userId }, select: { foodId: true } });
  if (!entry) return notFound();
  try {
    await prisma.$transaction(async (tx) => {
      await tx.logEntry.delete({ where: { id, userId } });
      // A quick add's hidden food goes with its last entry.
      await dropQuickFoodIfUnused(tx, userId, entry.foodId);
    });
    return new Response(null, { status: 204 });
  } catch (error) {
    if ((error as { code?: string }).code === "P2025") return notFound();
    throw error;
  }
}
