import { describe, expect, it } from "vitest";
import type { NutrientKey } from "@/lib/food/types";
import {
  activeRatioTargets,
  activeSoftCeilings,
  applyPresets,
  emphasizedKeys,
  presetById,
  PRESETS,
} from "../presets";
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

  it("debloat raises potassium toward 3,500 mg, never below the AI", () => {
    for (const base of bases) {
      const adjusted = applyPresets(base, ["debloat"]);
      // WHO guidance ~3,500; reference AI is 2,600 (F) / 3,400 (M).
      expect(adjusted.potassium_mg?.min).toBe(3500);
      expect(adjusted.potassium_mg!.min!).toBeGreaterThanOrEqual(
        base.potassium_mg!.min!,
      );
      expect(adjusted.potassium_mg?.max).toBeUndefined(); // no UL to cross
    }
  });

  it("clear-skin makes no scored-target changes — sugar stays a soft flag", () => {
    for (const base of bases) {
      // §12: zinc is emphasis-only (no min raise) and the sugar ceiling is
      // soft, so it must NEVER enter the scored targets.
      expect(applyPresets(base, ["clearSkin"])).toEqual(base);
      expect(base).not.toHaveProperty("sugar_g");
    }
    expect(presetById("clearSkin").emphasize).toEqual(["zinc_mg"]);
  });
});

describe("derived focus-strip metrics (§12: surfaced, not scored)", () => {
  it("debloat carries the potassium:sodium ratio target", () => {
    const ratios = activeRatioTargets(["debloat"]);
    expect(ratios).toHaveLength(1);
    expect(ratios[0]).toMatchObject({
      numerator: "potassium_mg",
      denominator: "sodium_mg",
      min: 1.5,
    });
  });

  it("clear-skin carries a soft sugar ceiling and no scored target", () => {
    const soft = activeSoftCeilings(["clearSkin"]);
    expect(soft).toHaveLength(1);
    expect(soft[0].key).toBe("sugar_g");
    // The soft ceiling is advisory only — clear-skin declares no min/max nudges.
    expect(presetById("clearSkin").adjust).toEqual({});
  });

  it("presets without ratios / soft ceilings contribute none", () => {
    expect(activeRatioTargets(["skin", "general"])).toEqual([]);
    expect(activeSoftCeilings(["skin", "debloat", "general"])).toEqual([]);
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
