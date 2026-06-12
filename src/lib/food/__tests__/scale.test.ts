import { describe, expect, it } from "vitest";
import { scaleProfile, sumProfiles } from "../scale";
import { emptyProfile, type NutrientProfile } from "../types";

function profile(values: Partial<NutrientProfile>): NutrientProfile {
  return { ...emptyProfile(), ...values };
}

describe("scaleProfile", () => {
  const egg = profile({
    energy_kcal: 143,
    protein_g: 12.56,
    vitamin_d_mcg: 2.0,
    vitamin_c_mg: 0, // measured zero
    selenium_mcg: null, // unknown
  });

  it("scales values by grams/100", () => {
    const large = scaleProfile(egg, 50); // one large egg
    expect(large.energy_kcal).toBeCloseTo(71.5, 1);
    expect(large.protein_g).toBeCloseTo(6.28, 2);
    expect(large.vitamin_d_mcg).toBeCloseTo(1.0, 2);
  });

  it("keeps measured zeros as 0 and unknowns as null", () => {
    const scaled = scaleProfile(egg, 50);
    expect(scaled.vitamin_c_mg).toBe(0);
    expect(scaled.selenium_mcg).toBeNull();
  });

  it("handles amounts above 100 g", () => {
    expect(scaleProfile(egg, 243).energy_kcal).toBeCloseTo(347.5, 1);
  });
});

describe("sumProfiles", () => {
  it("sums non-null contributors per nutrient", () => {
    const total = sumProfiles([
      profile({ energy_kcal: 100, iron_mg: 1.5 }),
      profile({ energy_kcal: 250, iron_mg: 0.5 }),
    ]);
    expect(total.energy_kcal).toBe(350);
    expect(total.iron_mg).toBe(2);
  });

  it("treats null as unknown: known + unknown = partial known", () => {
    const total = sumProfiles([
      profile({ selenium_mcg: 30.7 }),
      profile({ selenium_mcg: null }),
    ]);
    expect(total.selenium_mcg).toBeCloseTo(30.7, 1);
  });

  it("yields null (not 0) when every contributor is null", () => {
    const total = sumProfiles([profile({}), profile({})]);
    expect(total.omega3_g).toBeNull();
    expect(total.b12_mcg).toBeNull();
  });

  it("keeps an explicit zero sum distinct from all-null", () => {
    const total = sumProfiles([
      profile({ vitamin_c_mg: 0 }),
      profile({ vitamin_c_mg: null }),
    ]);
    expect(total.vitamin_c_mg).toBe(0);
  });

  it("returns all-null for an empty day", () => {
    const total = sumProfiles([]);
    for (const value of Object.values(total)) expect(value).toBeNull();
  });
});
