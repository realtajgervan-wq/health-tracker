// Public Supabase settings for Auth. Both values are safe in the browser: the
// publishable (anon) key only does what Row-Level Security allows, and every
// app table has RLS on with no policies (see the accounts migration), so the
// key can sign people in and nothing else. The SECRET key stays in admin.ts.
//
// The URL falls back to the server-only SUPABASE_URL so local setups that
// already have it keep working; Vercel needs NEXT_PUBLIC_SUPABASE_URL (see
// DEPLOY.md). NEXT_PUBLIC_ values are inlined at build time, so they must be
// read with these literal names.

export function supabasePublicEnv(): { url: string; key: string } {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? process.env.SUPABASE_URL;
  const key =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) {
    throw new Error(
      "Supabase Auth is not configured. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY (see .env.example).",
    );
  }
  return { url, key };
}
