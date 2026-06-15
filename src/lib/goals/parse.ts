// Body validation for the /api/goals and /api/profile route handlers.
// Pure (no prisma) so it unit-tests without a database, mirroring
// parseCustomFoodInput in lib/food/custom.ts.

import type { NutrientKey } from "@/lib/food/types";
import { TRACKED_MICRO_KEYS } from "./rda";
import {
  isPresetId,
  type ActivityLevel,
  type GoalMode,
  type MacroTargets,
  type MicroTarget,
  type MicroTargets,
  type PresetId,
  type ProfileDTO,
  type Sex,
  type UnitsPref,
} from "./types";

const GOAL_MODES: GoalMode[] = ["cut", "maintain", "lean_bulk"];

/** Outer sanity ceiling for targetRate (%bodyweight/week). The healthy-range
 *  clamp + warning lives in the coach; this only bounces clearly-bad input. */
const MAX_TARGET_RATE_PCT = 5;

/** Keys a user override may target: every RDA-tracked micro plus fiber
 *  (which the debloat preset gives a target). */
export const OVERRIDABLE_KEYS: NutrientKey[] = [
  ...TRACKED_MICRO_KEYS,
  "fiber_g",
];

const MACRO_KEYS = ["kcal", "protein_g", "carbs_g", "fat_g"] as const;

export interface GoalPatch {
  macroTargets?: MacroTargets;
  microOverrides?: MicroTargets;
  activePresets?: PresetId[];
  /** A positive kg target, or null to clear the goal line. */
  weightTargetKg?: number | null;
  /** Adaptive-coaching goal mode (§13 Part B). */
  mode?: GoalMode;
  /** Target rate (cut %/wk, lean_bulk lb/wk); null to clear. The algorithm
   *  clamps it to a healthy range + warns — the API only checks it's positive. */
  targetRate?: number | null;
}

function isPositiveNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value > 0;
}

export function parseGoalPatch(
  body: unknown,
): { patch: GoalPatch } | { error: string } {
  const raw = (body ?? {}) as Record<string, unknown>;
  const patch: GoalPatch = {};

  if (raw.macroTargets !== undefined) {
    const macros = (raw.macroTargets ?? {}) as Record<string, unknown>;
    for (const key of MACRO_KEYS) {
      if (!isPositiveNumber(macros[key])) {
        return { error: `macroTargets.${key} must be a positive number` };
      }
    }
    patch.macroTargets = {
      kcal: macros.kcal as number,
      protein_g: macros.protein_g as number,
      carbs_g: macros.carbs_g as number,
      fat_g: macros.fat_g as number,
    };
  }

  if (raw.microOverrides !== undefined) {
    const overrides: MicroTargets = {};
    for (const [key, value] of Object.entries(
      (raw.microOverrides ?? {}) as Record<string, unknown>,
    )) {
      if (!OVERRIDABLE_KEYS.includes(key as NutrientKey)) {
        return { error: `${key} is not an overridable nutrient` };
      }
      const target = (value ?? {}) as Record<string, unknown>;
      const parsed: MicroTarget = {};
      if (target.min !== undefined) {
        if (!isPositiveNumber(target.min)) {
          return { error: `${key}.min must be a positive number` };
        }
        parsed.min = target.min;
      }
      if (target.max !== undefined) {
        if (!isPositiveNumber(target.max)) {
          return { error: `${key}.max must be a positive number` };
        }
        parsed.max = target.max;
      }
      if (parsed.min === undefined && parsed.max === undefined) {
        return { error: `${key} override needs a min or max` };
      }
      if (parsed.min !== undefined && parsed.max !== undefined && parsed.min > parsed.max) {
        return { error: `${key}.min must not exceed ${key}.max` };
      }
      if (key === "sodium_mg" && parsed.min !== undefined) {
        return { error: "sodium is a ceiling — it takes a max, never a min" };
      }
      overrides[key as NutrientKey] = parsed;
    }
    patch.microOverrides = overrides;
  }

  if (raw.activePresets !== undefined) {
    if (!Array.isArray(raw.activePresets)) {
      return { error: "activePresets must be an array of preset ids" };
    }
    const presets: PresetId[] = [];
    for (const id of raw.activePresets) {
      if (!isPresetId(id)) return { error: `unknown preset: ${String(id)}` };
      if (!presets.includes(id)) presets.push(id);
    }
    patch.activePresets = presets;
  }

  if (raw.weightTargetKg !== undefined) {
    if (raw.weightTargetKg === null) {
      patch.weightTargetKg = null; // clear the goal line
    } else if (!isPositiveNumber(raw.weightTargetKg)) {
      return { error: "weightTargetKg must be a positive number or null" };
    } else {
      patch.weightTargetKg = raw.weightTargetKg;
    }
  }

  if (raw.mode !== undefined) {
    if (!GOAL_MODES.includes(raw.mode as GoalMode)) {
      return { error: "mode must be 'cut', 'maintain', or 'lean_bulk'" };
    }
    patch.mode = raw.mode as GoalMode;
  }

  if (raw.targetRate !== undefined) {
    if (raw.targetRate === null) {
      patch.targetRate = null; // clear the rate
    } else if (!isPositiveNumber(raw.targetRate)) {
      return { error: "targetRate must be a positive number or null" };
    } else if (raw.targetRate > MAX_TARGET_RATE_PCT) {
      return { error: `targetRate must be ${MAX_TARGET_RATE_PCT}%/week or less` };
    } else {
      patch.targetRate = raw.targetRate;
    }
  }

  return { patch };
}

const SEXES: Sex[] = ["male", "female"];
const ACTIVITY_LEVELS: ActivityLevel[] = [
  "sedentary",
  "light",
  "moderate",
  "active",
  "very_active",
];
const UNITS: UnitsPref[] = ["metric", "imperial"];

export function parseProfileInput(
  body: unknown,
): { profile: ProfileDTO } | { error: string } {
  const raw = (body ?? {}) as Record<string, unknown>;

  const age = raw.age;
  if (typeof age !== "number" || !Number.isInteger(age) || age < 13 || age > 120) {
    return { error: "age must be a whole number between 13 and 120" };
  }

  if (!SEXES.includes(raw.sex as Sex)) {
    return { error: "sex must be 'male' or 'female'" };
  }

  const heightCm = raw.heightCm;
  if (
    typeof heightCm !== "number" ||
    !Number.isFinite(heightCm) ||
    heightCm < 100 ||
    heightCm > 250
  ) {
    return { error: "heightCm must be between 100 and 250" };
  }

  if (!ACTIVITY_LEVELS.includes(raw.activityLevel as ActivityLevel)) {
    return { error: "activityLevel is invalid" };
  }

  if (!UNITS.includes(raw.units as UnitsPref)) {
    return { error: "units must be 'metric' or 'imperial'" };
  }

  return {
    profile: {
      age,
      sex: raw.sex as Sex,
      heightCm,
      activityLevel: raw.activityLevel as ActivityLevel,
      units: raw.units as UnitsPref,
    },
  };
}
