/** JSON fetch for the client hooks: throws the server's error message on
 *  non-2xx so TanStack Query surfaces it, and maps 204 to undefined. */
export async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  // Session gone (signed out in another tab, or expired): back to sign-in.
  if (res.status === 401 && typeof window !== "undefined") {
    const here = window.location.pathname + window.location.search;
    window.location.assign(`/sign-in?next=${encodeURIComponent(here)}`);
  }
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as { error?: string } | null;
    throw Object.assign(new Error(body?.error ?? `Request failed (${res.status})`), {
      status: res.status,
    });
  }
  return res.status === 204 ? (undefined as T) : ((await res.json()) as T);
}
