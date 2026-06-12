import { getOrCreateGoal } from "@/lib/goals/server";

export async function GET() {
  return Response.json({ goal: await getOrCreateGoal() });
}
