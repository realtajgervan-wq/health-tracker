import { describe, expect, it } from "vitest";
import type { NutrientKey } from "@/lib/food/types";
import { applyPresets, emphasizedKeys, PRESETS } from "../presets";
import { referenceMicroTargets } from "../rda";
import { PRESET_IDS } from "../types";

describe("preset safety invariants (§7: emphasis within healthy ranges)", () => {
  // Against every age/sex base, any combination of presets must only RAISE
  // mins and LOWER ceilings, keep min ≤ max, and never give sodium a min —
  // never megadosing, never restriction below the RDA.
  const bases = (["male", "female"] as const).flatMap((sex) =>
    [19, 40, 60, 80].map((age) => referenceMicroTargets(age, sex)),
  );

  it("only raises mins and lowers maxes, keeping min ≤ max", () => {
    for (const base of bases) {
      const adjusted = applyPresets(base, [...PRESET_IDS]);
      for (const [key, target] of Object.entries(adjusted)) {
        const before = base[key as NutrientKey];
        if (before?.min !== undefined) {
          expect(target.min).toBeGreaterThanOrEqual(before.min);
        }
        if (before?.max !== undefined) {
          expect(target.max).toBeLessThanOrEqual(before.max);
        }
        if (target.min !== undefined && target.max !== undefined) {
          expect(target.min).toBeLessThanOrEqual(target.max);
        }
      }
    }
  });

  it("never gives sodium a min", () => {
    for (const base of bases) {
      const adjusted = applyPresets(base, [...PRESET_IDS]);
      expect(adjusted.sodium_mg?.min).toBeUndefined();
    }
  });

  it("skips nutrients in skipKeys entirely", () => {
    const base = referenceMicroTargets(30, "female");
    const adjusted = applyPresets(
      base,
      ["debloat"],
      new Set<NutrientKey>(["sodium_mg"]),
    );
    expect(adjusted.sodium_mg).toEqual(base.sodium_mg);
    expect(adjusted.fiber_g).toEqual({ min: 28 }); // non-skipped still adjusts
  });

  it("general preset is the no-op baseline", () => {
    const base = referenceMicroTargets(30, "male");
    expect(applyPresets(base, ["general"])).toEqual(base);
    expect(emphasizedKeys(["general"])).toEqual([]);
  });
});

describe("emphasizedKeys", () => {
  it("unions emphasis across active presets without duplicates", () => {
    const keys = emphasizedKeys(["skin", "debloat"]);
    const skin = PRESETS.find((p) => p.id === "skin")!.emphasize;
    const debloat = PRESETS.find((p) => p.id === "debloat")!.emphasize;
    expect(keys).toEqual([...skin, ...debloat.filter((k) => !skin.includes(k))]);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it("is empty with no active presets", () => {
    expect(emphasizedKeys([])).toEqual([]);
  });
});
