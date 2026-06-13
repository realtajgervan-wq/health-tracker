// "Looksmaxx" goal presets (SPEC.md §7). A preset is data: which micros the
// dashboard emphasizes + small target adjustments. Adjustments can only RAISE
// a min (minAtLeast) or LOWER a ceiling (maxAtMost) within healthy bounds —
// they can never push a min above upper guidance, never relax a UL, and never
// give sodium a min. Food-first: no megadosing, no restriction (§1, §10).

import type { NutrientKey } from "@/lib/food/types";
import type { MicroTarget, MicroTargets, PresetId } from "./types";

interface PresetAdjustment {
  /** Raise the min to this value if the reference min is lower. */
  minAtLeast?: number;
  /** Lower the max/ceiling to this value if the reference max is higher. */
  maxAtMost?: number;
}

export interface GoalPreset {
  id: PresetId;
  name: string;
  description: string;
  /** Micros the dashboard sorts/marks first while this preset is active. */
  emphasize: NutrientKey[];
  /** Target nudges, applied only to nutrients without a user override. */
  adjust: Partial<Record<NutrientKey, PresetAdjustment>>;
  /** Behavior notes the dashboard surfaces (e.g. debloat's hydration prompt). */
  surfaces: string[];
}

export const PRESETS: GoalPreset[] = [
  {
    id: "skin",
    name: "Skin health",
    description:
      "Emphasizes vitamins A, C, E, D, zinc, selenium and omega-3 — collagen synthesis leans on vitamin C plus adequate protein.",
    emphasize: [
      "vitamin_a_mcg",
      "vitamin_c_mg",
      "vitamin_e_mg",
      "vitamin_d_mcg",
      "zinc_mg",
      "selenium_mcg",
      "omega3_g",
    ],
    // Modest food-range nudges, far below upper guidance.
    adjust: {
      vitamin_c_mg: { minAtLeast: 120 },
      omega3_g: { minAtLeast: 2 },
    },
    surfaces: ["Keep protein at target — collagen synthesis needs both."],
  },
  {
    id: "debloat",
    name: "Debloat",
    description:
      "Emphasizes potassium and magnesium adequacy, tightens the sodium ceiling to 2,000 mg, and adds a fiber target. Hydration matters as much as the micros.",
    emphasize: ["potassium_mg", "magnesium_mg", "sodium_mg", "fiber_g"],
    adjust: {
      sodium_mg: { maxAtMost: 2000 }, // AHA ideal-limit guidance, not restriction
      fiber_g: { minAtLeast: 28 },
    },
    surfaces: ["Drink water steadily through the day."],
  },
  {
    id: "general",
    name: "General wellbeing",
    description:
      "Complete profile: every tracked micro weighted evenly toward its reference min. No nudges, no emphasis — the balanced baseline.",
    emphasize: [],
    adjust: {},
    surfaces: [],
  },
];

export function presetById(id: PresetId): GoalPreset {
  return PRESETS.find((p) => p.id === id)!;
}

/** Ordered union of emphasized keys across the active presets. */
export function emphasizedKeys(active: PresetId[]): NutrientKey[] {
  const keys: NutrientKey[] = [];
  for (const id of active) {
    for (const key of presetById(id).emphasize) {
      if (!keys.includes(key)) keys.push(key);
    }
  }
  return keys;
}

/** Behavior notes from the active presets, for the dashboard to surface. */
export function presetSurfaces(active: PresetId[]): string[] {
  return active.flatMap((id) => presetById(id).surfaces);
}

/**
 * Apply the active presets' adjustments to a base target set. Keys in
 * `skipKeys` (user-overridden nutrients) are left untouched — an explicit
 * override always wins over a preset. Adjustments are clamped so min never
 * exceeds max: a raised min stops at the ceiling, a lowered ceiling stops at
 * the min.
 */
export function applyPresets(
  base: MicroTargets,
  active: PresetId[],
  skipKeys: ReadonlySet<NutrientKey> = new Set(),
): MicroTargets {
  const result: MicroTargets = { ...base };

  for (const id of active) {
    for (const [key, adjustment] of Object.entries(presetById(id).adjust) as [
      NutrientKey,
      PresetAdjustment,
    ][]) {
      if (skipKeys.has(key)) continue;

      const target: MicroTarget = { ...result[key] };
      if (adjustment.minAtLeast !== undefined) {
        let min = Math.max(target.min ?? 0, adjustment.minAtLeast);
        if (target.max !== undefined) min = Math.min(min, target.max);
        target.min = min;
      }
      if (adjustment.maxAtMost !== undefined) {
        let max = Math.min(target.max ?? Infinity, adjustment.maxAtMost);
        if (target.min !== undefined) max = Math.max(max, target.min);
        target.max = max;
      }
      result[key] = target;
    }
  }

  return result;
}
