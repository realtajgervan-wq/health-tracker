// Server-only Supabase admin client (Phase 5 — progress photos).
//
// Built from SUPABASE_SECRET_KEY, which bypasses Row-Level Security and must
// NEVER be imported into a Client Component or shipped to the browser. It exists
// purely to read/write the PRIVATE progress-photos bucket from server routes:
// uploading bytes, generating short-lived signed view URLs, and deleting files.
//
// `import "server-only"` makes a build fail loudly if this module is ever pulled
// into client code, rather than silently leaking the key.
import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/** Name of the PRIVATE bucket holding personal progress photos. */
export const PHOTO_BUCKET = "progress-photos";

let client: SupabaseClient | null = null;

/**
 * Lazily construct the admin client. Throwing here (rather than at module load)
 * keeps unrelated routes working when the env isn't configured, and gives a
 * clear message the first time a photo route is actually hit.
 */
export function supabaseAdmin(): SupabaseClient {
  if (client) return client;

  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) {
    throw new Error(
      "Supabase storage is not configured. Set SUPABASE_URL and SUPABASE_SECRET_KEY in .env.local (see .env.example).",
    );
  }

  client = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return client;
}
