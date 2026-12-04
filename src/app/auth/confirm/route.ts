// Landing point for links in Supabase auth emails (sign-up confirmation).
// Handles both link styles:
//   ?token_hash=...&type=email  (recommended template, works on any device)
//   ?code=...                   (default PKCE link, needs the same browser)
// On success the session cookies are set and the user goes on to `next`.
import { type NextRequest, NextResponse } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { safeNext } from "@/lib/auth/redirect";
import { createSupabaseServer } from "@/lib/supabase/server";

const OTP_TYPES: EmailOtpType[] = ["signup", "email", "invite", "magiclink", "recovery", "email_change"];

export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const next = safeNext(searchParams.get("next"), "/");
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type") as EmailOtpType | null;
  const code = searchParams.get("code");

  const supabase = await createSupabaseServer();
  let ok = false;
  if (tokenHash && type && OTP_TYPES.includes(type)) {
    const { error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash });
    ok = !error;
  } else if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    ok = !error;
  }

  // `next` is a vetted same-site path (safeNext), so resolving it against
  // this request's origin can't leave the site.
  const to = ok ? new URL(next, request.nextUrl.origin) : new URL("/sign-in?error=link", request.nextUrl.origin);
  return NextResponse.redirect(to);
}
