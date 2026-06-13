// Generic-adult fallback targets, used until a UserProfile exists (and as the
// values the Phase 3 seed wrote). Phase 4 derives micro targets from the RDA
// tables by age/sex; this fallback is the male 19–30 column, which is exactly
// what Phase 3 seeded (asserted by rda.test.ts — server.ts relies on the match
// to recognize and convert legacy seeded rows).

import { referenceMicroTargets } from "./rda";
import type { MacroTargets, MicroTargets } from "./types";

// ~2,200 kcal generic-adult day; 140p/250c/73f ≈ 2,217 kcal by Atwater.
export const DEFAULT_MACRO_TARGETS: MacroTargets = {
  kcal: 2200,
  protein_g: 140,
  carbs_g: 250,
  fat_g: 73,
};

export const DEFAULT_MICRO_TARGETS: MicroTargets = referenceMicroTargets(
  30,
  "male",
);
