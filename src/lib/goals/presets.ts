// "Looksmaxx" goal presets (SPEC.md §7). A preset is data: which micros the
// dashboard emphasizes + small target adjustments. Adjustments can only RAISE
// a min (minAtLeast) or LOWER a ceiling (maxAtMost) within healthy bounds —
// they can never push a min above upper guidance, never relax a UL, and never
// give sodium a min. Food-first: no megadosing, no restriction (§1, §10).

import type { NutrientKey } from "@/lib/food/types";
import type {
  MicroTarget,
  MicroTargets,
  PresetId,
  RatioTarget,
  SoftCeiling,
} from "./types";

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
  /** Ratio targets surfaced in the focus strip — NOT scored (§12). */
  ratios?: RatioTarget[];
  /** Soft advisory ceilings surfaced in the focus strip — NOT scored (§12). */
  softCeilings?: SoftCeiling[];
  /** Behavior notes the dashboard surfaces (e.g. debloat's hydration prompt). */
  surfaces: string[];
}

export const PRESETS: GoalPreset[] = [
  {
    id: "skin",
    name: "Skin health",
    description:
      "Surfaces the skin nutrients first — vitamins A, C, E, D, zinc, selenium, omega-3. Most have upper limits, so the aim is hitting the RDA (not pushing high); only safe vitamin C and omega-3 get nudged up.",
    emphasize: [
      "vitamin_a_mcg",
      "vitamin_c_mg",
      "vitamin_e_mg",
      "vitamin_d_mcg",
      "zinc_mg",
      "selenium_mcg",
      "omega3_g",
    ],
    // Only the safe water-soluble / no-UL nutrients get raised; A/E/zinc/Se are
    // emphasis-only (more isn't better, and excess zinc blocks copper/iron).
    adjust: {
      vitamin_c_mg: { minAtLeast: 120 }, // water-soluble, collagen cofactor
      omega3_g: { minAtLeast: 2 }, // strongest dietary barrier/wrinkle evidence
    },
    surfaces: [
      "Keep protein at target — collagen synthesis needs vitamin C plus protein.",
      "Hit the RDA for A/E/zinc/selenium; don't exceed their upper limits — more isn't better.",
      "Timeline: skin elasticity and barrier changes take weeks to months.",
    ],
  },
  {
    id: "debloat",
    name: "Debloat",
    description:
      "Raises potassium toward 3,500 mg, tightens the sodium ceiling to 2,000 mg, and targets a potassium:sodium ratio of at least 1.5 — the lever with the fastest effect on fluid retention.",
    emphasize: ["potassium_mg", "magnesium_mg", "sodium_mg", "fiber_g"],
    adjust: {
      potassium_mg: { minAtLeast: 3500 }, // WHO guidance; only ever raises the AI
      sodium_mg: { maxAtMost: 2000 }, // WHO <2,000 / AHA ideal — ceiling, not a min
      fiber_g: { minAtLeast: 28 },
    },
    ratios: [
      {
        id: "k_na",
        numerator: "potassium_mg",
        denominator: "sodium_mg",
        min: 1.5, // ~3,500 mg K : ~2,000 mg Na
        label: "K:Na",
      },
    ],
    surfaces: [
      "Aim for potassium ≥ 1.5× sodium by mass.",
      "Hydration target ≈ 2.5–3 L water/day — adequate water reduces retention.",
      "Don't crash sodium below ~1,500 mg; very low sodium can worsen retention.",
      "Timeline: debloat effects show in days.",
    ],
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
  {
    id: "clearSkin",
    name: "Clear skin",
    description:
      "Targets fewer breakouts: ensures zinc hits the RDA (best-supported acne lever) and softly flags high-sugar days. Dairy is intentionally not targeted — the evidence is too mixed.",
    emphasize: ["zinc_mg"], // ensure RDA met — emphasis only, no min raise
    adjust: {},
    softCeilings: [
      {
        key: "sugar_g",
        soft: 50,
        unit: "g",
        // Soft, not a hard rule: total sugar is an imperfect proxy (it counts
        // whole-food sugars too), so this advises rather than penalizes (§12).
        note: "High total sugar today — note this counts whole-food sugars too, so it's a rough proxy for glycemic load, not a hard limit.",
      },
    ],
    surfaces: ["Timeline: breakout changes typically take weeks."],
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

/** Ratio targets across the active presets (focus strip — not scored). */
export function activeRatioTargets(active: PresetId[]): RatioTarget[] {
  return active.flatMap((id) => presetById(id).ratios ?? []);
}

/** Soft advisory ceilings across the active presets (focus strip — not scored). */
export function activeSoftCeilings(active: PresetId[]): SoftCeiling[] {
  return active.flatMap((id) => presetById(id).softCeilings ?? []);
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
