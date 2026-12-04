// Words for the goal planner. Pure, so they're tested against the
// guardrails: honest trade-offs, no shame or loss framing, no promises about
// looks, weight as a neutral number. Every claim in "Why these numbers" says
// whether it's research (with a citation we've checked) or common coaching
// guidance; nothing else is cited.

import { fmt } from "@/components/log/format";
import {
  GAIN_PACE,
  KG_PER_LB,
  LOSS_PACE,
  PROTEIN_G_PER_LB,
  type Experience,
  type PaceBand,
  type Plan,
  type PlanGoal,
} from "./plan";

export interface Card {
  title: string;
  body: string;
}

export type Units = "metric" | "imperial";

export const EXPERIENCE_LABEL: Record<Experience, string> = {
  new: "Under 1 year",
  some: "1 to 3 years",
  seasoned: "3+ years",
};

const EXPERIENCE_WORDS: Record<Experience, string> = {
  new: "newer to lifting",
  some: "a year or few into lifting",
  seasoned: "an experienced lifter",
};

export const pct = (n: number, d = 2) => `${fmt(n, d)}%`;

export function weightWords(kg: number, units: Units, digits = 1): string {
  return units === "imperial" ? `${fmt(kg / KG_PER_LB, digits === 1 ? 0 : digits)} lb` : `${fmt(kg, digits)} kg`;
}

// ---------------------------------------------------------------- pace

const GAIN_COPY: Record<PaceBand, Card> = {
  slow: {
    title: "Lean and patient",
    body: "A bigger share of what you gain can be muscle. The scale moves slowly, so judge it over months, not weeks.",
  },
  moderate: {
    title: "Steady building",
    body: "Enough extra to support training, with some fat gained alongside muscle. A good middle ground for most people who lift.",
  },
  fast: {
    title: "Faster, with more fat",
    body: "You'll gain sooner, but a larger share of it will be fat. Muscle can only be built so fast, and eating more doesn't speed that part up much.",
  },
};

const LOSS_COPY: Record<PaceBand, Card> = {
  slow: {
    title: "Slow and steady",
    body: "The easiest pace to keep up. Hunger stays manageable, training feels normal, and you keep more muscle. It takes longer.",
  },
  moderate: {
    title: "A steady middle ground",
    body: "A clear change over a few weeks without feeling like a fight. A good default for most people.",
  },
  fast: {
    title: "Quicker, with trade-offs",
    body: "You'll get there sooner, but hunger, energy and training usually take a hit, and more muscle is at risk. Keep protein high and keep lifting if you can.",
  },
};

export function paceCard(plan: Plan): Card | null {
  if (!plan.pace.band) return null;
  return plan.goal === "build" ? GAIN_COPY[plan.pace.band] : plan.goal === "lose" ? LOSS_COPY[plan.pace.band] : null;
}

/** Build: where this pace sits against the guidance for their experience. */
export function guidanceNote(plan: Plan, experience: Experience): string | null {
  if (plan.goal !== "build") return null;
  const g = GAIN_PACE[experience];
  const range = `${fmt(g.min, 2)}–${fmt(g.max, 2)}% a month`;
  if (plan.pace.inGuidance) return `Common coaching guidance for someone ${EXPERIENCE_WORDS[experience]} is about ${range}. You're inside it.`;
  return plan.pace.value > g.max
    ? `Common coaching guidance for someone ${EXPERIENCE_WORDS[experience]} is about ${range}. Faster than that mostly adds fat.`
    : `Common coaching guidance for someone ${EXPERIENCE_WORDS[experience]} is about ${range}. Slower is fine, it just takes longer.`;
}

export function capNote(goal: PlanGoal): string | null {
  if (goal === "lose") return `Safety limit: ${LOSS_PACE.max}% of your bodyweight a week. Faster than that tends to cost muscle and energy.`;
  if (goal === "build") return "Safety limit: 0.5% of your bodyweight a week (about 2% a month). Past that, extra weight is mostly fat.";
  return null;
}

export function surplusWords(plan: Plan): string | null {
  const d = plan.energy.delta;
  if (plan.goal !== "build" && plan.goal !== "lose") return null;
  if (Math.abs(d) < 5) return null;
  const word = d > 0 ? "surplus" : "deficit";
  return `About ${fmt(Math.abs(d))} kcal a day ${word}, ${fmt(Math.abs(plan.energy.deltaPct), 0)}% of maintenance`;
}

export function leanShareWords(plan: Plan): string | null {
  const s = plan.leanShare;
  if (!s) return null;
  return `Roughly ${Math.round(s.min * 100)}–${Math.round(s.max * 100)}% of the gain could be muscle, the rest fat. A rough coaching estimate: training, sleep and genetics move it a lot.`;
}

export function floorNote(plan: Plan): string | null {
  if (!plan.energy.flooredBy) return null;
  if (plan.goal === "lose" && plan.pace.kgPerWeek === 0) {
    return `Your estimated maintenance is already close to ${fmt(plan.energy.floor)} calories, the lowest we'll suggest, so this plan doesn't set a deficit. More daily movement is the gentler lever, and a dietitian can help tailor a plan.`;
  }
  const why = plan.energy.flooredBy === "bmr" ? "about what your body uses at rest" : "the lowest we'll suggest";
  return `Calories stay at ${fmt(plan.energy.floor)}, ${why}. Eating less makes it hard to get enough nutrition, so this plan moves a little slower.`;
}

