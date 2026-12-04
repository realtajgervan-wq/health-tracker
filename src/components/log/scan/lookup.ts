// Client side of GET /api/foods/barcode/[code]: a 404 is an answer here
// (not found, or found without nutrition facts), not an error.

import type { CachedFood } from "@/lib/food";

export type LookupResult =
  | { kind: "found"; food: CachedFood }
  | { kind: "missing"; code: string; incomplete: { name: string; brand: string | null } | null };

export async function lookupBarcodeClient(code: string, signal?: AbortSignal): Promise<LookupResult> {
  const res = await fetch(`/api/foods/barcode/${encodeURIComponent(code)}`, { signal });
  if (res.status === 401) {
    const here = window.location.pathname + window.location.search;
    window.location.assign(`/sign-in?next=${encodeURIComponent(here)}`);
    throw new Error("Signed out");
  }
  const body = (await res.json().catch(() => null)) as
    | { food?: CachedFood; error?: string; incomplete?: { name: string; brand: string | null } }
    | null;
  if (res.ok && body?.food) return { kind: "found", food: body.food };
  if (res.status === 404) return { kind: "missing", code, incomplete: body?.incomplete ?? null };
  throw new Error(body?.error ?? "Lookup failed");
}
