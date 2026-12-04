import { type NextRequest } from "next/server";
import { requireUser } from "@/lib/auth";
import { DAY_RE } from "@/lib/date";
import { dailyNutrition } from "@/lib/progress/server";

// GET /api/progress?from=YYYY-MM-DD&to=YYYY-MM-DD
// Read-only: one summed nutrient profile per logged day in the range. The
// Progress charts + Weekly Wrapped aggregate this client-side (no new storage).
export async function GET(request: NextRequest) {
  const auth = await requireUser();
  if (auth instanceof Response) return auth;

  const { searchParams } = request.nextUrl;
  const from = searchParams.get("from");
  const to = searchParams.get("to");

  if (!from || !DAY_RE.test(from) || !to || !DAY_RE.test(to)) {
    return Response.json(
      { error: "from and to must be YYYY-MM-DD" },
      { status: 400 },
    );
  }

  return Response.json({ days: await dailyNutrition(auth, from, to) });
}
