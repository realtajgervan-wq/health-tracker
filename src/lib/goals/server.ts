// Server-side helpers for the /api/goals route handler.

import { prisma } from "@/lib/db";
import type { Prisma } from "@/generated/prisma/client";
import { DEFAULT_MACRO_TARGETS, DEFAULT_MICRO_TARGETS } from "./defaults";
import type { GoalDTO, MacroTargets, MicroTargets } from "./types";

/**
 * Read the single-user Goal row, seeding the Phase 3 defaults on first
 * request. Upsert (not create-on-miss) so concurrent first requests can't
 * race into a unique violation on user_id.
 */
export async function getOrCreateGoal(): Promise<GoalDTO> {
  const row = await prisma.goal.upsert({
    where: { userId: "local" },
    update: {},
    create: {
      userId: "local",
      macroTargets: DEFAULT_MACRO_TARGETS as unknown as Prisma.InputJsonValue,
      microTargets: DEFAULT_MICRO_TARGETS as unknown as Prisma.InputJsonValue,
    },
  });

  return {
    macroTargets: row.macroTargets as unknown as MacroTargets,
    microTargets: row.microTargets as unknown as MicroTargets,
  };
}
