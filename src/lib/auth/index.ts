// The one place the app learns who is signed in. Every API route calls
// requireUser() first and scopes every query and write to the id it returns;
// nothing else in the app invents a user id.
//
// getClaims() verifies the session JWT (signature and expiry) rather than
// trusting the cookie, so a forged or stale cookie yields no user.
import "server-only";
import { createSupabaseServer } from "@/lib/supabase/server";

export interface SessionUser {
  id: string;
  email: string | null;
}

/** The signed-in user, or null. */
export async function getUser(): Promise<SessionUser | null> {
  try {
    const supabase = await createSupabaseServer();
    const { data, error } = await supabase.auth.getClaims();
    const sub = data?.claims?.sub;
    if (error || typeof sub !== "string" || !sub) return null;
    const email = data.claims.email;
    return { id: sub, email: typeof email === "string" ? email : null };
  } catch {
    // Misconfigured env or an auth outage: treat as signed out, never as
    // some default user.
    return null;
  }
}

export function unauthorized(): Response {
  return Response.json({ error: "Not signed in" }, { status: 401 });
}

/**
 * For route handlers: the signed-in user's id, or a 401 response to return
 * as-is.
 *
 *   const auth = await requireUser();
 *   if (auth instanceof Response) return auth;
 */
export async function requireUser(): Promise<string | Response> {
  const user = await getUser();
  return user ? user.id : unauthorized();
}
