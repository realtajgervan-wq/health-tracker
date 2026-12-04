// Open Food Facts client (SPEC.md §3). No API key required; payload trimmed
// with `fields=` per OFF guidance.

import { normalizeOffProduct, type OffProduct } from "./normalize-off";
import type { NormalizedFood } from "./types";

const FIELDS = [
  "code",
  "product_name",
  "brands",
  "nutriments",
  "serving_size",
  "serving_quantity",
  "serving_quantity_unit",
  "categories_tags",
].join(",");

interface OffResponse {
  status: number; // 1 = found, 0 = not found
  product?: OffProduct;
}

/** Look up a barcode on Open Food Facts; null when the product is unknown. */
export async function lookupOffBarcode(
  barcode: string,
): Promise<NormalizedFood | null> {
  const url = `https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(
    barcode,
  )}.json?fields=${FIELDS}`;

  const res = await fetch(url, {
    headers: {
      accept: "application/json",
      // OFF asks API users to identify their app.
      "user-agent": "health-tracker/0.1 (personal nutrition app)",
    },
  });
  if (res.status === 404) return null;
  if (!res.ok) {
    throw new Error(`Open Food Facts lookup failed: ${res.status} ${res.statusText}`);
  }

  const data = (await res.json()) as OffResponse;
  if (data.status !== 1 || !data.product) return null;
  return normalizeOffProduct({ ...data.product, code: barcode });
}
