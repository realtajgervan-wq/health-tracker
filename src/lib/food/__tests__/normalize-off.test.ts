// Normalization-layer tests for Open Food Facts, against the committed
// Nutella response (real API payload) plus synthetic products covering OFF's
// grams-based unit convention for vitamins/minerals.

import { describe, expect, it } from "vitest";
import {
  normalizeOffNutrients,
  normalizeOffProduct,
  type OffProduct,
} from "../normalize-off";
import nutellaResponse from "../__fixtures__/off-nutella-3017624010701.json";

const nutella = normalizeOffProduct(
  (nutellaResponse as { product: OffProduct }).product,
);

describe("Nutella (barcode 3017624010701)", () => {
  const p = nutella.per100g;

  it("normalizes label macros", () => {
    expect(p.energy_kcal).toBeCloseTo(539, 0);
    expect(p.protein_g).toBeCloseTo(6.3, 1);
    expect(p.carbs_g).toBeCloseTo(57.5, 1);
    expect(p.fat_g).toBeCloseTo(30.9, 1);
    expect(p.sat_fat_g).toBeCloseTo(10.6, 1);
    expect(p.sugar_g).toBeCloseTo(56.3, 1);
  });

  it("converts sodium from OFF grams to mg", () => {
    expect(p.sodium_mg).toBeCloseTo(43, 0);
  });

  it("maps micros absent from the label to null, not 0", () => {
    expect(p.vitamin_a_mcg).toBeNull();
    expect(p.vitamin_c_mg).toBeNull();
    expect(p.calcium_mg).toBeNull();
    expect(p.iron_mg).toBeNull();
    expect(p.fiber_g).toBeNull(); // Nutella's label omits fiber entirely
  });

  it("carries source identity and the 100 g fallback serving", () => {
    expect(nutella.source).toBe("off");
    expect(nutella.sourceId).toBe("3017624010701");
    expect(nutella.name).toBe("Nutella");
    expect(nutella.brand).toBe("Ferrero");
    expect(nutella.servingOptions).toContainEqual({ label: "100 g", grams: 100 });
    expect(nutella.defaultServingG).toBeGreaterThan(0);
  });
});

describe("OFF unit conventions (synthetic fortified product)", () => {
  // Values mirror a real fortified soy milk: OFF stores all _100g values in
  // grams (calcium 0.12 g = 120 mg, B12 3.8e-7 g = 0.38 mcg), energy in kJ.
  const fortified: OffProduct = {
    code: "0000000000000",
    product_name: "Fortified drink",
    nutriments: {
      "energy_100g": 230, // kJ — no energy-kcal key
      "proteins_100g": 3,
      "carbohydrates_100g": 2.4,
      "fat_100g": 1.9,
      "calcium_100g": 0.12,
      "vitamin-b12_100g": 3.8e-7,
      "vitamin-d_100g": 7.5e-7,
      "vitamin-e_100g": 0.0018,
      "vitamin-c_100g": 0.012,
      "potassium_100g": 0.191,
      "selenium_100g": 2.3e-6,
      "salt_100g": 0.21, // no sodium key -> derived as salt / 2.5
    },
    serving_quantity: 250,
    serving_quantity_unit: "g",
    serving_size: "250 ml (1 glass)",
  };
  const p = normalizeOffNutrients(fortified.nutriments!);

  it("converts kJ to kcal when energy-kcal is missing", () => {
    expect(p.energy_kcal).toBeCloseTo(230 / 4.184, 1);
  });

  it("converts grams-based micros to canonical mg/mcg", () => {
    expect(p.calcium_mg).toBeCloseTo(120, 0);
    expect(p.b12_mcg).toBeCloseTo(0.38, 2);
    expect(p.vitamin_d_mcg).toBeCloseTo(0.75, 2);
    expect(p.vitamin_e_mg).toBeCloseTo(1.8, 1);
    expect(p.vitamin_c_mg).toBeCloseTo(12, 0);
    expect(p.potassium_mg).toBeCloseTo(191, 0);
    expect(p.selenium_mcg).toBeCloseTo(2.3, 1);
  });

  it("derives sodium from salt when sodium is absent (salt / 2.5)", () => {
    expect(p.sodium_mg).toBeCloseTo(84, 0);
  });

  it("derives the gram serving and keeps the 100 g fallback", () => {
    const food = normalizeOffProduct(fortified);
    expect(food.servingOptions).toContainEqual({
      label: "250 ml (1 glass)",
      grams: 250,
    });
    expect(food.servingOptions).toContainEqual({ label: "100 g", grams: 100 });
    expect(food.defaultServingG).toBe(250);
  });

  it("ignores ml-based servings it cannot convert to grams", () => {
    const food = normalizeOffProduct({
      ...fortified,
      serving_quantity: 250,
      serving_quantity_unit: "ml",
    });
    expect(food.servingOptions).toEqual([{ label: "100 g", grams: 100 }]);
  });

  it("maps an empty nutriments object to all-null, never 0", () => {
    const empty = normalizeOffNutrients({});
    for (const value of Object.values(empty)) expect(value).toBeNull();
  });
});
