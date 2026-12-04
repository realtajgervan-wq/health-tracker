// Server edge for progress photos (Phase 5 photo slice). The PRIVATE bucket is
// the source of truth for image bytes; a BiometricEntry{type:'photo'} row holds
// the storage path + date + note. Viewing never exposes the bucket — the list
// returns freshly minted short-lived signed URLs.
//
// Photos are deliberately kept out of the value-metric upsert path (see
// ./server.ts): they're append-style (many per day) and carry no numeric value.
import "server-only";
import { prisma } from "@/lib/db";
import { dayToDbDate, rowDay } from "@/lib/log/server";
import { PHOTO_BUCKET, supabaseAdmin } from "@/lib/supabase/admin";
import {
  isOwnPhotoPath,
  photoStoragePath,
  SIGNED_URL_TTL,
  validatePhotoUpload,
  type PhotoDTO,
} from "./photo-types";

/**
 * Ensure the PRIVATE bucket exists. Idempotent safety net so the app self-heals
 * if `scripts/setup-storage.ts` was never run; created with public:false so the
 * bucket is never world-readable. A benign "already exists" is swallowed.
 */
export async function ensurePhotoBucket(): Promise<void> {
  const supabase = supabaseAdmin();
  const { data } = await supabase.storage.getBucket(PHOTO_BUCKET);
  if (data) return;

  const { error } = await supabase.storage.createBucket(PHOTO_BUCKET, {
    public: false,
  });
  // Race / already-exists is fine; surface anything else.
  if (error && !/exist/i.test(error.message)) {
    throw new Error(`Could not create storage bucket: ${error.message}`);
  }
}

export interface PhotoUploadResult {
  ok: true;
  photo: { id: string; date: string };
}
export interface PhotoUploadError {
  ok: false;
  error: string;
  status: number;
}

/**
 * Upload one photo: validate -> create the row (so its id names the file) ->
 * upload bytes to the private bucket -> persist the path. If the upload fails we
 * roll the row back, so a row never references a missing object.
 */
export async function uploadPhoto(userId: string, params: {
  file: File;
  date: string;
  note: string | null;
}): Promise<PhotoUploadResult | PhotoUploadError> {
  const { file, date, note } = params;

  const valid = validatePhotoUpload(file.type, file.size);
  if ("error" in valid) return { ok: false, error: valid.error, status: 400 };

  await ensurePhotoBucket();

  // Create the row first so its id becomes the storage filename. photoUrl is
  // backfilled once the bytes land.
  const row = await prisma.biometricEntry.create({
    data: { userId, date: dayToDbDate(date), type: "photo", note },
  });

  const path = photoStoragePath(userId, row.id, valid.ext);
  const bytes = new Uint8Array(await file.arrayBuffer());

  const { error } = await supabaseAdmin()
    .storage.from(PHOTO_BUCKET)
    .upload(path, bytes, { contentType: file.type, upsert: false });

  if (error) {
    // Don't leave a row pointing at nothing.
    await prisma.biometricEntry.delete({ where: { id: row.id } }).catch(() => {});
    return { ok: false, error: `Upload failed: ${error.message}`, status: 502 };
  }

  await prisma.biometricEntry.update({
    where: { id: row.id },
    data: { photoUrl: path },
  });

  return { ok: true, photo: { id: row.id, date: rowDay(row.date) } };
}

/**
 * Photos within [from, to] (inclusive), newest first, each with a short-lived
 * signed view URL. A failed signing yields url:null so the UI can still show a
 * dated fallback tile rather than dropping the photo.
 */
export async function listPhotos(userId: string, params: {
  from: string;
  to: string;
}): Promise<PhotoDTO[]> {
  const rows = await prisma.biometricEntry.findMany({
    where: {
      userId,
      type: "photo",
      photoUrl: { not: null },
      date: { gte: dayToDbDate(params.from), lte: dayToDbDate(params.to) },
    },
    orderBy: [{ date: "desc" }, { createdAt: "desc" }],
  });
  if (rows.length === 0) return [];

  // Only ever sign objects inside this user's own folder, even if a row's
  // path were somehow wrong (belt and braces on top of the userId filter).
  const paths = rows
    .map((r) => r.photoUrl as string)
    .filter((path) => isOwnPhotoPath(userId, path));
  if (paths.length === 0) return rows.map((r) => ({ id: r.id, date: rowDay(r.date), url: null, note: r.note }));
  const { data } = await supabaseAdmin()
    .storage.from(PHOTO_BUCKET)
    .createSignedUrls(paths, SIGNED_URL_TTL);

  // createSignedUrls preserves input order; map path -> signedUrl defensively.
  const urlByPath = new Map<string, string>();
  for (const entry of data ?? []) {
    if (entry.signedUrl && entry.path) urlByPath.set(entry.path, entry.signedUrl);
  }

  return rows.map((r) => ({
    id: r.id,
    date: rowDay(r.date),
    url: urlByPath.get(r.photoUrl as string) ?? null,
    note: r.note,
  }));
}

export interface PhotoDeleteResult {
  ok: boolean;
  status: number;
  error?: string;
}

/**
 * Delete a photo: remove the storage object first, then the row. Removing the
 * object first means a failure leaves the row intact (retryable) rather than
 * orphaning bytes the user can no longer see or delete.
 */
export async function deletePhoto(userId: string, id: string): Promise<PhotoDeleteResult> {
  const row = await prisma.biometricEntry.findFirst({
    where: { id, userId, type: "photo" },
  });
  if (!row) return { ok: false, status: 404, error: "Photo not found" };

  if (row.photoUrl && isOwnPhotoPath(userId, row.photoUrl)) {
    const { error } = await supabaseAdmin()
      .storage.from(PHOTO_BUCKET)
      .remove([row.photoUrl]);
    if (error) {
      return { ok: false, status: 502, error: `Storage delete failed: ${error.message}` };
    }
  }

  await prisma.biometricEntry.delete({ where: { id: row.id } });
  return { ok: true, status: 204 };
}
