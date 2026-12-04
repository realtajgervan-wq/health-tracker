import { type NextRequest } from "next/server";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { isMeal, type Meal } from "@/lib/log/types";
import { ENTRY_INCLUDE, toLogEntryDTO } from "@/lib/log/server";

function isNotFound(error: unknown): boolean {
  return (error as { code?: string }).code === "P2025";
}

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

  const { gramsConsumed, meal } = (body ?? {}) as Record<string, unknown>;
  const data: { gramsConsumed?: number; meal?: Meal } = {};

  if (gramsConsumed !== undefined) {
    if (typeof gramsConsumed !== "number" || !Number.isFinite(gramsConsumed) || gramsConsumed <= 0) {
      return Response.json({ error: "gramsConsumed must be a positive number" }, { status: 400 });
    }
    data.gramsConsumed = gramsConsumed;
  }
  if (meal !== undefined) {
    if (!isMeal(meal)) {
      return Response.json(
        { error: "meal must be breakfast | lunch | dinner | snack" },
        { status: 400 },
      );
    }
    data.meal = meal;
  }
  if (Object.keys(data).length === 0) {
    return Response.json({ error: "Nothing to update" }, { status: 400 });
  }

  try {
    // Scoped by owner: another user's entry id is simply "not found".
    const row = await prisma.logEntry.update({
      where: { id, userId },
      data,
      include: ENTRY_INCLUDE,
    });
    return Response.json({ entry: toLogEntryDTO(row) });
  } catch (error) {
    if (isNotFound(error)) {
      return Response.json({ error: "Entry not found" }, { status: 404 });
    }
    throw error;
  }
}

export async function DELETE(
  _request: NextRequest,
  ctx: RouteContext<"/api/log/[id]">,
) {
  const auth = await requireUser();
  if (auth instanceof Response) return auth;
  const userId = auth;
  const { id } = await ctx.params;
  try {
    await prisma.logEntry.delete({ where: { id, userId } });
    return new Response(null, { status: 204 });
  } catch (error) {
    if (isNotFound(error)) {
      return Response.json({ error: "Entry not found" }, { status: 404 });
    }
    throw error;
  }
}
