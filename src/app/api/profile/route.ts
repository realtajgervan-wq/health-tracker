import { type NextRequest } from "next/server";
import { latestWeightKg } from "@/lib/biometrics/server";
import { parseProfileInput } from "@/lib/goals/parse";
import { getProfile, saveProfile } from "@/lib/goals/server";

export async function GET() {
  const [profile, weightKg] = await Promise.all([getProfile(), latestWeightKg()]);
  return Response.json({ profile, latestWeightKg: weightKg });
}

export async function PUT(request: NextRequest) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = parseProfileInput(body);
  if ("error" in parsed) {
    return Response.json({ error: parsed.error }, { status: 400 });
  }

  return Response.json({ profile: await saveProfile(parsed.profile) });
}
