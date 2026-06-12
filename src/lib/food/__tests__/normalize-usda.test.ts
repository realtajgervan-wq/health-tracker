// Normalization-layer tests against committed USDA Food Details fixtures
// (real API responses). Expected values are the published per-100g figures
// for these SR Legacy foods, so a mapping or unit bug fails loudly.

import { describe, expect, it } from "vitest";
import { normalizeUsdaFood, normalizeUsdaNutrients, type UsdaFood } from "../normalize-usda";
import egg from "../__fixtures__/usda-egg-171287.json";
import chicken from "../__fixtures__/usda-chicken-breast-171077.json";
import banana from "../__fixtures__/usda-banana-173944.json";
import oats from "../__fixtures__/usda-oats-173904.json";

const eggFood = normalizeUsdaFood(egg as unknown as UsdaFood);
const chickenFood = normalizeUsdaFood(chicken as unknown as UsdaFood);
const bananaFood = normalizeUsdaFood(banana as unknown as UsdaFood);
const oatsFood = normalizeUsdaFood(oats as unknown as UsdaFood);

describe("egg, whole, raw (FDC 171287)", () => {
  const p = eggFood.per100g;

  it("normalizes macros", () => {
    expect(p.energy_kcal).toBeCloseTo(143, 0);
    expect(p.protein_g).toBeCloseTo(12.56, 2);
    expect(p.fat_g).toBeCloseTo(9.51, 2);
    expect(p.carbs_g).toBeCloseTo(0.72, 2);
    expect(p.sat_fat_g).toBeCloseTo(3.126, 3);
  });

  it("normalizes key micros (incl. fat-soluble vitamins in mcg/mg)", () => {
    expect(p.vitamin_a_mcg).toBeCloseTo(160, 0); // RAE, not the 540 IU entry
    expect(p.vitamin_d_mcg).toBeCloseTo(2.0, 1); // mcg entry preferred over 82 IU
    expect(p.vitamin_e_mg).toBeCloseTo(1.05, 2);
    expect(p.b12_mcg).toBeCloseTo(0.89, 2);
    expect(p.riboflavin_mg).toBeCloseTo(0.457, 3);
    expect(p.folate_mcg).toBeCloseTo(47, 0);
    expect(p.selenium_mcg).toBeCloseTo(30.7, 1);
    expect(p.iron_mg).toBeCloseTo(1.75, 2);
    expect(p.phosphorus_mg).toBeCloseTo(198, 0);
  });

  it("sums omega-3 fatty acids (ALA + EPA + DPA + DHA)", () => {
    expect(p.omega3_g).toBeCloseTo(0.036 + 0.0 + 0.007 + 0.058, 3);
  });

  it("derives household servings plus the 100 g fallback", () => {
    expect(eggFood.servingOptions.length).toBeGreaterThan(1);
    expect(eggFood.servingOptions).toContainEqual({ label: "1 large", grams: 50 });
    expect(eggFood.servingOptions).toContainEqual({ label: "100 g", grams: 100 });
    expect(eggFood.defaultServingG).toBeGreaterThan(0);
  });

  it("carries source identity", () => {
    expect(eggFood.source).toBe("usda");
    expect(eggFood.sourceId).toBe("171287");
    expect(eggFood.name).toMatch(/^Egg, whole, raw/);
  });
});

describe("chicken breast, skinless, raw (FDC 171077)", () => {
  const p = chickenFood.per100g;

  it("normalizes macros", () => {
    expect(p.energy_kcal).toBeCloseTo(120, 0);
    expect(p.protein_g).toBeCloseTo(22.5, 1);
    expect(p.fat_g).toBeCloseTo(2.62, 2);
    expect(p.carbs_g).toBeCloseTo(0, 2);
  });

  it("keeps measured zeros as 0, not null", () => {
    expect(p.vitamin_c_mg).toBe(0); // measured as zero in the source
    expect(p.fiber_g).toBe(0);
  });

  it("normalizes key micros", () => {
    expect(p.niacin_mg).toBeCloseTo(9.6, 1);
    expect(p.b6_mg).toBeCloseTo(0.811, 3);
    expect(p.selenium_mcg).toBeCloseTo(22.8, 1);
    expect(p.phosphorus_mg).toBeCloseTo(213, 0);
    expect(p.potassium_mg).toBeCloseTo(334, 0);
    // vitamin D 328 entry is 0 µg; must NOT fall through to the 1 IU entry
    expect(p.vitamin_d_mcg).toBe(0);
  });
});

