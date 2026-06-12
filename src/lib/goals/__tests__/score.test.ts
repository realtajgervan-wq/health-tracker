import { describe, expect, it } from "vitest";
import { emptyProfile } from "@/lib/food/types";
import type { NutrientProfile } from "@/lib/food/types";
import { DEFAULT_MICRO_TARGETS } from "../defaults";
import { scoreDay, scoreMicro } from "../score";
import type { MicroTargets } from "../types";

function day(values: Partial<NutrientProfile>): NutrientProfile {
  return { ...emptyProfile(), ...values };
}

describe("scoreMicro", () => {
  it("meets a min target at or above the min", () => {
    expect(scoreMicro(90, { min: 90 })).toEqual({ pct: 1, status: "met" });
    expect(scoreMicro(120, { min: 90 })).toEqual({ pct: 120 / 90, status: "met" });
  });

  it("flags a known shortfall as low, not unknown", () => {
    expect(scoreMicro(45, { min: 90 })).toEqual({ pct: 0.5, status: "low" });
  });

  it("keeps null distinct from zero — no data is unknown, zero is a real gap", () => {
    expect(scoreMicro(null, { min: 90 })).toEqual({ pct: null, status: "unknown" });
    expect(scoreMicro(0, { min: 90 })).toEqual({ pct: 0, status: "low" });
  });

  it("flags overshoot past upper guidance as high (still adequate)", () => {
    expect(scoreMicro(50, { min: 8, max: 45 }).status).toBe("high");
    expect(scoreMicro(45, { min: 8, max: 45 }).status).toBe("met");
  });

  it("scores ceiling-only sodium against its max", () => {
    expect(scoreMicro(1500, { max: 2300 })).toEqual({ pct: 1500 / 2300, status: "ok" });
    expect(scoreMicro(3000, { max: 2300 }).status).toBe("over");
    expect(scoreMicro(null, { max: 2300 })).toEqual({ pct: null, status: "unknown" });
  });
});

describe("scoreDay", () => {
  const targets: MicroTargets = {
    vitamin_c_mg: { min: 90 },
    iron_mg: { min: 8, max: 45 },
    potassium_mg: { min: 3400 },
    sodium_mg: { max: 2300 },
  };

  it("completeness counts only min-targets; sodium is excluded", () => {
    const score = scoreDay(
      day({ vitamin_c_mg: 100, iron_mg: 4, potassium_mg: 3500, sodium_mg: 500 }),
      targets,
    );
    expect(score.trackedCount).toBe(3); // sodium not in the denominator
    expect(score.metCount).toBe(2); // C and potassium; iron is low
    expect(score.completeness).toBeCloseTo(2 / 3);
  });

  it("high (over upper guidance) still counts as met for completeness", () => {
    const score = scoreDay(
      day({ vitamin_c_mg: 100, iron_mg: 50, potassium_mg: 3500 }),
      targets,
    );
    expect(score.micros.find((m) => m.key === "iron_mg")?.status).toBe("high");
    expect(score.metCount).toBe(3);
  });

  it("unknowns never count as met, and coverage reports them honestly", () => {
    const score = scoreDay(day({ vitamin_c_mg: 100 }), targets);
    expect(score.metCount).toBe(1);
    expect(score.completeness).toBeCloseTo(1 / 3);
    expect(score.coverage).toBeCloseTo(1 / 4); // 1 of 4 targeted micros has data
    expect(
      score.micros.filter((m) => m.status === "unknown").map((m) => m.key),
    ).toEqual(["iron_mg", "potassium_mg", "sodium_mg"]);
  });

  it("an empty day is all unknown with zero completeness and coverage", () => {
    const score = scoreDay(day({}), targets);
    expect(score.completeness).toBe(0);
    expect(score.coverage).toBe(0);
    expect(score.micros.every((m) => m.status === "unknown")).toBe(true);
  });

  it("default targets: every min-target tracked, sodium ceiling-only", () => {
    const score = scoreDay(day({}), DEFAULT_MICRO_TARGETS);
    expect(score.trackedCount).toBe(Object.keys(DEFAULT_MICRO_TARGETS).length - 1);
    const sodium = score.micros.find((m) => m.key === "sodium_mg");
    expect(sodium?.min).toBeUndefined();
    expect(sodium?.max).toBe(2300);
  });
});
