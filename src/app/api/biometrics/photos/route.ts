import { type NextRequest } from "next/server";
import { requireUser } from "@/lib/auth";
import { DAY_RE } from "@/lib/date";
import { listPhotos, uploadPhoto } from "@/lib/biometrics/photos";

// GET /api/biometrics/photos?from=YYYY-MM-DD&to=YYYY-MM-DD
// Progress-photo timeline for the range, newest first, each with a short-lived
// signed view URL (the private bucket is never exposed directly).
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

  try {
    return Response.json({ photos: await listPhotos(auth, { from, to }) });
  } catch (error) {
    return Response.json({ error: messageOf(error) }, { status: 500 });
  }
}

// POST /api/biometrics/photos  (multipart/form-data: file, date, note?)
// Uploads bytes server-side to the private bucket using the secret key, then
// records a BiometricEntry{type:'photo'}. Append-style: many photos per day.
export async function POST(request: NextRequest) {
  const auth = await requireUser();
  if (auth instanceof Response) return auth;

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return Response.json(
      { error: "Expected multipart/form-data" },
      { status: 400 },
    );
  }

  const file = form.get("file");
  const date = form.get("date");
  const noteRaw = form.get("note");

  if (!(file instanceof File)) {
    return Response.json({ error: "Missing file" }, { status: 400 });
  }
  if (typeof date !== "string" || !DAY_RE.test(date)) {
    return Response.json({ error: "date must be YYYY-MM-DD" }, { status: 400 });
  }
  const note = typeof noteRaw === "string" && noteRaw.trim() ? noteRaw.trim() : null;

  try {
    const result = await uploadPhoto(auth, { file, date, note });
    if (!result.ok) {
      return Response.json({ error: result.error }, { status: result.status });
    }
    return Response.json({ photo: result.photo }, { status: 201 });
  } catch (error) {
    return Response.json({ error: messageOf(error) }, { status: 500 });
  }
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : "Unexpected error";
}
