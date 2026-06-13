// Effective micronutrient targets (Phase 4). Resolution order is fixed:
//
//   1. RDA/AI defaults selected by the profile's age + sex (generic-adult
//      fallback when no profile exists yet)
//   2. active preset adjustments — but ONLY on nutrients the user hasn't
//      explicitly overridden
//   3. user overrides LAST: an overridden nutrient takes { ...rdaBase,
//      ...override } and presets never touch it
//
// Locked in by resolve.test.ts — don't reorder without updating the spec
// of record there.

import type { NutrientKey } from "@/lib/food/types";
import { DEFAULT_MICRO_TARGETS } from "./defaults";
import { applyPresets } from "./presets";
import { referenceMicroTargets } from "./rda";
import type { MicroTargets, PresetId, Sex } from "./types";

export interface ResolvedMicroTargets {
  /** Step 1+2 ignoring overrides — what a nutrient resets to. */
  defaults: MicroTargets;
  /** Full resolution — what the dashboard scores against. */
  effective: MicroTargets;
}

export function resolveMicroTargets(opts: {
  profile: { age: number; sex: Sex } | null;
  overrides: MicroTargets;
  activePresets: PresetId[];
}): ResolvedMicroTargets {
  const base = opts.profile
    ? referenceMicroTargets(opts.profile.age, opts.profile.sex)
    : DEFAULT_MICRO_TARGETS;

  const defaults = applyPresets(base, opts.activePresets);

  // Overrides merge per-field onto the RDA base (not the preset-adjusted
  // value): overriding iron's min keeps its UL, but no preset nudge applies
  // to a nutrient the user has deliberately set.
  const effective: MicroTargets = { ...defaults };
  for (const key of Object.keys(opts.overrides) as NutrientKey[]) {
    effective[key] = { ...base[key], ...opts.overrides[key] };
  }

  return { defaults, effective };
}
