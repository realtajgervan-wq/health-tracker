import { type NextRequest } from "next/server";
import { requireUser } from "@/lib/auth";
import { DAY_RE } from "@/lib/date";
import { listBiometrics, upsertBiometricEntry } from "@/lib/biometrics/server";
import { isValueType, parseBiometricInput } from "@/lib/biometrics/types";

// GET /api/biometrics?type=weight&from=YYYY-MM-DD&to=YYYY-MM-DD
// Returns one value point per day for `type` across the range (trend charts).
export async function GET(request: NextRequest) {
  const auth = await requireUser();
  if (auth instanceof Response) return auth;

  const { searchParams } = request.nextUrl;
  const type = searchParams.get("type");
  const from = searchParams.get("from");
  const to = searchParams.get("to");

  if (!isValueType(type)) {
    return Response.json({ error: "Missing or invalid ?type" }, { status: 400 });
  }
  if (!from || !DAY_RE.test(from) || !to || !DAY_RE.test(to)) {
    return Response.json(
      { error: "from and to must be YYYY-MM-DD" },
      { status: 400 },
    );
  }

  return Response.json({ entries: await listBiometrics(auth, { type, from, to }) });
}

export async function POST(request: NextRequest) {
  const auth = await requireUser();
  if (auth instanceof Response) return auth;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = parseBiometricInput(body);
  if ("error" in parsed) {
    return Response.json({ error: parsed.error }, { status: 400 });
  }

  return Response.json(
    { entry: await upsertBiometricEntry(auth, parsed.input) },
    { status: 201 },
  );
}
