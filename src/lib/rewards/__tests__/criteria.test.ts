import { describe, expect, it } from "vitest";
import { emptyProfile, type NutrientProfile } from "@/lib/food/types";
import type { MacroTargets } from "@/lib/goals/types";
import { DAY_LOCK, isDayLocked, macroHit, macroPct } from "../criteria";

const TARGETS: MacroTargets = { kcal: 2000, protein_g: 150, carbs_g: 220, fat_g: 70 };

function day(kcal: number | null, protein: number | null, rest: Partial<NutrientProfile> = {}) {
  return { ...emptyProfile(), energy_kcal: kcal, protein_g: protein, ...rest };
}

describe("DAY_LOCK", () => {
  it("pins the window: 90% floor, 110% ceiling, protein 100%", () => {
    expect(DAY_LOCK).toEqual({ kcalMinPct: 0.9, kcalMaxPct: 1.1, proteinMinPct: 1.0 });
  });
});

describe("isDayLocked", () => {
  it("does NOT lock an under-eating day, even with high protein (85% kcal, 120% protein)", () => {
    expect(isDayLocked(day(1700, 180), TARGETS)).toBe(false);
  });

  it("does NOT lock a large overshoot (115% kcal)", () => {
    expect(isDayLocked(day(2300, 180), TARGETS)).toBe(false);
  });

  it("locks at exactly the 90% and 110% boundaries when protein is met", () => {
    expect(isDayLocked(day(1800, 150), TARGETS)).toBe(true);
    expect(isDayLocked(day(2200, 150), TARGETS)).toBe(true);
    // Boundaries that aren't round in binary floating point still hold.
    expect(isDayLocked(day(2160, 168), { ...TARGETS, kcal: 2400 })).toBe(true);
    expect(isDayLocked(day(2640, 168), { ...TARGETS, kcal: 2400 })).toBe(true);
  });

  it("locks inside the window", () => {
    expect(isDayLocked(day(2000, 160), TARGETS)).toBe(true);
  });

  it("does not lock just outside the window", () => {
    expect(isDayLocked(day(1799, 150), TARGETS)).toBe(false);
    expect(isDayLocked(day(2201, 150), TARGETS)).toBe(false);
  });

  it("does not lock at 99% protein", () => {
    expect(isDayLocked(day(2000, 148.5), TARGETS)).toBe(false);
  });

  it("does not lock an empty day", () => {
    expect(isDayLocked(emptyProfile(), TARGETS)).toBe(false);
    expect(isDayLocked(day(0, 0), TARGETS)).toBe(false);
    expect(isDayLocked(null, TARGETS)).toBe(false);
    expect(isDayLocked(undefined, TARGETS)).toBe(false);
  });

  it("does not lock when a target is 0 or missing", () => {
    expect(isDayLocked(day(2000, 160), { ...TARGETS, kcal: 0 })).toBe(false);
    expect(isDayLocked(day(2000, 160), { ...TARGETS, protein_g: 0 })).toBe(false);
    expect(isDayLocked(day(2000, 160), null)).toBe(false);
    expect(isDayLocked(day(2000, 160), undefined)).toBe(false);
    expect(
      isDayLocked(day(2000, 160), { ...TARGETS, kcal: Number.NaN }),
    ).toBe(false);
  });

  it("does not lock when a total is unknown", () => {
    expect(isDayLocked(day(null, 160), TARGETS)).toBe(false);
    expect(isDayLocked(day(2000, null), TARGETS)).toBe(false);
  });
});

describe("macroPct", () => {
  it("returns the share of target", () => {
    expect(macroPct("protein", day(0, 75), TARGETS)).toBe(0.5);
    expect(macroPct("kcal", day(2200, 0), TARGETS)).toBeCloseTo(1.1);
    expect(macroPct("carbs", day(0, 0, { carbs_g: 110 }), TARGETS)).toBe(0.5);
    expect(macroPct("fat", day(0, 0, { fat_g: 70 }), TARGETS)).toBe(1);
  });

  it("is null for an unknown total or a missing/zero target", () => {
    expect(macroPct("fat", emptyProfile(), TARGETS)).toBeNull();
    expect(macroPct("fat", day(0, 0, { fat_g: 50 }), { ...TARGETS, fat_g: 0 })).toBeNull();
    expect(macroPct("protein", null, TARGETS)).toBeNull();
    expect(macroPct("protein", day(0, 50), null)).toBeNull();
  });
});

describe("macroHit", () => {
  it("fires on reaching 100%, not before", () => {
    expect(macroHit("protein", day(0, 149.9), TARGETS)).toBe(false);
    expect(macroHit("protein", day(0, 150), TARGETS)).toBe(true);
    expect(macroHit("carbs", day(0, 0, { carbs_g: 260 }), TARGETS)).toBe(true);
    expect(macroHit("fat", day(0, 0, { fat_g: 69 }), TARGETS)).toBe(false);
  });

  it("never fires without data or a target", () => {
    expect(macroHit("protein", null, TARGETS)).toBe(false);
    expect(macroHit("protein", emptyProfile(), TARGETS)).toBe(false);
    expect(macroHit("protein", day(0, 150), { ...TARGETS, protein_g: 0 })).toBe(false);
  });
});