// ---------------------------------------------------------------- protein

export const PROTEIN_BASE_LABEL = { current: "Current weight", goal: "Goal weight", lean: "Lean estimate" } as const;

export function proteinPresets(plan: Plan): Array<{ id: "min" | "recommended" | "high"; label: string; gPerLb: number }> {
  return [
    { id: "min", label: "Evidence minimum", gPerLb: Math.max(plan.protein.sliderMin, PROTEIN_G_PER_LB.evidenceMin) },
    { id: "recommended", label: "Recommended", gPerLb: plan.protein.recommendedGPerLb },
    { id: "high", label: "High (1 g/lb)", gPerLb: PROTEIN_G_PER_LB.high },
  ];
}

export function proteinRateWords(gPerLb: number, units: Units): string {
  return units === "imperial" ? `${fmt(gPerLb, 2)} g per lb` : `${fmt(gPerLb / KG_PER_LB, 1)} g per kg`;
}

export function proteinCard(plan: Plan, units: Units, liftDays: number): Card {
  const p = plan.protein;
  const parts: string[] = [];
  parts.push(
    `${proteinRateWords(p.gPerLb, units)} of your ${PROTEIN_BASE_LABEL[p.base].toLowerCase()} (${weightWords(p.baseKg, units)}).`,
  );
  if (plan.goal === "build" || plan.goal === "lose" || liftDays > 0) {
    parts.push(
      "The evidence range is about 1.6–2.2 g per kg (0.73–1 g per lb). In trials, more than about 1.6 g/kg hasn't built extra muscle; going up to about 1 g/lb is a common, safe ceiling that mostly costs money and makes you fuller.",
    );
  } else {
    parts.push("A solid amount for keeping muscle, recovering well and staying full.");
  }
  if (plan.goal === "lose") parts.push("While losing, the higher end can help you keep muscle and manage hunger.");
  if (p.floored) parts.push("It's kept at least 1.6 g/kg of your bodyweight while you're training toward a goal.");
  return { title: `Protein, ${fmt(p.grams)} g`, body: parts.join(" ") };
}

export function fuelCard(plan: Plan): Card {
  const parts = [
    `Fat stays at ${fmt(plan.fat.floorG)} g or more (about 0.3 g per lb and at least 20% of calories). You need it for hormones and to absorb vitamins A, D, E and K.`,
    "Carbs fill the rest: they're your main fuel for training and help you recover.",
  ];
  if (plan.carbs.belowMin) {
    parts.push("Carbs are on the low side for hard training. A slower pace leaves more room for them.");
  }
  return { title: "Carbs and fat", body: parts.join(" ") };
}

// ---------------------------------------------------------------- guardrails

export function issueNote(plan: Plan, units: Units): string | null {
  switch (plan.issue) {
    case "minor":
      return "Under 18, we keep things at maintenance. Your body is still growing, so the aim is to fuel it well for school, sport and training. If you'd like to change your weight, a doctor or dietitian can help you do it safely.";
    case "low_bmi_now":
      return "You're already at the lower end of the healthy range for your height, so we won't plan a loss. Maintaining or building are both good options.";
    case "goal_below_healthy":
      return `That goal is below the healthy range for your height. The lowest we can plan toward is ${weightWords(plan.minHealthyKg, units)}.`;
    case "goal_wrong_side":
      return plan.goal === "lose"
        ? "To lose, pick a goal below your current weight."
        : "To build, pick a goal above your current weight.";
    default:
      return null;
  }
}

// ---------------------------------------------------------------- time

/** "About 18 weeks", "About 3 months" — always an estimate. */
export function durationWords(weeks: number): string {
  if (weeks < 1.5) return "About a week";
  if (weeks < 10) return `About ${Math.round(weeks)} weeks`;
  const months = Math.round(weeks / 4.345);
  if (months < 24) return `About ${months} months`;
  return "Over two years";
}

/** "About 7–11 months" from the faster and slower ends. */
export function rangeWords(range: { fast: number | null; slow: number | null }): string {
  const f = range.fast;
  const s = range.slow;
  if (f == null) return "More than three years";
  if (s == null) return `${durationWords(f).replace("About ", "From about ")} to more than three years`;
  const inWeeks = s < 10;
  if (inWeeks) return `About ${Math.round(f)}–${Math.round(s)} weeks`;
  const fm = Math.max(1, Math.round(f / 4.345));
  const sm = Math.max(fm, Math.round(s / 4.345));
  return fm === sm ? `About ${fm} months` : `About ${fm}–${sm} months`;
}

export function dateAfterWeeks(weeks: number, from = new Date()): string {
  const d = new Date(from);
  d.setDate(d.getDate() + Math.round(weeks * 7));
  return d.toLocaleDateString("en-GB", { month: "short", year: "numeric" });
}

