// Macro suggestion from profile + body weight (Phase 4: "optionally suggest
// from profile + activity"). Mifflin-St Jeor BMR × activity factor → kcal at
// maintenance; split as 1.6 g/kg protein, 30% of kcal from fat, remainder
// carbs. A suggestion, never applied without the user accepting it. Adaptive
// TDEE is explicitly v2 (SPEC.md §10).

import type { ActivityLevel, MacroTargets, ProfileDTO, Sex } from "./types";

export const ACTIVITY_FACTORS: Record<ActivityLevel, number> = {
  sedentary: 1.2,
  light: 1.375,
  moderate: 1.55,
  active: 1.725,
  very_active: 1.9,
};

const PROTEIN_G_PER_KG = 1.6;
const FAT_KCAL_SHARE = 0.3;

/**
 * Evidence-based protein band for training goals (cut / lean_bulk): ~1.6 g/kg is
 * the muscle-preservation/building minimum, ~2.2 g/kg the practical upper end.
 */
export const PROTEIN_FLOOR_G_PER_KG = 1.6;
export const PROTEIN_CAP_G_PER_KG = 2.2;

/**
 * Floor a protein target up to the evidence-based minimum (~1.6 g/kg) for the
 * given bodyweight, NEVER lowering a higher (explicit) value — the 2.2 g/kg cap
 * only bounds the derived floor, it must not reduce protein the user set higher.
 * Used both at goal derivation (floor the default) and in the adaptive coach
 * (keep an evidence-based protein), so the rule lives in one place.
 */
export function evidenceBasedProtein(
  weightKg: number,
  currentProteinG: number,
  heightCm?: number | null,
): number {
  const floor = Math.round(
    Math.min(PROTEIN_FLOOR_G_PER_KG, PROTEIN_CAP_G_PER_KG) *
      proteinFloorWeightKg(weightKg, heightCm),
  );
  return Math.max(currentProteinG, floor);
}

/**
 * The bodyweight the protein floor is sized on. With a BMI of 30 or more
 * (height known), the weight at BMI 27 instead, so the floor tracks lean
 * mass rather than total weight. Shared by the planner, the goal read and
 * the adaptive coach, so they always agree.
 */
export function proteinFloorWeightKg(weightKg: number, heightCm?: number | null): number {
  if (!heightCm) return weightKg;
  const m2 = (heightCm / 100) ** 2;
  return weightKg / m2 >= 30 ? Math.min(weightKg, 27 * m2) : weightKg;
}

export function mifflinStJeor(input: {
  sex: Sex;
  age: number;
  heightCm: number;
  weightKg: number;
}): number {
  const { sex, age, heightCm, weightKg } = input;
  return (
    10 * weightKg + 6.25 * heightCm - 5 * age + (sex === "male" ? 5 : -161)
  );
}

export interface MacroSuggestion extends MacroTargets {
  bmr: number;
  tdee: number;
}

export function suggestMacros(
  profile: Pick<ProfileDTO, "age" | "sex" | "heightCm" | "activityLevel">,
  weightKg: number,
): MacroSuggestion {
  const bmr = mifflinStJeor({ ...profile, weightKg });
  const tdee = bmr * ACTIVITY_FACTORS[profile.activityLevel];

  const kcal = Math.round(tdee);
  const protein_g = Math.round(PROTEIN_G_PER_KG * weightKg);
  const fat_g = Math.round((FAT_KCAL_SHARE * kcal) / 9);
  const carbs_g = Math.max(
    0,
    Math.round((kcal - protein_g * 4 - fat_g * 9) / 4),
  );

  return { kcal, protein_g, carbs_g, fat_g, bmr, tdee };
}
