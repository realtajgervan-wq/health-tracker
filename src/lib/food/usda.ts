// USDA FoodData Central client (SPEC.md §3). Server-side only: USDA_API_KEY
// must never reach the client bundle, so this module is imported exclusively
// from route handlers / server code.

import { normalizeUsdaFood, type UsdaFood } from "./normalize-usda";
import type { NormalizedFood } from "./types";

const BASE_URL = "https://api.nal.usda.gov/fdc/v1";

function apiKey(): string {
  const key = process.env.USDA_API_KEY;
  if (!key) throw new Error("USDA_API_KEY is not set");
  return key;
}

async function usdaFetch(path: string, params: Record<string, string>) {
  const url = new URL(`${BASE_URL}${path}`);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  url.searchParams.set("api_key", apiKey());

  const res = await fetch(url, { headers: { accept: "application/json" } });
  if (!res.ok) {
    throw new Error(`USDA API ${path} failed: ${res.status} ${res.statusText}`);
  }
  return res.json();
}

interface UsdaSearchResult {
  foods?: Array<UsdaFood & { fdcId: number }>;
}

/**
 * Search USDA, then fetch Food Details for the top hits — search results carry
 * only an abridged nutrient list, while details carry the full micro profile
 * the normalizer feeds on.
 *
 * Foundation/SR Legacy entries are searched first: they carry the 50–100+
 * nutrient profiles the micronutrient dashboard needs, but USDA's relevance
 * ranking would otherwise bury them under Branded items that only have label
 * macros. Branded results fill any remaining slots. Detail fetches run in
 * parallel (well within the ~1k/hr rate limit; results get cached in Food).
 */
export async function searchUsdaFoods(
  query: string,
  limit = 8,
): Promise<NormalizedFood[]> {
  const generic = (await usdaFetch("/foods/search", {
    query,
    dataType: "Foundation,SR Legacy",
    pageSize: String(limit),
  })) as UsdaSearchResult;

  const hits = [...(generic.foods ?? [])];
  if (hits.length < limit) {
    const branded = (await usdaFetch("/foods/search", {
      query,
      dataType: "Branded",
      pageSize: String(limit - hits.length),
    })) as UsdaSearchResult;
    hits.push(...(branded.foods ?? []));
  }

  // USDA search occasionally returns FDC IDs whose details endpoint 404s
  // (stale index entries); skip those instead of failing the whole search.
  const details = await Promise.allSettled(
    hits.map((f) => usdaFetch(`/food/${f.fdcId}`, {}) as Promise<UsdaFood>),
  );
  return details
    .filter((d): d is PromiseFulfilledResult<UsdaFood> => {
      if (d.status === "rejected") console.warn("Skipping food:", d.reason);
      return d.status === "fulfilled";
    })
    .map((d) => normalizeUsdaFood(d.value));
}

export async function getUsdaFood(fdcId: string): Promise<NormalizedFood> {
  const detail = (await usdaFetch(`/food/${fdcId}`, {})) as UsdaFood;
  return normalizeUsdaFood(detail);
}
