// One-time (idempotent) Supabase Storage setup for progress photos (Phase 5).
// Creates the PRIVATE `progress-photos` bucket using the server-side secret key.
// Run: npx tsx scripts/setup-storage.ts
//
// The app also self-heals via ensurePhotoBucket() on first upload, so this is a
// convenience — but running it once confirms your env values work end-to-end.
//
// Self-contained on purpose: it does NOT import src/lib/supabase.ts, which is
// marked `server-only` (that guard throws outside Next's bundler, i.e. under tsx).

import { config } from "dotenv";
import { createClient } from "@supabase/supabase-js";

config({ path: ".env.local" });

const PHOTO_BUCKET = "progress-photos";

async function main() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) {
    throw new Error(
      "Set SUPABASE_URL and SUPABASE_SECRET_KEY in .env.local (see .env.example).",
    );
  }

  const supabase = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const existing = await supabase.storage.getBucket(PHOTO_BUCKET);
  if (existing.data) {
    if (existing.data.public) {
      console.error(
        `Bucket "${PHOTO_BUCKET}" exists but is PUBLIC ⚠️. Progress photos must ` +
          "be private — delete it in the dashboard and re-run.",
      );
      process.exit(1);
    }
    console.log(`Bucket "${PHOTO_BUCKET}" already exists (private ✓).`);
    return;
  }

  const { error } = await supabase.storage.createBucket(PHOTO_BUCKET, {
    public: false,
  });
  if (error) throw error;
  console.log(`Created PRIVATE bucket "${PHOTO_BUCKET}" ✓`);
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error("\nStorage setup failed:", err?.message ?? err);
    console.error(
      "\nManual fallback — in the Supabase dashboard:\n" +
        "  1. Storage -> Buckets -> New bucket\n" +
        `  2. Name it exactly "${PHOTO_BUCKET}"\n` +
        "  3. Leave 'Public bucket' OFF (it must be private)\n" +
        "  4. Create.",
    );
    process.exit(1);
  });
