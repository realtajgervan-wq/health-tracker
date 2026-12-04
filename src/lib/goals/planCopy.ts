// Words for the goal planner's explainer cards. Pure, so they're tested
// against the guardrails: honest trade-offs, no shame or loss framing, no
// promises about looks, weight treated as a neutral number.

import { fmt } from "@/components/log/format";
import { paceBand, PACE, type GoalType, type LiftFreq, type Plan, FAT_FLOOR_G_PER_KG } from "./plan";

export interface Card {
  title: string;
  body: string;
}

const LIFT_WORDS: Record<LiftFreq, string> = {
  none: "",
  "1-2": "once or twice a week",
  "3-4": "three or four times a week",
  "5+": "five or more times a week",
};

const PACE_COPY: Record<"lose" | "gain", Record<"slow" | "moderate" | "fast", Card>> = {
  lose: {
    slow: {
      title: "Slow and steady",
      body: "The easiest pace to keep up. Hunger stays manageable, training feels normal, and you keep more muscle. It takes longer to get there.",
    },
    moderate: {
      title: "A steady middle ground",
      body: "A clear change over a few weeks without feeling like a fight. A good default for most people.",
    },
    fast: {
      title: "Quicker, with trade-offs",
      body: "You'll get there sooner, but hunger, energy and training usually take a hit, and more muscle is at risk. Keep protein high and keep lifting if you can.",
    },
  },
  gain: {
    slow: {
      title: "Lean and patient",
      body: "If you're training, most of the gain can be muscle. The scale moves slowly, so judge it over months, not weeks.",
    },
    moderate: {
      title: "Steady building",
      body: "Enough extra to support progress in the gym, with some fat gained alongside muscle. A good default if you lift regularly.",
    },
    fast: {
      title: "Faster, with more fat",
      body: "You'll gain quicker, but a bigger share of it will be fat rather than muscle. Muscle can only be built so fast.",
    },
  },
};

export function paceCard(goal: GoalType, pacePct: number): Card | null {
  if (goal === "maintain") return null;
  return PACE_COPY[goal][paceBand(goal, pacePct)];
}

export function capNote(goal: GoalType): string | null {
  if (goal === "lose") {
    return `Capped at ${PACE.lose.max}% of your bodyweight a week. Faster than that tends to cost muscle and energy.`;
  }
  if (goal === "gain") {
    return `Capped at ${PACE.gain.max}% of your bodyweight a week. Past that, extra weight is mostly fat.`;
  }
  return null;
}

export function floorNote(plan: Plan): string | null {
  if (!plan.flooredBy) return null;
  const why =
    plan.flooredBy === "bmr"
      ? "about what your body uses at rest"
      : "the lowest we'll suggest";
  return `Calories stay at ${fmt(plan.floor)}, ${why}. Eating less makes it hard to get enough nutrition, so this plan moves a little slower.`;
}

export function proteinCard(
  plan: Plan,
  lifts: LiftFreq,
  units: "metric" | "imperial",
  weightKg: number,
): Card {
  const reasons: string[] = [];
  if (lifts !== "none") {
    reasons.push(`You lift ${LIFT_WORDS[lifts]}, so it's set higher to build and repair muscle.`);
  }
  if (plan.goal === "lose") {
    reasons.push("While losing, extra protein helps you keep muscle and stay full.");
  }
  if (reasons.length === 0) {
    reasons.push("A solid amount for keeping muscle, recovering well and staying full.");
  }
  const perKg = Math.round(plan.proteinPerKg * 10) / 10;
  const perLb = Math.round(plan.proteinPerKg * 0.45359237 * 100) / 100;
  const rate = units === "imperial" ? `${perLb} g per lb` : `${perKg} g per kg`;
  const sizedOnReference = plan.referenceKg < weightKg - 0.5;
  const basis = sizedOnReference
    ? " It's sized on a reference weight for your height, which tracks muscle better than total weight."
    : "";
  return {
    title: `Protein, ${fmt(plan.targets.protein_g)} g`,
    body: `About ${rate}. ${reasons.join(" ")}${basis}`,
  };
}

export function fuelCard(plan: Plan): Card {
  const fatFloor = Math.ceil(FAT_FLOOR_G_PER_KG * plan.referenceKg);
  return {
    title: "Carbs and fat",
    body: `Fat stays at ${fmt(fatFloor)} g or more. You need it for hormones and to absorb vitamins A, D, E and K. Carbs fill the rest of your calories: they're your main fuel for training and they help you recover.`,
  };
}

export function issueNote(plan: Plan, units: "metric" | "imperial"): string | null {
  const w = (kg: number) =>
    units === "imperial" ? `${fmt(Math.ceil(kg / 0.45359237))} lb` : `${fmt(Math.ceil(kg * 10) / 10, 1)} kg`;
  switch (plan.issue) {
    case "minor":
      return "Under 18, we keep things at maintenance. Your body is still growing, so the aim is to fuel it well. If you'd like to change your weight, a doctor or dietitian can help you do it safely.";
    case "low_bmi_now":
      return "You're already at the lower end of the healthy range for your height, so we won't plan a loss. Maintaining or gaining a little are both good options.";
    case "goal_below_healthy":
      return `That goal is below the healthy range for your height. The lowest we can plan toward is ${w(plan.minHealthyKg)}.`;
    case "goal_wrong_side":
      return plan.goal === "lose"
        ? "To lose, pick a goal below your current weight, or switch to maintain or gain."
        : "To gain, pick a goal above your current weight, or switch to maintain or lose.";
    default:
      return null;
  }
}

/** "About 18 weeks", "About 3 months" — always an estimate. */
export function durationWords(weeks: number): string {
  if (weeks < 1.5) return "About a week";
  if (weeks < 10) return `About ${Math.round(weeks)} weeks`;
  const months = Math.round(weeks / 4.345);
  if (months < 24) return `About ${months} months`;
  return "Over two years";
}

export const ESTIMATE_NOTE =
  "An estimate. It gets sharper as you log meals and weigh-ins, and your weekly coach checks it against your real trend.";

export const NOT_MEDICAL =
  "General guidance, not medical advice. If you have a health condition, are pregnant, or have a history of disordered eating, check with a professional first.";
