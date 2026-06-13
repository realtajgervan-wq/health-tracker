import { type NextRequest } from "next/server";
import {
  createBiometricEntry,
  parseBiometricInput,
} from "@/lib/biometrics/server";

export async function POST(request: NextRequest) {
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
    { entry: await createBiometricEntry(parsed.input) },
    { status: 201 },
  );
}
