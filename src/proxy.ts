// Proxy (Next 16's name for Middleware). Two jobs:
//
// 1. Keep the Supabase session fresh: @supabase/ssr refreshes an expiring
//    access token here and writes the new cookies onto the response, which
//    Server Components can't do themselves.
// 2. An optimistic gate. Signed-out page requests go to /sign-in, and
//    signed-out API requests get a 401. This is a convenience, not the
//    security boundary: every API route still checks the session itself
//    (lib/auth requireUser) and scopes every query to that user.
import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { supabasePublicEnv } from "@/lib/supabase/env";

/** Reachable without a session. */
const PUBLIC_PATHS = ["/sign-in", "/sign-up", "/auth"];
/** Pages a signed-in user has no reason to see. */
const AUTH_PAGES = ["/sign-in", "/sign-up"];

function matches(pathname: string, prefixes: string[]): boolean {
  return prefixes.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });
  const { url, key } = supabasePublicEnv();

  const supabase = createServerClient(url, key, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        for (const { name, value } of cookiesToSet) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of cookiesToSet) {
          response.cookies.set(name, value, options);
        }
        // Cache-busting headers from @supabase/ssr so a CDN never caches a
        // response that carries someone's refreshed session cookie.
        for (const [k, v] of Object.entries(headers ?? {})) response.headers.set(k, v);
      },
    },
  });

  // Nothing may run between creating the client and this call (it is what
  // refreshes the session).
  const { data } = await supabase.auth.getClaims();
  const signedIn = typeof data?.claims?.sub === "string";

  const { pathname, search } = request.nextUrl;

  if (!signedIn && !matches(pathname, PUBLIC_PATHS)) {
    if (pathname.startsWith("/api/")) {
      return Response.json({ error: "Not signed in" }, { status: 401 });
    }
    const to = request.nextUrl.clone();
    to.pathname = "/sign-in";
    to.search = "";
    if (pathname !== "/") to.searchParams.set("next", pathname + search);
    return withCookies(NextResponse.redirect(to), response);
  }

  if (signedIn && matches(pathname, AUTH_PAGES)) {
    const to = request.nextUrl.clone();
    to.pathname = "/";
    to.search = "";
    return withCookies(NextResponse.redirect(to), response);
  }

  return response;
}

/** Carry any refreshed session cookies over onto a redirect. */
function withCookies(target: NextResponse, source: NextResponse): NextResponse {
  for (const cookie of source.cookies.getAll()) target.cookies.set(cookie);
  return target;
}

export const config = {
  matcher: [
    // Everything except build assets, image optimisation, the PWA manifest,
    // icons and image files.
    "/((?!_next/static|_next/image|favicon.ico|manifest.webmanifest|icons/|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
