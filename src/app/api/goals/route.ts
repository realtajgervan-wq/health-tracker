import { type NextRequest } from "next/server";
import { parseGoalPatch } from "@/lib/goals/parse";
import { getOrCreateGoal, updateGoal } from "@/lib/goals/server";

export async function GET() {
  return Response.json({ goal: await getOrCreateGoal() });
}

export async function PUT(request: NextRequest) {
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

  return Response.json({ goal: await updateGoal(parsed.patch) });
}
