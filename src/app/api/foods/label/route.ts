import { type NextRequest } from "next/server";
import { requireUser } from "@/lib/auth";
import { hasUsefulNumbers, LABEL_MAX_BYTES, LABEL_SCANS_PER_DAY, sniffImageType } from "@/lib/food/label";
import { labelScansRemaining, takeLabelScan } from "@/lib/food/label-limit";
import { LabelReadError, labelReaderEnabled, readLabel } from "@/lib/food/label-reader";

// Nutrition label from a photo.
// GET  → { enabled, remaining, limit }: the app hides the photo option when
//        enabled is false (no ANTHROPIC_API_KEY yet).
// POST multipart "image" (JPEG/PNG/WebP, ≤ 4 MB) → { reading, remaining }.
// Auth required; LABEL_SCANS_PER_DAY per user. The photo is read in memory,
// sent to the model, and dropped: never stored, never logged. Nothing is
// saved here; the person reviews the numbers and saves the food themselves.

export const maxDuration = 60;

export async function GET() {
  const auth = await requireUser();
  if (auth instanceof Response) return auth;
  if (!labelReaderEnabled()) return Response.json({ enabled: false, remaining: 0, limit: LABEL_SCANS_PER_DAY });
  return Response.json({ enabled: true, remaining: await labelScansRemaining(auth), limit: LABEL_SCANS_PER_DAY });
}

export async function POST(request: NextRequest) {
  const auth = await requireUser();
  if (auth instanceof Response) return auth;
  if (!labelReaderEnabled()) {
    return Response.json({ error: "Reading labels from photos isn't set up yet" }, { status: 503 });
  }

  const declared = Number(request.headers.get("content-length") ?? 0);
  if (declared > LABEL_MAX_BYTES + 64 * 1024) {
    return Response.json({ error: "That photo is too large (4 MB max)" }, { status: 413 });
  }

  let file: FormDataEntryValue | null;
  try {
    file = (await request.formData()).get("image");
  } catch {
    return Response.json({ error: "Send the photo as multipart form data" }, { status: 400 });
  }
  if (!file || typeof file === "string") {
    return Response.json({ error: "No photo in the request" }, { status: 400 });
  }
  if (file.size > LABEL_MAX_BYTES) {
    return Response.json({ error: "That photo is too large (4 MB max)" }, { status: 413 });
  }
  const bytes = new Uint8Array(await file.arrayBuffer());
  const mediaType = sniffImageType(bytes);
  if (!mediaType) {
    return Response.json({ error: "Use a JPEG, PNG or WebP photo" }, { status: 415 });
  }

  const ticket = await takeLabelScan(auth);
  if (!ticket.ok) {
    return Response.json(
      { error: `You've read ${LABEL_SCANS_PER_DAY} labels in the last day. You can still enter the numbers by hand.`, remaining: 0 },
      { status: 429 },
    );
  }

  try {
    const reading = await readLabel({ base64: Buffer.from(bytes).toString("base64"), mediaType });
    if (!hasUsefulNumbers(reading)) {
      return Response.json(
        {
          error: reading.problem ?? "Couldn't find nutrition facts in that photo. Try again closer, flat and in good light.",
          remaining: ticket.remaining,
        },
        { status: 422 },
      );
    }
    return Response.json({ reading, remaining: ticket.remaining });
  } catch (error) {
    // Our side or the model's didn't work out: don't charge the person for it.
    await ticket.refund();
    if (error instanceof LabelReadError) {
      console.error("readLabel failed:", error.kind);
      return Response.json(
        { error: "Couldn't read that label right now. Try again, or enter the numbers by hand." },
        { status: 502 },
      );
    }
    throw error;
  }
}
