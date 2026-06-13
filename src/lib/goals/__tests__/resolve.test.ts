import { describe, expect, it } from "vitest";
import { DEFAULT_MICRO_TARGETS } from "../defaults";
import { referenceMicroTargets } from "../rda";
import { resolveMicroTargets } from "../resolve";

describe("resolveMicroTargets", () => {
  const female30 = { age: 30, sex: "female" as const };

  it("falls back to generic-adult defaults when no profile exists", () => {
    const { effective } = resolveMicroTargets({
      profile: null,
      overrides: {},
      activePresets: [],
    });
    expect(effective).toEqual(DEFAULT_MICRO_TARGETS);
  });

  it("derives the base from the profile's age and sex", () => {
    const { effective } = resolveMicroTargets({
      profile: female30,
      overrides: {},
      activePresets: [],
    });
    expect(effective).toEqual(referenceMicroTargets(30, "female"));
  });

  it("applies preset adjustments to non-overridden nutrients", () => {
    const { effective } = resolveMicroTargets({
      profile: female30,
      overrides: {},
      activePresets: ["debloat"],
    });
    expect(effective.sodium_mg).toEqual({ max: 2000 });
    expect(effective.fiber_g).toEqual({ min: 28 });
    // untouched nutrients keep their RDA values
    expect(effective.iron_mg).toEqual({ min: 18, max: 45 });
  });

  // The precedence contract: RDA defaults → preset adjustments → user
  // overrides LAST. An explicit override always wins; presets only adjust
  // nutrients the user hasn't overridden.
  describe("precedence: user override beats preset", () => {
    it("a preset never moves a nutrient the user has overridden", () => {
      const { effective } = resolveMicroTargets({
        profile: female30,
        overrides: { sodium_mg: { max: 2200 } },
        activePresets: ["debloat"], // wants the ceiling at 2000
      });
      expect(effective.sodium_mg).toEqual({ max: 2200 });
    });

    it("the override wins even when the preset would raise the target", () => {
      const { effective } = resolveMicroTargets({
        profile: female30,
        overrides: { vitamin_c_mg: { min: 100 } },
        activePresets: ["skin"], // wants C at ≥120
      });
      expect(effective.vitamin_c_mg).toEqual({ min: 100 });
    });

    it("clearing the override restores the preset-adjusted value", () => {
      const { effective } = resolveMicroTargets({
        profile: female30,
        overrides: {},
        activePresets: ["skin"],
      });
      expect(effective.vitamin_c_mg).toEqual({ min: 120 });
    });

    it("microDefaults reports the preset-adjusted value even while overridden", () => {
      const { defaults } = resolveMicroTargets({
        profile: female30,
        overrides: { sodium_mg: { max: 2200 } },
        activePresets: ["debloat"],
      });
      // what the nutrient resets to when the override is cleared
      expect(defaults.sodium_mg).toEqual({ max: 2000 });
    });
  });

  it("overrides merge per-field onto the RDA base — iron's UL survives a min override", () => {
    const { effective } = resolveMicroTargets({
      profile: female30,
      overrides: { iron_mg: { min: 12 } },
      activePresets: [],
    });
    expect(effective.iron_mg).toEqual({ min: 12, max: 45 });
  });

  it("an override can add a target the base lacks (fiber without debloat)", () => {
    const { effective } = resolveMicroTargets({
      profile: female30,
      overrides: { fiber_g: { min: 30 } },
      activePresets: [],
    });
    expect(effective.fiber_g).toEqual({ min: 30 });
  });

  it("stacked presets apply all adjustments and keep within bounds", () => {
    const { effective } = resolveMicroTargets({
      profile: female30,
      overrides: {},
      activePresets: ["skin", "debloat"],
    });
    expect(effective.vitamin_c_mg).toEqual({ min: 120 });
    expect(effective.omega3_g).toEqual({ min: 2 });
    expect(effective.sodium_mg).toEqual({ max: 2000 });
    expect(effective.fiber_g).toEqual({ min: 28 });
  });
});
