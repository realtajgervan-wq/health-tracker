// RDA/AI reference micronutrient targets by sex + adult age bracket (Phase 4,
// SPEC.md §6). Values are the NIH ODS / IOM DRI tables for adults. Maxes carry
// §6's upper guidance only: ULs for the fat-soluble vitamins A/D/E and the
// minerals iron/zinc/selenium, plus sodium, which is a ceiling with no min.
// Under-19 ages clamp to the youngest adult bracket — this is a personal
// adult-use app; child/teen DRIs are out of scope.

import type { NutrientKey } from "@/lib/food/types";
import type { MicroTargets, Sex } from "./types";

/** Adult DRI age brackets: 19–30 | 31–50 | 51–70 | 71+. */
type Bracket = 0 | 1 | 2 | 3;

function bracketFor(age: number): Bracket {
  if (age <= 30) return 0;
  if (age <= 50) return 1;
  if (age <= 70) return 2;
  return 3;
}

/** A single number applies to all brackets; a tuple is per-bracket. */
type ByAge = number | readonly [number, number, number, number];

function at(value: ByAge, bracket: Bracket): number {
  return typeof value === "number" ? value : value[bracket];
}

interface ReferenceRow {
  /** RDA (or AI where no RDA exists). Absent for ceiling-only sodium. */
  min?: { male: ByAge; female: ByAge };
  /** UL / ceiling. Constant across adult brackets for everything we carry. */
  max?: number;
}

const REFERENCE: Partial<Record<NutrientKey, ReferenceRow>> = {
  vitamin_a_mcg: { min: { male: 900, female: 700 }, max: 3000 },
  vitamin_c_mg: { min: { male: 90, female: 75 } },
  vitamin_d_mcg: { min: { male: [15, 15, 15, 20], female: [15, 15, 15, 20] }, max: 100 },
  vitamin_e_mg: { min: { male: 15, female: 15 }, max: 1000 },
  vitamin_k_mcg: { min: { male: 120, female: 90 } },
  thiamin_mg: { min: { male: 1.2, female: 1.1 } },
  riboflavin_mg: { min: { male: 1.3, female: 1.1 } },
  niacin_mg: { min: { male: 16, female: 14 } },
  b6_mg: { min: { male: [1.3, 1.3, 1.7, 1.7], female: [1.3, 1.3, 1.5, 1.5] } },
  folate_mcg: { min: { male: 400, female: 400 } },
  b12_mcg: { min: { male: 2.4, female: 2.4 } },
  calcium_mg: {
    min: { male: [1000, 1000, 1000, 1200], female: [1000, 1000, 1200, 1200] },
  },
  iron_mg: { min: { male: 8, female: [18, 18, 8, 8] }, max: 45 },
  magnesium_mg: {
    min: { male: [400, 420, 420, 420], female: [310, 320, 320, 320] },
  },
  phosphorus_mg: { min: { male: 700, female: 700 } },
  potassium_mg: { min: { male: 3400, female: 2600 } },
  sodium_mg: { max: 2300 },
  zinc_mg: { min: { male: 11, female: 8 }, max: 40 },
  copper_mg: { min: { male: 0.9, female: 0.9 } },
  selenium_mcg: { min: { male: 55, female: 55 }, max: 400 },
  manganese_mg: { min: { male: 2.3, female: 1.8 } },
  omega3_g: { min: { male: 1.6, female: 1.1 } },
};

/** Nutrients with a reference target — the override-able key set. */
export const TRACKED_MICRO_KEYS = Object.keys(REFERENCE) as NutrientKey[];

/** RDA/AI targets for this age + sex. Sodium stays max-only. */
export function referenceMicroTargets(age: number, sex: Sex): MicroTargets {
  const bracket = bracketFor(age);
  const targets: MicroTargets = {};
  for (const key of TRACKED_MICRO_KEYS) {
    const row = REFERENCE[key]!;
    targets[key] = {
      ...(row.min !== undefined && { min: at(row.min[sex], bracket) }),
      ...(row.max !== undefined && { max: row.max }),
    };
  }
  return targets;
}
