import { describe, expect, it } from "vitest";
import { DEFAULT_MICRO_TARGETS } from "../defaults";
import { referenceMicroTargets, TRACKED_MICRO_KEYS } from "../rda";

describe("referenceMicroTargets", () => {
  it("male 19–30 reproduces the Phase 3 seeded defaults exactly", () => {
    // server.ts recognizes legacy seeded rows by deep-equality with
    // DEFAULT_MICRO_TARGETS — this pins the derived table to what Phase 3
    // actually wrote to the DB.
    expect(referenceMicroTargets(30, "male")).toEqual({
      vitamin_a_mcg: { min: 900, max: 3000 },
      vitamin_c_mg: { min: 90 },
      vitamin_d_mcg: { min: 15, max: 100 },
      vitamin_e_mg: { min: 15, max: 1000 },
      vitamin_k_mcg: { min: 120 },
      thiamin_mg: { min: 1.2 },
      riboflavin_mg: { min: 1.3 },
      niacin_mg: { min: 16 },
      b6_mg: { min: 1.3 },
      folate_mcg: { min: 400 },
      b12_mcg: { min: 2.4 },
      calcium_mg: { min: 1000 },
      iron_mg: { min: 8, max: 45 },
      magnesium_mg: { min: 400 },
      phosphorus_mg: { min: 700 },
      potassium_mg: { min: 3400 },
      sodium_mg: { max: 2300 },
      zinc_mg: { min: 11, max: 40 },
      copper_mg: { min: 0.9 },
      selenium_mcg: { min: 55, max: 400 },
      manganese_mg: { min: 2.3 },
      omega3_g: { min: 1.6 },
    });
    expect(DEFAULT_MICRO_TARGETS).toEqual(referenceMicroTargets(30, "male"));
  });

  it("selects female values where the DRI is sex-split", () => {
    const f = referenceMicroTargets(25, "female");
    expect(f.iron_mg).toEqual({ min: 18, max: 45 }); // premenopausal
    expect(f.vitamin_a_mcg).toEqual({ min: 700, max: 3000 });
    expect(f.potassium_mg).toEqual({ min: 2600 });
    expect(f.vitamin_k_mcg).toEqual({ min: 90 });
    expect(f.zinc_mg).toEqual({ min: 8, max: 40 });
    expect(f.magnesium_mg).toEqual({ min: 310 });
  });

  it("steps age-dependent values across brackets", () => {
    // female 51–70: iron drops to 8, calcium rises to 1200, B6 to 1.5
    const f55 = referenceMicroTargets(55, "female");
    expect(f55.iron_mg).toEqual({ min: 8, max: 45 });
    expect(f55.calcium_mg).toEqual({ min: 1200 });
    expect(f55.b6_mg).toEqual({ min: 1.5 });

    // male 31–50: magnesium 420; male 71+: vitamin D 20, calcium 1200, B6 1.7
    expect(referenceMicroTargets(40, "male").magnesium_mg).toEqual({ min: 420 });
    const m75 = referenceMicroTargets(75, "male");
    expect(m75.vitamin_d_mcg).toEqual({ min: 20, max: 100 });
    expect(m75.calcium_mg).toEqual({ min: 1200 });
    expect(m75.b6_mg).toEqual({ min: 1.7 });
  });

  it("clamps under-19 ages to the youngest adult bracket", () => {
    expect(referenceMicroTargets(16, "female")).toEqual(
      referenceMicroTargets(25, "female"),
    );
  });

  it("sodium is a ceiling for every age/sex — never a min", () => {
    for (const sex of ["male", "female"] as const) {
      for (const age of [19, 35, 60, 80]) {
        const sodium = referenceMicroTargets(age, sex).sodium_mg;
        expect(sodium?.min).toBeUndefined();
        expect(sodium?.max).toBe(2300);
      }
    }
  });

  it("carries upper guidance only for §6's fat-soluble vitamins and minerals", () => {
    const targets = referenceMicroTargets(30, "female");
    const withMax = TRACKED_MICRO_KEYS.filter((k) => targets[k]?.max !== undefined);
    expect(withMax.sort()).toEqual(
      [
        "vitamin_a_mcg",
        "vitamin_d_mcg",
        "vitamin_e_mg",
        "iron_mg",
        "zinc_mg",
        "selenium_mcg",
        "sodium_mg",
      ].sort(),
    );
  });
});
