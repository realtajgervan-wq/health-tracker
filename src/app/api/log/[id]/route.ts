import { type NextRequest } from "next/server";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { parseEntryPatch } from "@/lib/log/input";
import { localTimeToDb } from "@/lib/log/time";
import { dayToDbDate, ENTRY_INCLUDE, toLogEntryDTO } from "@/lib/log/server";

function isNotFound(error: unknown): boolean {
  return (error as { code?: string }).code === "P2025";
}

// PATCH /api/log/[id] { gramsConsumed?, loggedAt?, meal? }
// loggedAt changes the time; on another day it's a move (date follows it).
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

  const parsed = parseEntryPatch(body);
  if ("error" in parsed) return Response.json({ error: parsed.error }, { status: 400 });
  const { gramsConsumed, meal, loggedAt, date } = parsed.value;

  try {
    // Scoped by owner: another user's entry id is simply "not found".
    const row = await prisma.logEntry.update({
      where: { id, userId },
      data: {
        ...(gramsConsumed !== undefined && { gramsConsumed }),
        ...(meal !== undefined && { meal }),
        ...(loggedAt !== undefined && { loggedAt: localTimeToDb(loggedAt) }),
        ...(date !== undefined && { date: dayToDbDate(date) }),
      },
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
