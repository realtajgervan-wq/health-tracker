// Quick-add foods in the database: one private food per quick add (see
// quick.ts). Every query is scoped to the owner.

import { randomUUID } from "node:crypto";
import { prisma } from "@/lib/db";
import type { Prisma } from "@/generated/prisma/client";
import { quickFood, type QuickValues } from "./quick";

type Tx = Prisma.TransactionClient | typeof prisma;

/** Create the hidden food for a quick add; returns its id. */
export async function createQuickFood(tx: Tx, userId: string, values: QuickValues): Promise<string> {
  const food = quickFood(values, randomUUID());
  const p = food.per100g;
  const row = await tx.food.create({
    data: {
      source: "quick",
      sourceId: food.sourceId,
      ownerId: userId,
      name: food.name,
      brand: null,
      servingOptions: [] as unknown as Prisma.InputJsonValue,
      defaultServingG: food.defaultServingG,
      per100g: {
        create: { ...p, energy_kcal: p.energy_kcal!, protein_g: p.protein_g!, carbs_g: p.carbs_g!, fat_g: p.fat_g! },
      },
    },
    select: { id: true },
  });
  return row.id;
}

/** Delete a user's quick-add food once no entry uses it (copies share one). */
export async function dropQuickFoodIfUnused(tx: Tx, userId: string, foodId: string): Promise<void> {
  const food = await tx.food.findFirst({
    where: { id: foodId, ownerId: userId, source: "quick" },
    select: { id: true },
  });
  if (!food) return;
  const uses = await tx.logEntry.count({ where: { foodId } });
  if (uses === 0) await tx.food.delete({ where: { id: foodId } });
}
