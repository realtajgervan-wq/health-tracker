import { describe, expect, it } from "vitest";
import { parseGoalPatch, parseProfileInput } from "../parse";

describe("parseGoalPatch", () => {
  it("accepts a full valid patch", () => {
    const parsed = parseGoalPatch({
      macroTargets: { kcal: 2400, protein_g: 150, carbs_g: 260, fat_g: 80 },
      microOverrides: { iron_mg: { min: 12 }, sodium_mg: { max: 1800 } },
      activePresets: ["skin", "debloat"],
    });
    expect(parsed).toEqual({
      patch: {
        macroTargets: { kcal: 2400, protein_g: 150, carbs_g: 260, fat_g: 80 },
        microOverrides: { iron_mg: { min: 12 }, sodium_mg: { max: 1800 } },
        activePresets: ["skin", "debloat"],
      },
    });
  });

  it("treats absent sections as no-ops and an empty overrides map as clearing", () => {
    expect(parseGoalPatch({})).toEqual({ patch: {} });
    expect(parseGoalPatch({ microOverrides: {} })).toEqual({
      patch: { microOverrides: {} },
    });
  });

  it("rejects a sodium min — the ceiling stays a ceiling", () => {
    const parsed = parseGoalPatch({ microOverrides: { sodium_mg: { min: 500 } } });
    expect(parsed).toHaveProperty("error");
  });

  it("rejects non-overridable keys, bad numbers, and min > max", () => {
    expect(
      parseGoalPatch({ microOverrides: { energy_kcal: { min: 1 } } }),
    ).toHaveProperty("error");
    expect(
      parseGoalPatch({ microOverrides: { iron_mg: { min: -3 } } }),
    ).toHaveProperty("error");
    expect(
      parseGoalPatch({ microOverrides: { iron_mg: {} } }),
    ).toHaveProperty("error");
    expect(
      parseGoalPatch({ microOverrides: { iron_mg: { min: 50, max: 45 } } }),
    ).toHaveProperty("error");
    expect(
      parseGoalPatch({ macroTargets: { kcal: 0, protein_g: 1, carbs_g: 1, fat_g: 1 } }),
    ).toHaveProperty("error");
  });

  it("rejects unknown presets and dedupes valid ones", () => {
    expect(parseGoalPatch({ activePresets: ["megadose"] })).toHaveProperty("error");
    expect(parseGoalPatch({ activePresets: ["skin", "skin"] })).toEqual({
      patch: { activePresets: ["skin"] },
    });
  });

  it("accepts a positive weightTargetKg, null to clear, and rejects bad values", () => {
    expect(parseGoalPatch({ weightTargetKg: 75 })).toEqual({
      patch: { weightTargetKg: 75 },
    });
    expect(parseGoalPatch({ weightTargetKg: null })).toEqual({
      patch: { weightTargetKg: null },
    });
    expect(parseGoalPatch({ weightTargetKg: 0 })).toHaveProperty("error");
    expect(parseGoalPatch({ weightTargetKg: -5 })).toHaveProperty("error");
  });

  it("accepts a valid goal mode and rejects unknown ones", () => {
    expect(parseGoalPatch({ mode: "cut" })).toEqual({ patch: { mode: "cut" } });
    expect(parseGoalPatch({ mode: "lean_bulk" })).toEqual({
      patch: { mode: "lean_bulk" },
    });
    expect(parseGoalPatch({ mode: "bulk" })).toHaveProperty("error");
  });

  it("accepts a positive targetRate, null to clear, and rejects bad values", () => {
    expect(parseGoalPatch({ targetRate: 0.5 })).toEqual({
      patch: { targetRate: 0.5 },
    });
    expect(parseGoalPatch({ targetRate: null })).toEqual({
      patch: { targetRate: null },
    });
    expect(parseGoalPatch({ targetRate: 0 })).toHaveProperty("error");
    expect(parseGoalPatch({ targetRate: -1 })).toHaveProperty("error");
    expect(parseGoalPatch({ targetRate: 6 })).toHaveProperty("error"); // > 5%/wk
    expect(parseGoalPatch({ targetRate: 5 })).toEqual({ patch: { targetRate: 5 } });
  });
});

describe("parseProfileInput", () => {
  const valid = {
    age: 29,
    sex: "female",
    heightCm: 168,
    activityLevel: "moderate",
    units: "metric",
  };

  it("accepts a valid profile", () => {
    expect(parseProfileInput(valid)).toEqual({ profile: valid });
  });

  it("rejects out-of-range or malformed fields", () => {
    expect(parseProfileInput({ ...valid, age: 12 })).toHaveProperty("error");
    expect(parseProfileInput({ ...valid, age: 29.5 })).toHaveProperty("error");
    expect(parseProfileInput({ ...valid, sex: "other" })).toHaveProperty("error");
    expect(parseProfileInput({ ...valid, heightCm: 90 })).toHaveProperty("error");
    expect(parseProfileInput({ ...valid, activityLevel: "extreme" })).toHaveProperty("error");
    expect(parseProfileInput({ ...valid, units: "stone" })).toHaveProperty("error");
  });
});
