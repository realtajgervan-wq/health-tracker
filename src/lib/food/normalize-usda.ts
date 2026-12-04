// USDA FoodData Central → canonical NormalizedFood (SPEC.md §4).
// Works on both API shapes: Food Details (`foodNutrients[].nutrient.number`)
// and Food Search results (`foodNutrients[].nutrientNumber`), across
// Foundation / SR Legacy / Branded / Survey data types.

import {
  emptyProfile,
  type NormalizedFood,
  type NutrientKey,
  type NutrientProfile,
  type ServingOption,
} from "./types";
import {
  convertMass,
  KCAL_PER_KJ,
  parseMassUnit,
  vitaminDIuToMcg,
  vitaminEIuToMg,
  type MassUnit,
} from "./units";

// ---- input shapes (only the fields we read) --------------------------------

interface UsdaDetailNutrient {
  nutrient?: { number?: string; unitName?: string };
  amount?: number;
}

interface UsdaSearchNutrient {
  nutrientNumber?: string;
  unitName?: string;
  value?: number;
}

export interface UsdaFood {
  fdcId: number;
  description: string;
  dataType?: string;
  brandOwner?: string;
  brandName?: string;
  foodNutrients?: Array<UsdaDetailNutrient & UsdaSearchNutrient>;
  // Details endpoint (Foundation / SR Legacy / Survey):
  foodPortions?: Array<{
    amount?: number;
    gramWeight?: number;
    modifier?: string;
    portionDescription?: string;
    measureUnit?: { name?: string };
  }>;
  // Category: a string on search results, an object on the details endpoint;
  // branded details use brandedFoodCategory.
  foodCategory?: string | { description?: string };
  brandedFoodCategory?: string;
  // Branded foods:
  servingSize?: number;
  servingSizeUnit?: string;
  householdServingFullText?: string;
}

// ---- nutrient number map ---------------------------------------------------

interface NutrientEntry {
  amount: number;
  unit: string;
}

/**
 * Ordered candidate USDA nutrient numbers per canonical key; the first one
 * present in the record wins. Vitamin A IU (318) is intentionally absent —
 * IU→RAE depends on the retinol/carotenoid split, so IU-only vitamin A stays
 * null rather than being guessed (see units.ts).
 */
const CANDIDATES: Partial<Record<NutrientKey, string[]>> = {
  energy_kcal: ["208", "958", "957"], // kcal, then Atwater specific/general
  protein_g: ["203"],
  carbs_g: ["205", "205.2"], // by difference, then by summation
  fat_g: ["204", "298"], // total lipid, then total fat (NLEA)
  fiber_g: ["291", "293"], // total dietary, then AOAC 2011.25
  sugar_g: ["269", "269.3"], // total incl. NLEA, then total
  sat_fat_g: ["606"],
  vitamin_a_mcg: ["320"], // RAE only; never 318 (IU)
  vitamin_c_mg: ["401"],
  vitamin_d_mcg: ["328", "324"], // D2+D3 mcg, then IU (/40)
  vitamin_e_mg: ["323", "955"], // alpha-tocopherol, then label-entry (often IU)
  vitamin_k_mcg: ["430"],
  thiamin_mg: ["404"],
  riboflavin_mg: ["405"],
  niacin_mg: ["406"],
  b6_mg: ["415"],
  folate_mcg: ["417", "435"], // total, then DFE
  b12_mcg: ["418"],
  calcium_mg: ["301"],
  iron_mg: ["303"],
  magnesium_mg: ["304"],
  phosphorus_mg: ["305"],
  potassium_mg: ["306"],
  sodium_mg: ["307"],
  zinc_mg: ["309"],
  copper_mg: ["312"],
  selenium_mcg: ["317"],
  manganese_mg: ["315"],
};

// omega3_g = sum of the individual n-3 fatty acids present (null if none):
// ALA 18:3 n-3, EPA 20:5 n-3, DPA 22:5 n-3, DHA 22:6 n-3.
const OMEGA3_NUMBERS = ["851", "629", "631", "621"];

const TARGET_UNIT: Partial<Record<NutrientKey, MassUnit>> = {
  protein_g: "g",
  carbs_g: "g",
  fat_g: "g",
  fiber_g: "g",
  sugar_g: "g",
  sat_fat_g: "g",
  vitamin_a_mcg: "mcg",
  vitamin_c_mg: "mg",
  vitamin_d_mcg: "mcg",
  vitamin_e_mg: "mg",
  vitamin_k_mcg: "mcg",
  thiamin_mg: "mg",
  riboflavin_mg: "mg",
  niacin_mg: "mg",
  b6_mg: "mg",
  folate_mcg: "mcg",
  b12_mcg: "mcg",
  calcium_mg: "mg",
  iron_mg: "mg",
  magnesium_mg: "mg",
  phosphorus_mg: "mg",
  potassium_mg: "mg",
  sodium_mg: "mg",
  zinc_mg: "mg",
  copper_mg: "mg",
  selenium_mcg: "mcg",
  manganese_mg: "mg",
};

