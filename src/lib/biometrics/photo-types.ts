// Pure progress-photo helpers — no prisma, no supabase, no I/O — so MIME/size
// validation and storage-path derivation unit-test without a database or network
// (mirrors lib/biometrics/types.ts for value metrics).
//
// Photos are append-style: many per day, never overwritten. They live OUTSIDE
// the value-type upsert path (see ./types VALUE_TYPES) and carry a storage path
// in BiometricEntry.photoUrl, not a numeric value.

/**
 * Accepted upload types -> file extension used in the storage path.
 * HEIC/HEIF is included because iPhones shoot it by default; the browser may not
 * render it, which the UI handles with a dated fallback tile (never a blank).
 */
export const PHOTO_MIME_EXT: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/heic": "heic",
  "image/heif": "heif",
};

/** Hard ceiling on a single upload (bytes). Phone photos sit well under this. */
export const MAX_PHOTO_BYTES = 15 * 1024 * 1024; // 15 MB

/** TTL for view signed URLs (seconds). Short-lived: regenerated on every list. */
export const SIGNED_URL_TTL = 600; // 10 minutes

export interface PhotoDTO {
  id: string;
  date: string; // YYYY-MM-DD
  /** Short-lived signed URL for viewing, or null if it couldn't be signed. */
  url: string | null;
  note: string | null;
}

export function extForMime(mime: string): string | null {
  return PHOTO_MIME_EXT[mime] ?? null;
}

/**
 * Storage object path for an uploaded photo: `<userId>/<id>.<ext>`. The row id
 * is reused as the filename so a row maps to exactly one object and deletes are
 * unambiguous.
 */
export function photoStoragePath(
  userId: string,
  id: string,
  ext: string,
): string {
  return `${userId}/${id}.${ext}`;
}

export interface PhotoUploadValidation {
  ext: string;
}

/**
 * Validate an upload's type and size. Returns the storage extension on success
 * or a human error string — the route maps the error to a 400.
 */
export function validatePhotoUpload(
  mime: string,
  size: number,
): PhotoUploadValidation | { error: string } {
  const ext = extForMime(mime);
  if (!ext) {
    return {
      error: `Unsupported image type "${mime || "unknown"}". Use JPEG, PNG, WebP or HEIC.`,
    };
  }
  if (size <= 0) return { error: "Empty file" };
  if (size > MAX_PHOTO_BYTES) {
    return { error: "Image is larger than 15 MB" };
  }
  return { ext };
}

/** True when `path` sits inside `userId`'s own storage folder. */
export function isOwnPhotoPath(userId: string, path: string): boolean {
  return userId.length > 0 && path.startsWith(`${userId}/`) && !path.includes("..");
}
