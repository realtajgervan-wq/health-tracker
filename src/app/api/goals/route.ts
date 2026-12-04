import { type NextRequest } from "next/server";
import { requireUser } from "@/lib/auth";
import { parseGoalPatch } from "@/lib/goals/parse";
import { getOrCreateGoal, updateGoal } from "@/lib/goals/server";

export async function GET() {
  const auth = await requireUser();
  if (auth instanceof Response) return auth;
  return Response.json({ goal: await getOrCreateGoal(auth) });
}

export async function PUT(request: NextRequest) {
  const auth = await requireUser();
  if (auth instanceof Response) return auth;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = parseGoalPatch(body);
  if ("error" in parsed) {
    return Response.json({ error: parsed.error }, { status: 400 });
  }

  return Response.json({ goal: await updateGoal(auth, parsed.patch) });
}