function indexNutrients(food: UsdaFood): Map<string, NutrientEntry> {
  const byNumber = new Map<string, NutrientEntry>();
  for (const n of food.foodNutrients ?? []) {
    const number = n.nutrient?.number ?? n.nutrientNumber;
    const unit = n.nutrient?.unitName ?? n.unitName;
    const amount = n.amount ?? n.value;
    if (!number || !unit || typeof amount !== "number") continue;
    if (!byNumber.has(number)) byNumber.set(number, { amount, unit });
  }
  return byNumber;
}

function convertEntry(key: NutrientKey, entry: NutrientEntry): number | null {
  const unit = entry.unit.trim().toLowerCase();

  if (key === "energy_kcal") {
    if (unit === "kcal") return entry.amount;
    if (unit === "kj") return entry.amount * KCAL_PER_KJ;
    return null;
  }

  if (unit === "iu") {
    if (key === "vitamin_d_mcg") return vitaminDIuToMcg(entry.amount);
    if (key === "vitamin_e_mg") return vitaminEIuToMg(entry.amount);
    return null; // vitamin A IU and anything else in IU: unknown, not guessed
  }

  const target = TARGET_UNIT[key];
  const from = parseMassUnit(unit);
  if (!target || !from) return null;
  return convertMass(entry.amount, from, target);
}

export function normalizeUsdaNutrients(food: UsdaFood): NutrientProfile {
  const byNumber = indexNutrients(food);
  const profile = emptyProfile();

  for (const [key, numbers] of Object.entries(CANDIDATES) as Array<
    [NutrientKey, string[]]
  >) {
    for (const number of numbers) {
      const entry = byNumber.get(number);
      if (!entry) continue;
      const converted = convertEntry(key, entry);
      if (converted !== null) {
        profile[key] = converted;
        break;
      }
    }
  }

  let omega3: number | null = null;
  for (const number of OMEGA3_NUMBERS) {
    const entry = byNumber.get(number);
    if (!entry) continue;
    const from = parseMassUnit(entry.unit);
    if (!from) continue;
    omega3 = (omega3 ?? 0) + convertMass(entry.amount, from, "g");
  }
  profile.omega3_g = omega3;

  return profile;
}

// ---- servings ---------------------------------------------------------------

const FALLBACK_SERVING: ServingOption = { label: "100 g", grams: 100 };

function portionLabel(p: NonNullable<UsdaFood["foodPortions"]>[number]): string {
  if (p.portionDescription && p.portionDescription !== "Quantity not specified") {
    return p.portionDescription;
  }
  const parts = [
    p.amount !== undefined && p.amount !== 1 ? String(p.amount) : p.amount === 1 ? "1" : "",
    p.measureUnit?.name && p.measureUnit.name !== "undetermined" ? p.measureUnit.name : "",
    p.modifier ?? "",
  ].filter(Boolean);
  return parts.join(" ").trim();
}

export function deriveUsdaServings(food: UsdaFood): ServingOption[] {
  const options: ServingOption[] = [];

  for (const p of food.foodPortions ?? []) {
    if (!p.gramWeight || p.gramWeight <= 0) continue;
    const label = portionLabel(p);
    if (!label) continue;
    options.push({ label, grams: p.gramWeight });
  }

  // Branded foods carry a flat serving size instead of foodPortions.
  if (
    options.length === 0 &&
    food.servingSize &&
    food.servingSize > 0 &&
    ["g", "grm"].includes((food.servingSizeUnit ?? "").trim().toLowerCase())
  ) {
    options.push({
      label:
        food.householdServingFullText?.trim() || `${food.servingSize} g`,
      grams: food.servingSize,
    });
  }

  // Guaranteed fallback: every food has at least a 100 g serving.
  if (!options.some((o) => o.grams === 100)) options.push(FALLBACK_SERVING);
  return options;
}

export function normalizeUsdaFood(food: UsdaFood): NormalizedFood {
  const servingOptions = deriveUsdaServings(food);
  return {
    source: "usda",
    sourceId: String(food.fdcId),
    name: food.description,
    brand: food.brandName?.trim() || food.brandOwner?.trim() || null,
    servingOptions,
    defaultServingG: servingOptions[0].grams,
    per100g: normalizeUsdaNutrients(food),
    category: usdaCategory(food),
  };
}

/** "Poultry Products", "Cheese"…: whichever category field the record has. */
export function usdaCategory(food: UsdaFood): string | null {
  const c = food.foodCategory;
  const text = typeof c === "string" ? c : c?.description ?? food.brandedFoodCategory;
  return text?.trim() || null;
}
