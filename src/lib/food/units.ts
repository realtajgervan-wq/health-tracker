// Unit conversion for the normalization layer (SPEC.md §4, §10).
// Canonical units are encoded in the NutrientProfile field suffixes: _g, _mg,
// _mcg, _kcal. IU handling for vitamins A/D/E is the most common source of
// wrong micro values — keep all of it here, covered by unit tests.

export type MassUnit = "g" | "mg" | "mcg";

const GRAMS_PER: Record<MassUnit, number> = {
  g: 1,
  mg: 1e-3,
  mcg: 1e-6,
};

/** Normalize unit spellings from USDA ("UG", "MG") and OFF ("µg", "mg"). */
export function parseMassUnit(raw: string): MassUnit | null {
  switch (raw.trim().toLowerCase()) {
    case "g":
      return "g";
    case "mg":
      return "mg";
    case "ug":
    case "µg":
    case "mcg":
      return "mcg";
    default:
      return null;
  }
}

export function convertMass(value: number, from: MassUnit, to: MassUnit): number {
  return (value * GRAMS_PER[from]) / GRAMS_PER[to];
}

export const KCAL_PER_KJ = 1 / 4.184;

/** Vitamin D: 40 IU = 1 mcg cholecalciferol/ergocalciferol. */
export function vitaminDIuToMcg(iu: number): number {
  return iu / 40;
}

/**
 * Vitamin E: 1 IU = 0.67 mg d-alpha-tocopherol (natural form). Synthetic
 * (dl-alpha) is 0.45 mg/IU, but food-context IU values are treated as natural
 * per FDA labeling guidance.
 */
export function vitaminEIuToMg(iu: number): number {
  return iu * 0.67;
}

// Vitamin A IU is deliberately NOT converted. mcg RAE per IU depends on the
// retinol vs carotenoid split (0.3 mcg/IU retinol vs 0.05 mcg/IU
// beta-carotene), which IU-only records don't carry. Normalizers must prefer
// RAE/mass-based nutrient entries and map IU-only vitamin A to null (unknown)
// rather than guess a conversion factor.