export const ESTIMATE_NOTE =
  "An estimate, shown as a range. It gets sharper as you log meals and weigh-ins: your weekly coach checks it against your real trend and suggests adjustments.";

export const NOT_MEDICAL =
  "General guidance, not medical advice. If you have a health condition, are pregnant, or have a history of disordered eating, check with a professional first.";

// ---------------------------------------------------------------- why these numbers

export type Source =
  | { kind: "research"; cite: string; url: string }
  | { kind: "coaching" }
  | { kind: "app" };

export interface WhyItem {
  id: string;
  title: string;
  body: string;
  source: Source;
}

/** Citations checked against the published papers. Nothing else is cited. */
export const SOURCES = {
  mifflin: {
    kind: "research",
    cite: "Mifflin MD, St Jeor ST, et al. Am J Clin Nutr 1990;51(2):241–247",
    url: "https://doi.org/10.1093/ajcn/51.2.241",
  },
  morton: {
    kind: "research",
    cite: "Morton RW, Murphy KT, McKellar SR, et al. Br J Sports Med 2018;52(6):376–384",
    url: "https://doi.org/10.1136/bjsports-2017-097608",
  },
  hall: {
    kind: "research",
    cite: "Hall KD. Int J Obes 2008;32:573–576",
    url: "https://doi.org/10.1038/sj.ijo.0803720",
  },
} as const satisfies Record<string, Source>;

export const SOURCE_LABEL: Record<Source["kind"], string> = {
  research: "Research",
  coaching: "Common coaching guidance",
  app: "How this app works",
};

export function whyTheseNumbers(plan: Plan, experience: Experience): WhyItem[] {
  const items: WhyItem[] = [
    {
      id: "maintenance",
      title: "Your maintenance",
      body: "Your resting energy comes from the Mifflin-St Jeor equation, which uses your age, sex, height and weight. It's multiplied by an activity factor to estimate a typical day. Both are estimates; real needs vary by a few hundred calories.",
      source: SOURCES.mifflin,
    },
    {
      id: "activity",
      title: "Activity factors",
      body: "The multipliers for how active you are (about 1.2 for mostly sitting up to about 1.9 for very active) are standard rules of thumb, not measurements of you.",
      source: { kind: "coaching" },
    },
  ];
  if (plan.goal === "build" || plan.goal === "lose") {
    items.push({
      id: "energy",
      title: plan.goal === "build" ? "Your surplus" : "Your deficit",
      body: "Calories are set from your pace using about 7,700 kcal per kg of bodyweight (3,500 per lb). Research shows this is only an approximation: the real number depends on body composition and the body adapts. That's why the plan is an estimate and your weekly coach adjusts it from your actual trend.",
      source: SOURCES.hall,
    });
  }
  if (plan.goal === "build") {
    const g = GAIN_PACE[experience];
    items.push({
      id: "pace",
      title: "Your pace",
      body: `Muscle grows fastest when you're new to lifting and slows with each year of training. Common guidance: about 1–1.5% of bodyweight a month in your first year, 0.5–1% after 1–3 years, and 0.25–0.5% after 3+. You're ${EXPERIENCE_WORDS[experience]}, so the default is ${fmt(g.default, 2)}% a month. These come from coaching practice, not trials. Gaining faster mostly adds fat, so 0.5% a week is used as a safety limit, not a target.`,
      source: { kind: "coaching" },
    });
  }
  if (plan.goal === "lose") {
    items.push({
      id: "pace",
      title: "Your pace",
      body: "Losing about 0.5% of bodyweight a week is a common middle ground: noticeable, but easier to keep up and kinder to muscle. 1% a week is used as a safety limit.",
      source: { kind: "coaching" },
    });
  }
  items.push({
    id: "protein",
    title: "Protein",
    body: "In a large review of resistance-training trials, protein beyond about 1.6 g per kg a day (about 0.73 g per lb) didn't add further muscle gains. That's why it's shown as a range starting there.",
    source: SOURCES.morton,
  });
  items.push({
    id: "protein-ceiling",
    title: "Why up to 1 g per lb",
    body: "Going up to about 1 g per lb is a common, safe ceiling. Above the evidence minimum it mainly costs more and fills you up, which some people like while losing and others don't while building.",
    source: { kind: "coaching" },
  });
  items.push({
    id: "fat-carbs",
    title: "Fat and carbs",
    body: "Fat is kept at about 0.3 g per lb or more and at least 20% of calories. Carbs fill the rest, with room kept for training where calories allow. There's no single best split; you can change it on the summary.",
    source: { kind: "coaching" },
  });
  items.push({
    id: "limits",
    title: "Safety limits",
    body: "Calories never go below 1,500 (men) or 1,200 (women), or below what your body uses at rest. Loss goals stay at or above a BMI of 18.5, the standard adult cut-off. Under 18, plans stay at maintenance.",
    source: { kind: "app" },
  });
  items.push({
    id: "estimate",
    title: "Why it's a range",
    body: "Everyone responds differently. The chart shows a slower and faster path around the expected one, and it narrows as your logs come in.",
    source: { kind: "app" },
  });
  return items;
}
