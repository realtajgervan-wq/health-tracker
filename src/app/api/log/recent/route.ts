import { type NextRequest } from "next/server";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { ENTRY_INCLUDE, toLogEntryDTO } from "@/lib/log/server";
import { dedupeRecent, parseRecentLimit, RECENT_SCAN } from "@/lib/log/recent";

// GET /api/log/recent?limit=30 — READ-ONLY. The foods most recently logged
// (deduped by food, most recent use wins, newest first) with the serving and
// meal of that last use, for the add-food overlay's Recent chips. Scans the
// newest RECENT_SCAN log entries of the existing table; no schema change.
export async function GET(request: NextRequest) {
  const auth = await requireUser();
  if (auth instanceof Response) return auth;
  const userId = auth;

  const limit = parseRecentLimit(request.nextUrl.searchParams.get("limit"));

  const rows = await prisma.logEntry.findMany({
    where: { userId },
    include: ENTRY_INCLUDE,
    // createdAt first; cuid ids are time-sortable and break ties.
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: RECENT_SCAN,
  });

  return Response.json({ recent: dedupeRecent(rows.map(toLogEntryDTO), limit) });
}
