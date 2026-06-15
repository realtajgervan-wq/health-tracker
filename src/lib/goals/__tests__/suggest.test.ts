import { describe, expect, it } from "vitest";
import {
  ACTIVITY_FACTORS,
  evidenceBasedProtein,
  mifflinStJeor,
  suggestMacros,
} from "../suggest";

describe("mifflinStJeor", () => {
  it("matches hand-computed values for both sexes", () => {
    // male: 10·80 + 6.25·180 − 5·30 + 5 = 1780
    expect(
      mifflinStJeor({ sex: "male", age: 30, heightCm: 180, weightKg: 80 }),
    ).toBe(1780);
    // female: 10·60 + 6.25·165 − 5·30 − 161 = 1320.25
    expect(
      mifflinStJeor({ sex: "female", age: 30, heightCm: 165, weightKg: 60 }),
    ).toBe(1320.25);
  });
});

describe("suggestMacros", () => {
  const profile = {
    age: 30,
    sex: "male" as const,
    heightCm: 180,
    activityLevel: "moderate" as const,
  };

  it("scales BMR by the activity factor", () => {
    const s = suggestMacros(profile, 80);
    expect(s.bmr).toBe(1780);
    expect(s.tdee).toBeCloseTo(1780 * 1.55);
    expect(s.kcal).toBe(Math.round(1780 * 1.55)); // 2759
  });

  it("splits protein by body weight, fat at 30% kcal, carbs as remainder", () => {
    const s = suggestMacros(profile, 80);
    expect(s.protein_g).toBe(128); // 1.6 g/kg
    expect(s.fat_g).toBe(Math.round((0.3 * s.kcal) / 9));
    // Atwater consistency within rounding error
    const atwater = s.protein_g * 4 + s.carbs_g * 4 + s.fat_g * 9;
    expect(Math.abs(atwater - s.kcal)).toBeLessThanOrEqual(10);
  });

  it("uses ascending activity factors", () => {
    const levels = Object.values(ACTIVITY_FACTORS);
    expect(levels).toEqual([...levels].sort((a, b) => a - b));
    const sedentary = suggestMacros({ ...profile, activityLevel: "sedentary" }, 80);
    const active = suggestMacros({ ...profile, activityLevel: "very_active" }, 80);
    expect(active.kcal).toBeGreaterThan(sedentary.kcal);
  });

  it("never suggests negative carbs", () => {
    // tiny, sedentary profile with disproportionate weight: protein+fat could
    // exceed kcal — carbs clamp at 0 rather than going negative
    const s = suggestMacros(
      { age: 80, sex: "female", heightCm: 100, activityLevel: "sedentary" },
      200,
    );
    expect(s.carbs_g).toBeGreaterThanOrEqual(0);
  });
});

describe("evidenceBasedProtein", () => {
  it("floors a below-minimum target up to ~1.6 g/kg", () => {
    expect(evidenceBasedProtein(80, 100)).toBe(128); // round(1.6 × 80)
  });

  it("never lowers a higher (explicit) value — even above 2.2 g/kg", () => {
    expect(evidenceBasedProtein(80, 160)).toBe(160); // 2.0 g/kg, kept
    expect(evidenceBasedProtein(80, 200)).toBe(200); // 2.5 g/kg override, kept
  });

  it("leaves a value exactly at the floor unchanged", () => {
    expect(evidenceBasedProtein(80, 128)).toBe(128);
  });
});
