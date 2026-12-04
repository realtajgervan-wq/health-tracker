"use server";

// Email + password auth via Supabase (@supabase/ssr). Each action runs on the
// server with the request's cookies, so the session lands in httpOnly-capable
// cookies set by Supabase rather than in browser storage we manage.
//
// Messages stay deliberately vague on failure ("doesn't match", "check your
// email") so the forms never reveal whether an address has an account.

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { safeNext } from "@/lib/auth/redirect";
import { createSupabaseServer } from "@/lib/supabase/server";

export interface AuthState {
  error?: string;
  /** Sign-up succeeded and a confirmation email was sent to this address. */
  sentTo?: string;
  email?: string;
}

const MIN_PASSWORD = 8;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function field(form: FormData, name: string): string {
  const v = form.get(name);
  return typeof v === "string" ? v : "";
}

/** Where email links should land. Prefer the configured site URL. */
async function siteOrigin(): Promise<string> {
  const configured = process.env.NEXT_PUBLIC_SITE_URL;
  if (configured) return configured.replace(/\/+$/, "");
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3100";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

export async function signIn(_prev: AuthState, form: FormData): Promise<AuthState> {
  const email = field(form, "email").trim().toLowerCase();
  const password = field(form, "password");
  if (!EMAIL_RE.test(email) || !password) {
    return { error: "Enter your email and password.", email };
  }

  const supabase = await createSupabaseServer();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    if (error.code === "email_not_confirmed") {
      return { error: "Confirm your email first. The link is in your inbox.", email };
    }
    return { error: "That email and password don't match.", email };
  }

  redirect(safeNext(field(form, "next")));
}

export async function signUp(_prev: AuthState, form: FormData): Promise<AuthState> {
  const email = field(form, "email").trim().toLowerCase();
  const password = field(form, "password");
  if (!EMAIL_RE.test(email)) return { error: "Enter a valid email.", email };
  if (password.length < MIN_PASSWORD) {
    return { error: `Use at least ${MIN_PASSWORD} characters for your password.`, email };
  }

  const origin = await siteOrigin();
  const supabase = await createSupabaseServer();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: { emailRedirectTo: `${origin}/auth/confirm?next=/welcome` },
  });

  if (error) {
    if (error.code === "weak_password") {
      return { error: "Pick a stronger password. Try a longer phrase.", email };
    }
    if (error.code === "over_email_send_rate_limit" || error.status === 429) {
      return { error: "Too many attempts. Wait a minute and try again.", email };
    }
    return { error: "Couldn't create the account. Try again.", email };
  }

  // Email confirmation off (or auto-confirmed): signed in already.
  if (data.session) redirect("/welcome");

  // Confirmation on: same answer whether or not the address already existed.
  return { sentTo: email };
}

export async function signOut(): Promise<void> {
  const supabase = await createSupabaseServer();
  await supabase.auth.signOut();
  redirect("/sign-in");
}