describe("banana, raw (FDC 173944)", () => {
  const p = bananaFood.per100g;

  it("normalizes macros", () => {
    expect(p.energy_kcal).toBeCloseTo(89, 0);
    expect(p.carbs_g).toBeCloseTo(22.84, 2);
    expect(p.fiber_g).toBeCloseTo(2.6, 1);
    expect(p.sugar_g).toBeCloseTo(12.23, 2);
  });

  it("uses vitamin A RAE and never converts the IU entry", () => {
    // Fixture has 3 µg RAE and 64 IU; a wrong IU conversion would give ~19.
    expect(p.vitamin_a_mcg).toBeCloseTo(3, 0);
  });

  it("normalizes key micros", () => {
    expect(p.potassium_mg).toBeCloseTo(358, 0);
    expect(p.b6_mg).toBeCloseTo(0.367, 3);
    expect(p.vitamin_c_mg).toBeCloseTo(8.7, 1);
    expect(p.magnesium_mg).toBeCloseTo(27, 0);
    expect(p.folate_mcg).toBeCloseTo(20, 0);
  });
});

describe("oats, dry, not fortified (FDC 173904)", () => {
  const p = oatsFood.per100g;

  it("normalizes macros", () => {
    expect(p.energy_kcal).toBeCloseTo(379, 0);
    expect(p.protein_g).toBeCloseTo(13.15, 2);
    expect(p.carbs_g).toBeCloseTo(67.7, 1);
    expect(p.fiber_g).toBeCloseTo(10.1, 1);
  });

  it("normalizes key micros (mineral-dense food)", () => {
    expect(p.manganese_mg).toBeCloseTo(3.63, 2);
    expect(p.magnesium_mg).toBeCloseTo(138, 0);
    expect(p.iron_mg).toBeCloseTo(4.25, 2);
    expect(p.zinc_mg).toBeCloseTo(3.64, 2);
    expect(p.thiamin_mg).toBeCloseTo(0.46, 2);
    expect(p.copper_mg).toBeCloseTo(0.391, 3);
  });

  it("derives cup portions plus the 100 g fallback", () => {
    expect(oatsFood.servingOptions).toContainEqual({ label: "1 cup", grams: 81 });
    expect(oatsFood.servingOptions).toContainEqual({ label: "100 g", grams: 100 });
  });
});

describe("unit-conversion edge cases (synthetic records)", () => {
  function synthetic(
    nutrients: Array<{ number: string; unitName: string; amount: number }>,
  ): UsdaFood {
    return {
      fdcId: 1,
      description: "synthetic",
      foodNutrients: nutrients.map((n) => ({
        nutrient: { number: n.number, unitName: n.unitName },
        amount: n.amount,
      })),
    };
  }

  it("converts vitamin D IU to mcg when no mcg entry exists (IU / 40)", () => {
    const p = normalizeUsdaNutrients(
      synthetic([{ number: "324", unitName: "IU", amount: 82 }]),
    );
    expect(p.vitamin_d_mcg).toBeCloseTo(2.05, 2);
  });

  it("converts vitamin E IU to mg alpha-tocopherol (IU * 0.67)", () => {
    const p = normalizeUsdaNutrients(
      synthetic([{ number: "955", unitName: "IU", amount: 30 }]),
    );
    expect(p.vitamin_e_mg).toBeCloseTo(20.1, 1);
  });

  it("maps IU-only vitamin A to null instead of guessing a factor", () => {
    const p = normalizeUsdaNutrients(
      synthetic([{ number: "318", unitName: "IU", amount: 5000 }]),
    );
    expect(p.vitamin_a_mcg).toBeNull();
  });

  it("converts stray mass units (vitamin C reported in µg)", () => {
    const p = normalizeUsdaNutrients(
      synthetic([{ number: "401", unitName: "UG", amount: 8700 }]),
    );
    expect(p.vitamin_c_mg).toBeCloseTo(8.7, 2);
  });

  it("converts kJ energy to kcal", () => {
    const p = normalizeUsdaNutrients(
      synthetic([{ number: "208", unitName: "kJ", amount: 418.4 }]),
    );
    expect(p.energy_kcal).toBeCloseTo(100, 1);
  });

  it("maps every missing nutrient to null (unknown), never 0", () => {
    const p = normalizeUsdaNutrients(synthetic([]));
    for (const value of Object.values(p)) expect(value).toBeNull();
  });

  it("always provides the 100 g fallback serving when no portions exist", () => {
    const food = normalizeUsdaFood(synthetic([]));
    expect(food.servingOptions).toEqual([{ label: "100 g", grams: 100 }]);
    expect(food.defaultServingG).toBe(100);
  });
});
