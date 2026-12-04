import { type NextRequest } from "next/server";
import { getUser, requireUser, unauthorized } from "@/lib/auth";
import { latestWeightKg } from "@/lib/biometrics/server";
import { parseProfileInput } from "@/lib/goals/parse";
import { getProfile, saveProfile } from "@/lib/goals/server";

export async function GET() {
  const user = await getUser();
  if (!user) return unauthorized();
  const [profile, weightKg] = await Promise.all([getProfile(user.id), latestWeightKg(user.id)]);
  return Response.json({ profile, latestWeightKg: weightKg, email: user.email });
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

  const parsed = parseProfileInput(body);
  if ("error" in parsed) {
    return Response.json({ error: parsed.error }, { status: 400 });
  }

  return Response.json({ profile: await saveProfile(auth, parsed.profile) });
}
