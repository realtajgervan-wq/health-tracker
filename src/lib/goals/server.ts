// Server-side helpers for the /api/goals and /api/profile route handlers.

import { prisma } from "@/lib/db";
import { latestWeightKg } from "@/lib/biometrics/server";
import type { NutrientKey } from "@/lib/food/types";
import type { Prisma } from "@/generated/prisma/client";
import { DEFAULT_MACRO_TARGETS, DEFAULT_MICRO_TARGETS } from "./defaults";
import type { GoalPatch } from "./parse";
import { resolveMicroTargets } from "./resolve";
import { evidenceBasedProtein } from "./suggest";
import {
  isPresetId,
  type GoalDTO,
  type MacroTargets,
  type MicroTargets,
  type ProfileDTO,
} from "./types";

/** Order-insensitive deep equality on {min?, max?} maps. */
function sameTargets(a: MicroTargets, b: MicroTargets): boolean {
  const keys = Object.keys(a) as NutrientKey[];
  if (keys.length !== Object.keys(b).length) return false;
  return keys.every(
    (key) => a[key]?.min === b[key]?.min && a[key]?.max === b[key]?.max,
  );
}

/**
 * Read the user's Goal row resolved against the profile and active
 * presets. Phase 3 seeded microTargets with a full generic-adult snapshot;
 * Phase 4 reinterprets the column as SPARSE USER OVERRIDES, so a row still
 * holding exactly that snapshot is converted to "no overrides" once. Upsert
 * (not create-on-miss) so concurrent first requests can't race into a unique
 * violation on user_id.
 */
export async function getOrCreateGoal(userId: string): Promise<GoalDTO> {
  const [row, profile, weightKg] = await Promise.all([
    prisma.goal.upsert({
      where: { userId },
      update: {},
      create: {
        userId,
        macroTargets: DEFAULT_MACRO_TARGETS as unknown as Prisma.InputJsonValue,
        microTargets: {},
      },
    }),
    prisma.userProfile.findUnique({ where: { id: userId } }),
    latestWeightKg(userId),
  ]);

  let overrides = row.microTargets as unknown as MicroTargets;
  if (sameTargets(overrides, DEFAULT_MICRO_TARGETS)) {
    overrides = {};
    await prisma.goal.update({
      where: { userId },
      data: { microTargets: {} },
    });
  }

  const activePresets = (row.activePresets as unknown[]).filter(isPresetId);
  const { defaults, effective } = resolveMicroTargets({
    profile: profile && { age: profile.age, sex: profile.sex },
    overrides,
    activePresets,
  });

  // Floor the protein target up to the evidence-based minimum for training modes
  // (cut / lean_bulk), so protein is right before the first adaptive suggestion
  // fires. Floors the default; a higher explicit value always wins. Needs a
  // logged bodyweight; left as-is until one exists.
  const macroTargets = row.macroTargets as unknown as MacroTargets;
  const trainingMode = row.mode === "cut" || row.mode === "lean_bulk";
  const resolvedMacros =
    trainingMode && weightKg !== null
      ? {
          ...macroTargets,
          protein_g: evidenceBasedProtein(weightKg, macroTargets.protein_g, profile?.heightCm),
        }
      : macroTargets;

  return {
    macroTargets: resolvedMacros,
    microTargets: effective,
    microDefaults: defaults,
    microOverrides: overrides,
    activePresets,
    weightTargetKg: row.weightTargetKg,
    mode: row.mode,
    targetRate: row.targetRate,
  };
}

/** Apply a validated patch and return the freshly resolved goal. */
export async function updateGoal(userId: string, patch: GoalPatch): Promise<GoalDTO> {
  await getOrCreateGoal(userId); // ensures the row exists + legacy seed is converted

  await prisma.goal.update({
    where: { userId },
    data: {
      ...(patch.macroTargets && {
        macroTargets: patch.macroTargets as unknown as Prisma.InputJsonValue,
      }),
      ...(patch.microOverrides && {
        microTargets: patch.microOverrides as unknown as Prisma.InputJsonValue,
      }),
      ...(patch.activePresets && { activePresets: patch.activePresets }),
      ...(patch.weightTargetKg !== undefined && {
        weightTargetKg: patch.weightTargetKg,
      }),
      ...(patch.mode !== undefined && { mode: patch.mode }),
      ...(patch.targetRate !== undefined && { targetRate: patch.targetRate }),
    },
  });

  return getOrCreateGoal(userId);
}

export async function getProfile(userId: string): Promise<ProfileDTO | null> {
  const row = await prisma.userProfile.findUnique({ where: { id: userId } });
  if (!row) return null;
  return {
    age: row.age,
    sex: row.sex,
    heightCm: row.heightCm,
    activityLevel: row.activityLevel,
    units: row.units,
  };
}

export async function saveProfile(userId: string, profile: ProfileDTO): Promise<ProfileDTO> {
  await prisma.userProfile.upsert({
    where: { id: userId },
    update: profile,
    create: { id: userId, ...profile },
  });
  return profile;
}
