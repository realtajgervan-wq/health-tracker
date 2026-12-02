// Quiet log feedback (DESIGN-v2 §Reward moments item 1): what one entry adds
// to the day, from the food's per-100g profile × grams.

import { scaleProfile } from "@/lib/food/scale";
import type { FeedbackEvent } from "@/components/motion/RewardProvider";
import type { LogEntryDTO } from "@/lib/log/types";

export function entryDelta(entry: LogEntryDTO): FeedbackEvent["delta"] {
  const n = scaleProfile(entry.food.per100g, entry.gramsConsumed);
  const delta: FeedbackEvent["delta"] = {};
  if (n.energy_kcal !== null) delta.kcal = n.energy_kcal;
  if (n.protein_g !== null) delta.protein = n.protein_g;
  if (n.carbs_g !== null) delta.carbs = n.carbs_g;
  if (n.fat_g !== null) delta.fat = n.fat_g;
  return delta;
}

export const MEAL_WORD: Record<LogEntryDTO["meal"], string> = {
  breakfast: "breakfast",
  lunch: "lunch",
  dinner: "dinner",
  snack: "snacks",
};
