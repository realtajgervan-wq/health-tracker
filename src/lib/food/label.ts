// Nutrition label from a photo (pure parts). The server sends the photo to a
// vision model constrained to LABEL_JSON_SCHEMA; parseLabelReading() then
// checks what came back (it's model output, so it's validated like any other
// untrusted input), and labelPrefill() turns it into the custom-food form's
// fields. Nothing is ever saved from here: the person reviews and edits the
// numbers in the form and saves them themselves.

import { NUTRIENT_KEYS, type NutrientKey, type NutrientProfile } from "./types";

export const LABEL_MAX_BYTES = 4 * 1024 * 1024;
export const LABEL_SCANS_PER_DAY = 30;
export const LABEL_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
export type LabelImageType = (typeof LABEL_IMAGE_TYPES)[number];

/** What the label reader returns (after validation). */
export interface LabelReading {
  isLabel: boolean;
  productName: string | null;
  brand: string | null;
  /** As printed, e.g. "3/4 cup (55 g)". */
  servingDescription: string | null;
  /** The column the numbers were read from: per serving if there is one, else per 100 g / 100 mL. */
  amount: number | null;
  unit: "g" | "ml" | null;
  /** Amounts in that column; null = not on the label (or unreadable). */
  nutrients: NutrientProfile;
  /** Why it couldn't be read, when isLabel is false or the photo was poor. */
  problem: string | null;
}

const nullable = (schema: Record<string, unknown>) => ({ anyOf: [schema, { type: "null" }] });

/** Strict JSON schema for the model's answer (every key required, no extras). */
export const LABEL_JSON_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: [
    "is_nutrition_label",
    "product_name",
    "brand",
    "serving_description",
    "column_amount",
    "column_unit",
    "nutrients",
    "problem",
  ],
  properties: {
    is_nutrition_label: { type: "boolean" },
    product_name: nullable({ type: "string" }),
    brand: nullable({ type: "string" }),
    serving_description: nullable({ type: "string" }),
    column_amount: nullable({ type: "number" }),
    column_unit: nullable({ type: "string", enum: ["g", "ml"] }),
    nutrients: {
      type: "object",
      additionalProperties: false,
      required: [...NUTRIENT_KEYS],
      properties: Object.fromEntries(NUTRIENT_KEYS.map((k) => [k, nullable({ type: "number" })])),
    },
    problem: nullable({ type: "string" }),
  },
} as const;

/** Upper bounds per column; anything above is a misread, not a food. */
function maxFor(key: NutrientKey): number {
  if (key === "energy_kcal") return 5000;
  if (key.endsWith("_g")) return 1000;
  if (key.endsWith("_mg")) return 50_000;
  return 50_000; // mcg
}

function str(v: unknown, max = 120): string | null {
  if (typeof v !== "string") return null;
  const t = v.replace(/\s+/g, " ").trim();
  return t ? t.slice(0, max) : null;
}

/** Validate the model's JSON. Throws only if it isn't the expected shape at all. */
export function parseLabelReading(raw: unknown): LabelReading {
  if (!raw || typeof raw !== "object") throw new Error("Label reading is not an object");
  const r = raw as Record<string, unknown>;
  if (typeof r.is_nutrition_label !== "boolean") throw new Error("Label reading is missing is_nutrition_label");
  const rawNutrients = (r.nutrients && typeof r.nutrients === "object" ? r.nutrients : {}) as Record<string, unknown>;

  const nutrients = {} as Record<NutrientKey, number | null>;
  for (const key of NUTRIENT_KEYS) {
    const v = rawNutrients[key];
    nutrients[key] =
      typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= maxFor(key) ? Math.round(v * 1000) / 1000 : null;
  }

  const amount =
    typeof r.column_amount === "number" && Number.isFinite(r.column_amount) && r.column_amount > 0 && r.column_amount <= 2000
      ? r.column_amount
      : null;
  const unit = r.column_unit === "g" || r.column_unit === "ml" ? r.column_unit : null;

  return {
    isLabel: r.is_nutrition_label,
    productName: str(r.product_name),
    brand: str(r.brand),
    servingDescription: str(r.serving_description),
    amount,
    unit: amount === null ? null : unit,
    nutrients: nutrients as NutrientProfile,
    problem: str(r.problem, 240),
  };
}

/** Did we get enough to be useful (any of the four core macros)? */
export function hasUsefulNumbers(reading: LabelReading): boolean {
  const n = reading.nutrients;
  return reading.isLabel && [n.energy_kcal, n.protein_g, n.carbs_g, n.fat_g].some((v) => v !== null);
}

export interface LabelPrefill {
  name: string;
  brand: string;
  /** "" when the column isn't in grams (the person enters it). */
  servingGrams: string;
  /** Per-serving values as strings for the form's inputs. */
  values: Partial<Record<NutrientKey, string>>;
  /** Things to check, in plain words, shown above the form. */
  notes: string[];
}

const fmtNum = (n: number) => String(Math.round(n * 100) / 100);

/** Turn a reading into the custom-food form's fields, plus what to double-check. */
export function labelPrefill(reading: LabelReading, fallback: { name?: string; brand?: string | null } = {}): LabelPrefill {
  const values: Partial<Record<NutrientKey, string>> = {};
  for (const key of NUTRIENT_KEYS) {
    const v: unknown = reading.nutrients[key];
    if (typeof v === "number" && Number.isFinite(v)) values[key] = fmtNum(v);
  }
  const notes: string[] = [];
  let servingGrams = "";
  if (reading.amount !== null && reading.unit === "g") {
    servingGrams = fmtNum(reading.amount);
  } else if (reading.amount !== null && reading.unit === "ml") {
    notes.push(
      `The label measures ${fmtNum(reading.amount)} mL. Enter the serving in grams (for most drinks it's about the same number).`,
    );
  } else {
    notes.push("Add the serving size in grams.");
  }
  const n = reading.nutrients;
  const missing = (["energy_kcal", "protein_g", "carbs_g", "fat_g"] as const).filter((k) => n[k] === null);
  if (missing.length) {
    const words = { energy_kcal: "calories", protein_g: "protein", carbs_g: "carbs", fat_g: "fat" };
    notes.push(`Couldn't read ${missing.map((k) => words[k]).join(", ")}. Fill ${missing.length === 1 ? "it" : "them"} in from the label.`);
  } else {
    const fromMacros = n.protein_g! * 4 + n.carbs_g! * 4 + n.fat_g! * 9;
    const kcal = n.energy_kcal!;
    if (kcal > 20 && Math.abs(fromMacros - kcal) / kcal > 0.25) {
      notes.push("The calories don't quite add up with protein, carbs and fat. Worth a second look.");
    }
  }
  return {
    name: reading.productName ?? fallback.name ?? "",
    brand: reading.brand ?? fallback.brand ?? "",
    servingGrams,
    values,
    notes,
  };
}

/** Sniff the real image type from its first bytes (never trust the filename or header). */
export function sniffImageType(bytes: Uint8Array): LabelImageType | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47 &&
    bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a
  ) {
    return "image/png";
  }
  if (
    bytes.length >= 12 &&
    String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" &&
    String.fromCharCode(...bytes.slice(8, 12)) === "WEBP"
  ) {
    return "image/webp";
  }
  return null;
}
