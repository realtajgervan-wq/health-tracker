import { describe, expect, it } from "vitest";
import { emptyProfile, type NutrientProfile } from "@/lib/food/types";
import { computeRatio, evaluateSoftCeiling } from "../derived";
import type { RatioTarget, SoftCeiling } from "../types";

/** A fully-null daily profile (nothing logged); override the keys a test needs. */
function profile(overrides: Partial<NutrientProfile>): NutrientProfile {
  return { ...emptyProfile(), ...overrides };
}

const K_NA: RatioTarget = {
  id: "k_na",
  numerator: "potassium_mg",
  denominator: "sodium_mg",
  min: 1.5,
  label: "K:Na",
};

describe("computeRatio (potassium:sodium, by mass)", () => {
  it("computes the ratio and marks it met when ≥ the target", () => {
    const r = computeRatio(profile({ potassium_mg: 3500, sodium_mg: 2000 }), K_NA);
    expect(r.ratio).toBeCloseTo(1.75);
    expect(r.met).toBe(true);
  });

  it("marks it unmet when below the target", () => {
    const r = computeRatio(profile({ potassium_mg: 2000, sodium_mg: 2000 }), K_NA);
    expect(r.ratio).toBeCloseTo(1);
    expect(r.met).toBe(false);
  });

  it("is met exactly at the threshold", () => {
    const r = computeRatio(profile({ potassium_mg: 3000, sodium_mg: 2000 }), K_NA);
    expect(r.ratio).toBeCloseTo(1.5);
    expect(r.met).toBe(true);
  });

  it("returns unknown (null) when potassium is unknown", () => {
    const r = computeRatio(profile({ potassium_mg: null, sodium_mg: 2000 }), K_NA);
    expect(r.ratio).toBeNull();
    expect(r.met).toBeNull();
  });

  it("returns unknown (null) when sodium is unknown", () => {
    const r = computeRatio(profile({ potassium_mg: 3500, sodium_mg: null }), K_NA);
    expect(r.ratio).toBeNull();
    expect(r.met).toBeNull();
  });

  it("returns unknown (null) — never divides — when sodium is 0", () => {
    const r = computeRatio(profile({ potassium_mg: 3500, sodium_mg: 0 }), K_NA);
    expect(r.ratio).toBeNull();
    expect(r.met).toBeNull();
  });
});

const SUGAR: SoftCeiling = {
  key: "sugar_g",
  soft: 50,
  unit: "g",
  note: "High total sugar today.",
};

describe("evaluateSoftCeiling (total sugar — soft flag)", () => {
  it("flags a day over the soft ceiling", () => {
    expect(evaluateSoftCeiling(profile({ sugar_g: 60 }), SUGAR).over).toBe(true);
  });

  it("does not flag a day at or under the soft ceiling", () => {
    expect(evaluateSoftCeiling(profile({ sugar_g: 50 }), SUGAR).over).toBe(false);
    expect(evaluateSoftCeiling(profile({ sugar_g: 30 }), SUGAR).over).toBe(false);
  });

  it("is unknown (null) — not 'fine' — when sugar is unlogged", () => {
    const r = evaluateSoftCeiling(profile({ sugar_g: null }), SUGAR);
    expect(r.value).toBeNull();
    expect(r.over).toBeNull();
  });
});
