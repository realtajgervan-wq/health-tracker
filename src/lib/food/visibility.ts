// Which foods a user may see or log: the shared nutrient cache (USDA / Open
// Food Facts, no owner) plus their own custom foods. Another user's custom
// food is invisible: it behaves as if it doesn't exist.
import type { Prisma } from "@/generated/prisma/client";

export function visibleFoodWhere(userId: string): Prisma.FoodWhereInput {
  return { OR: [{ ownerId: null }, { ownerId: userId }] };
}
