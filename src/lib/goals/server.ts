// Server-side helpers for the /api/goals and /api/profile route handlers.

import { prisma } from "@/lib/db";
import type { NutrientKey } from "@/lib/food/types";
import type { Prisma } from "@/generated/prisma/client";
import { DEFAULT_MACRO_TARGETS, DEFAULT_MICRO_TARGETS } from "./defaults";
import type { GoalPatch } from "./parse";
import { resolveMicroTargets } from "./resolve";
import {
  isPresetId,
  type GoalDTO,
  type MacroTargets,
  type MicroTargets,
  type ProfileDTO,
} from "./types";

const USER_ID = "local";

/** Order-insensitive deep equality on {min?, max?} maps. */
function sameTargets(a: MicroTargets, b: MicroTargets): boolean {
  const keys = Object.keys(a) as NutrientKey[];
  if (keys.length !== Object.keys(b).length) return false;
  return keys.every(
    (key) => a[key]?.min === b[key]?.min && a[key]?.max === b[key]?.max,
  );
}

/**
 * Read the single-user Goal row resolved against the profile and active
 * presets. Phase 3 seeded microTargets with a full generic-adult snapshot;
 * Phase 4 reinterprets the column as SPARSE USER OVERRIDES, so a row still
 * holding exactly that snapshot is converted to "no overrides" once. Upsert
 * (not create-on-miss) so concurrent first requests can't race into a unique
 * violation on user_id.
 */
export async function getOrCreateGoal(): Promise<GoalDTO> {
  const [row, profile] = await Promise.all([
    prisma.goal.upsert({
      where: { userId: USER_ID },
      update: {},
      create: {
        userId: USER_ID,
        macroTargets: DEFAULT_MACRO_TARGETS as unknown as Prisma.InputJsonValue,
        microTargets: {},
      },
    }),
    prisma.userProfile.findUnique({ where: { id: USER_ID } }),
  ]);

  let overrides = row.microTargets as unknown as MicroTargets;
  if (sameTargets(overrides, DEFAULT_MICRO_TARGETS)) {
    overrides = {};
    await prisma.goal.update({
      where: { userId: USER_ID },
      data: { microTargets: {} },
    });
  }

  const activePresets = (row.activePresets as unknown[]).filter(isPresetId);
  const { defaults, effective } = resolveMicroTargets({
    profile: profile && { age: profile.age, sex: profile.sex },
    overrides,
    activePresets,
  });

  return {
    macroTargets: row.macroTargets as unknown as MacroTargets,
    microTargets: effective,
    microDefaults: defaults,
    microOverrides: overrides,
    activePresets,
    weightTargetKg: row.weightTargetKg,
  };
}

/** Apply a validated patch and return the freshly resolved goal. */
export async function updateGoal(patch: GoalPatch): Promise<GoalDTO> {
  await getOrCreateGoal(); // ensures the row exists + legacy seed is converted

  await prisma.goal.update({
    where: { userId: USER_ID },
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
    },
  });

  return getOrCreateGoal();
}

export async function getProfile(): Promise<ProfileDTO | null> {
  const row = await prisma.userProfile.findUnique({ where: { id: USER_ID } });
  if (!row) return null;
  return {
    age: row.age,
    sex: row.sex,
    heightCm: row.heightCm,
    activityLevel: row.activityLevel,
    units: row.units,
  };
}

export async function saveProfile(profile: ProfileDTO): Promise<ProfileDTO> {
  await prisma.userProfile.upsert({
    where: { id: USER_ID },
    update: profile,
    create: { id: USER_ID, ...profile },
  });
  return profile;
}
