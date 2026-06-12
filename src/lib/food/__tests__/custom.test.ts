import { describe, expect, it } from "vitest";
import { parseCustomFoodInput, per100gFromServing } from "../custom";
import { scaleProfile } from "../scale";
import { emptyProfile, NUTRIENT_KEYS, type NutrientProfile } from "../types";

function profile(values: Partial<NutrientProfile>): NutrientProfile {
  return { ...emptyProfile(), ...values };
}

describe("per100gFromServing", () => {
  it("converts per-serving label values to per-100g", () => {
    // 28 g serving (1 oz almonds-ish label)
    const per100g = per100gFromServing(
      profile({ energy_kcal: 164, protein_g: 6, fat_g: 14, carbs_g: 6.1 }),
      28,
    );
    expect(per100g.energy_kcal).toBeCloseTo(585.7143, 4);
    expect(per100g.protein_g).toBeCloseTo(21.4286, 4);
  });

  it("round-trips: per-serving -> per-100g -> log that serving (SPEC §11)", () => {
    const label = profile({
      energy_kcal: 164,
      protein_g: 6,
      carbs_g: 6.1,
      fat_g: 14,
      fiber_g: 3.5,
      sodium_mg: 0,
      magnesium_mg: 76.5,
      vitamin_e_mg: 7.27,
    });
    const servingGrams = 28; // awkward divisor on purpose

    const stored = per100gFromServing(label, servingGrams);
    const loggedServing = scaleProfile(stored, servingGrams);

    // Stored values are rounded to 4 decimals, so the trip back carries tiny
    // floating-point residue — assert with tolerance, never exact equality.
    for (const key of NUTRIENT_KEYS) {
      const original = label[key];
      if (original === null) {
        expect(loggedServing[key]).toBeNull();
      } else {
        expect(loggedServing[key]).toBeCloseTo(original, 3);
      }
    }
  });

  it("rounds stored per-100g values to 4 decimals", () => {
    const stored = per100gFromServing(profile({ protein_g: 6 }), 28);
    // 6 * 100/28 = 21.428571... -> 21.4286
    expect(stored.protein_g).toBe(21.4286);
  });

  it("keeps unfilled fields null and measured zeros 0", () => {
    const stored = per100gFromServing(
      profile({ energy_kcal: 100, sodium_mg: 0 }),
      50,
    );
    expect(stored.sodium_mg).toBe(0);
    expect(stored.selenium_mcg).toBeNull();
    expect(stored.omega3_g).toBeNull();
  });

  it("is identity (modulo rounding) for a 100 g serving", () => {
    const stored = per100gFromServing(profile({ energy_kcal: 250 }), 100);
    expect(stored.energy_kcal).toBe(250);
  });
});

describe("parseCustomFoodInput", () => {
  const valid = {
    name: "Protein bar",
    brand: "Acme",
    servingGrams: 60,
    perServing: { energy_kcal: 220, protein_g: 20, carbs_g: 22, fat_g: 7 },
  };

  it("accepts a minimal valid body and nulls unfilled nutrients", () => {
    const parsed = parseCustomFoodInput(valid);
    if ("error" in parsed) throw new Error(parsed.error);
    expect(parsed.input.name).toBe("Protein bar");
    expect(parsed.input.perServing.energy_kcal).toBe(220);
    expect(parsed.input.perServing.iron_mg).toBeNull();
  });

  it("treats blank brand as null", () => {
    const parsed = parseCustomFoodInput({ ...valid, brand: "  " });
    if ("error" in parsed) throw new Error(parsed.error);
    expect(parsed.input.brand).toBeNull();
  });

  it("rejects a missing name", () => {
    expect(parseCustomFoodInput({ ...valid, name: " " })).toHaveProperty("error");
  });

  it("rejects non-positive serving grams", () => {
    expect(parseCustomFoodInput({ ...valid, servingGrams: 0 })).toHaveProperty("error");
    expect(parseCustomFoodInput({ ...valid, servingGrams: -5 })).toHaveProperty("error");
  });

  it("rejects negative nutrient values", () => {
    const parsed = parseCustomFoodInput({
      ...valid,
      perServing: { ...valid.perServing, iron_mg: -1 },
    });
    expect(parsed).toHaveProperty("error");
  });

  it("rejects a body missing a core macro", () => {
    const parsed = parseCustomFoodInput({
      ...valid,
      perServing: { energy_kcal: 220, protein_g: 20, carbs_g: 22 },
    });
    expect(parsed).toEqual({ error: "fat_g is required" });
  });

  it("accepts explicit zeros for core macros (zero-fat food)", () => {
    const parsed = parseCustomFoodInput({
      ...valid,
      perServing: { energy_kcal: 80, protein_g: 0, carbs_g: 20, fat_g: 0 },
    });
    expect(parsed).not.toHaveProperty("error");
  });
});
