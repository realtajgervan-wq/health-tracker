// Onboarding flow (pure): which screens a person sees, how Back / Continue /
// "Edit" from the summary move between them, how an interrupted flow is
// saved and resumed, and the words that reflect each answer back. The UI in
// components/plan/Onboarding.tsx only renders this; every rule lives here so
// it's tested.
//
// Branching: the main goal decides the questions. Building muscle asks about
// training experience, goal weight and a monthly pace; losing fat asks for a
// goal weight and a weekly pace (and never about experience); recomp skips
// weight goals; "just track" skips all of it. Under 18 always gets the
// maintenance version: no goal weight, no pace, whatever the first answer was.

import {
  ADULT_AGE,
  bmi,
  KG_PER_LB,
  MAINTENANCE_RANGE,
  MIN_HEALTHY_BMI,
  type Experience,
  type MainGoal,
  type Plan,
  type PlanInput,
  type ProteinBase,
} from "./plan";
import { durationWords, proteinRateWords, rangeWords, weightWords, type Units } from "./planCopy";
import type { ActivityLevel, MacroTargets, Sex } from "./types";
import { fmt } from "@/components/log/format";

export type StepId =
  | "goal"
  | "name"
  | "age"
  | "sex"
  | "body"
  | "activity"
  | "training"
  | "goalWeight"
  | "pace"
  | "protein"
  | "reveal"
  | "summary";

/** Every screen in its fixed order; a person's flow is a subset. */
export const ORDER: readonly StepId[] = [
  "goal",
  "name",
  "age",
  "sex",
  "body",
  "activity",
  "training",
  "goalWeight",
  "pace",
  "protein",
  "reveal",
  "summary",
];

export interface Answers {
  goal: MainGoal | null;
  name: string;
  age: number | null;
  sex: Sex | null;
  units: Units;
  heightCm: number | null;
  weightKg: number | null;
  activity: ActivityLevel | null;
  /** "I know my maintenance calories". */
  maintenanceKcal: number | null;
  liftDays: number | null;
  experience: Experience | null;
  goalWeightKg: number | null;
  /** They chose a direction without a target weight. */
  noGoalWeight: boolean;
  /** Build: %/month. Lose: %/week. Null = the default for them. */
  pace: { build: number | null; lose: number | null };
  proteinBase: ProteinBase | null;
  proteinGPerLb: number | null;
  /** Hand-edited targets on the summary, and the recommendation they were edited from. */
  macros: { from: string; targets: MacroTargets } | null;
}

export type Variant = "first-run" | "update";

export interface FlowState {
  step: StepId;
  answers: Answers;
  /** Editing one answer from the summary: Continue and Back return there. */
  returnTo: "summary" | null;
  /** For the slide direction. */
  direction: 1 | -1;
  /** Restored from an interrupted session (shows "picked up where you left off"). */
  resumed: boolean;
}

export const EMPTY_ANSWERS: Answers = {
  goal: null,
  name: "",
  age: null,
  sex: null,
  units: "metric",
  heightCm: null,
  weightKg: null,
  activity: null,
  maintenanceKcal: null,
  liftDays: null,
  experience: null,
  goalWeightKg: null,
  noGoalWeight: false,
  pace: { build: null, lose: null },
  proteinBase: null,
  proteinGPerLb: null,
  macros: null,
};

export function initialState(answers: Partial<Answers> = {}): FlowState {
  return { step: "goal", answers: { ...EMPTY_ANSWERS, ...answers }, returnTo: null, direction: 1, resumed: false };
}

// ---------------------------------------------------------------- branching

export const isMinor = (a: Pick<Answers, "age">) => a.age != null && a.age < ADULT_AGE;

/** Already under BMI 18.5: a loss plan isn't offered. */
export function lowBmiNow(a: Pick<Answers, "weightKg" | "heightCm">): boolean {
  return a.weightKg != null && a.heightCm != null && bmi(a.weightKg, a.heightCm) < MIN_HEALTHY_BMI;
}

/** The goal the flow actually plans for. */
export function effectiveGoal(a: Answers): MainGoal | null {
  if (isMinor(a)) return "track";
  if (a.goal === "lose" && lowBmiNow(a)) return "track";
  return a.goal;
}

export const needsExperience = (a: Answers) => {
  const g = effectiveGoal(a);
  return (g === "build" || g === "recomp") && (a.liftDays ?? 0) > 0;
};

export function stepsFor(a: Answers): StepId[] {
  const g = effectiveGoal(a);
  const steps: StepId[] = ["goal", "name", "age", "sex", "body", "activity", "training"];
  if (g === "build" || g === "lose") steps.push("goalWeight", "pace", "protein");
  if (g === "recomp") steps.push("protein");
  steps.push("reveal", "summary");
  return steps;
}

/** Defaults a stepper shows before it's touched; Continue accepts them. */
export function stepperDefaults(a: Answers) {
  const w = a.weightKg ?? (a.sex === "female" ? 65 : 75);
  const g = effectiveGoal(a);
  const healthyMin = a.heightCm ? MIN_HEALTHY_BMI * (a.heightCm / 100) ** 2 : 0;
  const round = (kg: number) => (a.units === "imperial" ? Math.round(kg / KG_PER_LB) * KG_PER_LB : Math.round(kg));
  return {
    age: 30,
    heightCm: a.sex === "female" ? 165 : 178,
    weightKg: a.units === "imperial" ? Math.round(w / KG_PER_LB) * KG_PER_LB : w,
    goalWeightKg: g === "lose" ? round(Math.max(w * 0.92, healthyMin + 0.5)) : round(w * 1.08),
    maintenanceKcal: 2400,
  };
}

/** Fill whatever the current step shows by default (Continue accepts it). */
export function withDefaults(step: StepId, a: Answers): Partial<Answers> {
  const d = stepperDefaults(a);
  switch (step) {
    case "age":
      return a.age == null ? { age: d.age } : {};
    case "body":
      return { ...(a.heightCm == null ? { heightCm: d.heightCm } : {}), ...(a.weightKg == null ? { weightKg: d.weightKg } : {}) };
    case "goalWeight":
      return a.goalWeightKg == null && !a.noGoalWeight ? { goalWeightKg: d.goalWeightKg } : {};
    default:
      return {};
  }
}

/** The planner input once the basics are known (others fall back to defaults). */
export function toPlanInput(a: Answers): PlanInput | null {
  if (a.age == null || a.sex == null || a.heightCm == null || a.weightKg == null) return null;
  const g = effectiveGoal(a) ?? "track";
  return {
    age: a.age,
    sex: a.sex,
    heightCm: a.heightCm,
    weightKg: a.weightKg,
    activityLevel: a.activity ?? "light",
    liftDays: a.liftDays ?? 0,
    experience: a.experience ?? "new",
    goal: g,
    goalWeightKg: a.noGoalWeight ? null : a.goalWeightKg,
    pace: g === "build" ? a.pace.build : g === "lose" ? a.pace.lose : null,
    proteinBase: a.proteinBase,
    proteinGPerLb: a.proteinGPerLb,
    maintenanceKcal: a.maintenanceKcal,
  };
}

const validAge = (n: number | null) => n != null && Number.isInteger(n) && n >= 13 && n <= 120;
const validHeight = (n: number | null) => n != null && n >= 100 && n <= 250;
const validWeight = (n: number | null) => n != null && n > 25 && n < 350;

/** Can they continue from this step with these answers (and the plan they make)? */
export function canContinue(step: StepId, a: Answers, plan: Plan | null): boolean {
  switch (step) {
    case "goal":
      return a.goal != null;
    case "name":
      return a.name.trim().length <= 40;
    case "age":
      return validAge(a.age);
    case "sex":
      return a.sex != null;
    case "body":
      return validHeight(a.heightCm) && validWeight(a.weightKg);
    case "activity":
      return (
        a.activity != null &&
        (a.maintenanceKcal == null ||
          (a.maintenanceKcal >= MAINTENANCE_RANGE.min && a.maintenanceKcal <= MAINTENANCE_RANGE.max))
      );
    case "training":
      return a.liftDays != null && (!needsExperience(a) || a.experience != null);
    case "goalWeight":
      return (
        a.noGoalWeight ||
        (validWeight(a.goalWeightKg) && plan?.issue !== "goal_wrong_side" && plan?.issue !== "goal_below_healthy")
      );
    default:
      return true;
  }
}

// ---------------------------------------------------------------- reducer

export type Action =
  | { type: "set"; patch: Partial<Answers> }
  | { type: "next"; plan: Plan | null }
  | { type: "back" }
  | { type: "edit"; step: StepId }
  | { type: "restart"; answers?: Partial<Answers> };

const orderOf = (s: StepId) => ORDER.indexOf(s);

function nextStep(from: StepId, a: Answers): StepId {
  const steps = stepsFor(a);
  return steps.find((s) => orderOf(s) > orderOf(from)) ?? "summary";
}

function prevStep(from: StepId, a: Answers): StepId {
  const steps = stepsFor(a);
  return [...steps].reverse().find((s) => orderOf(s) < orderOf(from)) ?? steps[0];
}

export function reduce(state: FlowState, action: Action): FlowState {
  const a = state.answers;
  switch (action.type) {
    case "set": {
      const answers = { ...a, ...action.patch, pace: { ...a.pace, ...(action.patch.pace ?? {}) } };
      // Edited macros belong to one recommendation; an answer that changes
      // the plan drops them (the summary shows the new recommendation).
      const touchesPlan = Object.keys(action.patch).some((k) => k !== "name" && k !== "macros" && k !== "units");
      return { ...state, answers: touchesPlan && !("macros" in action.patch) ? { ...answers, macros: null } : answers };
    }
    case "next": {
      const answers = { ...a, ...withDefaults(state.step, a) };
      if (!canContinue(state.step, answers, action.plan)) return { ...state, answers };
      if (state.returnTo === "summary") {
        // Back to the summary, unless the edit opened questions that now
        // need an answer (say, switching to "Build muscle" needs a pace).
        const steps = stepsFor(answers);
        const pending = steps.find(
          (s) =>
            orderOf(s) > orderOf(state.step) &&
            s !== "reveal" &&
            s !== "summary" &&
            needsAnswer(s, answers),
        );
        return pending
          ? { ...state, answers, step: pending, direction: 1 }
          : { ...state, answers, step: "summary", returnTo: null, direction: 1 };
      }
      return { ...state, answers, step: nextStep(state.step, answers), direction: 1, resumed: false };
    }
    case "back": {
      if (state.returnTo === "summary") return { ...state, step: "summary", returnTo: null, direction: -1 };
      if (state.step === ORDER[0]) return state;
      return { ...state, step: prevStep(state.step, a), direction: -1, resumed: false };
    }
    case "edit":
      return stepsFor(a).includes(action.step)
        ? { ...state, step: action.step, returnTo: "summary", direction: -1, resumed: false }
        : state;
    case "restart":
      return initialState(action.answers);
  }
}

/** A step whose answer isn't there yet (used when returning to the summary). */
function needsAnswer(step: StepId, a: Answers): boolean {
  switch (step) {
    case "goalWeight":
      return a.goalWeightKg == null && !a.noGoalWeight;
    case "training":
      return a.liftDays == null || (needsExperience(a) && a.experience == null);
    case "activity":
      return a.activity == null;
    case "sex":
      return a.sex == null;
    case "age":
      return a.age == null;
    case "body":
      return a.heightCm == null || a.weightKg == null;
    default:
      return false;
  }
}

/** 0 → 1 along this person's flow. */
export function progress(state: FlowState): number {
  const steps = stepsFor(state.answers);
  const i = steps.indexOf(state.step);
  return i < 0 ? 0 : i / (steps.length - 1);
}

// ---------------------------------------------------------------- resume

export const DRAFT_KEY: Record<Variant, string> = {
  "first-run": "ht:onboarding:welcome",
  update: "ht:onboarding:update",
};
/** A draft older than this starts fresh. */
export const DRAFT_MAX_AGE_MS = 14 * 24 * 3600 * 1000;

export function serialize(state: FlowState, now = Date.now()): string {
  return JSON.stringify({ v: 2, savedAt: now, step: state.step, answers: state.answers });
}

/** Restore a saved draft, or null if it's missing, stale or not ours. */
export function restore(raw: string | null, now = Date.now()): FlowState | null {
  if (!raw) return null;
  try {
    const d = JSON.parse(raw) as { v?: number; savedAt?: number; step?: string; answers?: Partial<Answers> };
    if (d.v !== 2 || typeof d.savedAt !== "number" || now - d.savedAt > DRAFT_MAX_AGE_MS) return null;
    if (!d.answers || typeof d.answers !== "object") return null;
    const answers: Answers = { ...EMPTY_ANSWERS, ...d.answers, pace: { ...EMPTY_ANSWERS.pace, ...(d.answers.pace ?? {}) } };
    const steps = stepsFor(answers);
    const step = steps.includes(d.step as StepId) ? (d.step as StepId) : "goal";
    if (step === "goal" && answers.goal == null) return null; // nothing worth resuming
    return { step, answers, returnTo: null, direction: 1, resumed: true };
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------- words

export const GOAL_LABEL: Record<MainGoal, string> = {
  build: "Build muscle",
  lose: "Lose fat",
  recomp: "Recomp",
  track: "Just track",
};

const EXPERIENCE_PHRASE: Record<Experience, string> = {
  new: "under a year in",
  some: "1 to 3 years in",
  seasoned: "3+ years in",
};

const hi = (name: string) => (name.trim() ? `, ${name.trim()}` : "");

export function heightWords(cm: number, units: Units): string {
  if (units === "metric") return `${Math.round(cm)} cm`;
  const total = Math.round(cm / 2.54);
  return `${Math.floor(total / 12)}′${total % 12}″`;
}

/** One warm, honest line that uses what they just said. Null until there's an answer. */
export function reflect(step: StepId, a: Answers, plan: Plan | null): string | null {
  const g = effectiveGoal(a);
  const u = a.units;
  switch (step) {
    case "goal":
      return a.goal == null
        ? null
        : {
            build: "Building muscle. We'll plan a modest surplus, plenty of protein, and a pace that fits your training.",
            lose: "Losing fat, steadily. We'll keep protein high so you hold on to muscle while the scale moves.",
            recomp: "Recomp: keeping your weight about the same while training shifts what it's made of. Slower to see, very doable.",
            track: "Just tracking. A clear picture of what you eat, with targets that fit you and nothing to chase.",
          }[a.goal];
    case "name":
      return a.name.trim() ? `Nice to meet you, ${a.name.trim()}.` : null;
    case "age":
      if (a.age == null) return null;
      if (isMinor(a))
        return `Thanks${hi(a.name)}. Under 18, your plan stays at maintenance: enough to fuel growing, school and sport, with no weight goal. That's the right call while you're still growing.`;
      return `${a.age}, got it. Age nudges your energy needs a little, so this keeps the estimate honest.`;
    case "sex":
      return a.sex == null ? null : "Thanks. It's only used for the energy equation and nutrient reference values.";
    case "body": {
      if (a.heightCm == null || a.weightKg == null) return null;
      if (a.goal === "lose" && lowBmiNow(a) && !isMinor(a))
        return `${heightWords(a.heightCm, u)} and ${weightWords(a.weightKg, u)} is already at the lower end of the healthy range for your height, so we won't plan a loss. We'll set you up to maintain, with room to build if you'd like.`;
      return plan
        ? `${heightWords(a.heightCm, u)}, ${weightWords(a.weightKg, u)}. At rest, your body uses about ${fmt(Math.round(plan.bmr / 10) * 10)} kcal a day.`
        : null;
    }
    case "activity":
      if (!plan || a.activity == null) return null;
      return plan.maintenanceSource === "yours"
        ? `We'll use your ${fmt(plan.maintenance)} kcal as maintenance. Your own number beats an estimate.`
        : `With that, maintenance is about ${fmt(Math.round(plan.maintenance / 10) * 10)} kcal a day. An estimate: your logs will sharpen it.`;
    case "training": {
      if (a.liftDays == null) return null;
      const days = a.liftDays === 0 ? "No lifting right now" : `${a.liftDays === 6 ? "6+" : a.liftDays} day${a.liftDays === 1 ? "" : "s"} a week`;
      if (g === "build" || g === "recomp") {
        if (a.liftDays === 0)
          return `${days}. Building muscle really needs resistance training: even 2 days a week makes a big difference. Your plan still works, and you can update it once you start.`;
        const exp = a.experience ?? "new";
        const tail = {
          new: "Your first year is when muscle comes fastest.",
          some: "Steady, visible progress is very realistic from here.",
          seasoned: "Gains come slower at this stage, so patience is built into the plan.",
        }[exp];
        return `${days}, ${EXPERIENCE_PHRASE[exp]}. ${tail}`;
      }
      if (g === "lose")
        return a.liftDays > 0
          ? `${days}. Keeping that going while you lose helps you hold on to muscle.`
          : `${days}. That's fine. If you add some resistance training later, it helps keep muscle while losing.`;
      return a.liftDays > 0 ? `${days}. We'll set protein to support your training.` : `${days}. Noted.`;
    }
    case "goalWeight": {
      if (!plan || a.weightKg == null) return null;
      if (a.noGoalWeight) return "No target weight, just a direction. We'll still show where this pace leads over the next six months.";
      if (a.goalWeightKg == null || plan.goalWeightKg == null) return null;
      const lift = a.liftDays ? `, lifting ${a.liftDays === 6 ? "6+" : a.liftDays} day${a.liftDays === 1 ? "" : "s"} a week` : "";
      const lead = `${weightWords(a.weightKg, u)}${g === "build" ? lift : ""}, aiming for ${weightWords(plan.goalWeightKg, u)}.`;
      const w = plan.weeksToGoal;
      const verdict =
        w == null
          ? "That's a big goal. It's worth planning the first leg and checking in as you go."
          : w <= 78
            ? "That's a solid, realistic target."
            : w <= 156
              ? `That's a longer road, ${durationWords(w).toLowerCase()}. Very doable with patience.`
              : "That's a big goal. It's worth planning the first leg and checking in as you go.";
      return `${lead} ${verdict}`;
    }
    case "pace": {
      if (!plan || !plan.pace.unit) return null;
      const when = plan.weeksRange ? ` ${rangeWords(plan.weeksRange)} to your goal.` : "";
      return `${fmt(plan.pace.value, 2)}% of your bodyweight a ${plan.pace.unit}, about ${weightWords(Math.abs(plan.pace.kgPerWeek), u, 2)} a week.${when}`;
    }
    case "protein":
      return plan ? `${fmt(plan.protein.grams)} g a day, ${proteinRateWords(plan.protein.gPerLb, u)}.` : null;
    default:
      return null;
  }
}

/** A short explainer under some questions, different for each goal. */
export function explainer(step: StepId, a: Answers): string | null {
  const g = effectiveGoal(a);
  switch (step) {
    case "activity":
      return g === "build"
        ? "Maintenance is the base. Your surplus for building sits on top of it."
        : g === "lose"
          ? "Your deficit comes off this number, so a fair estimate matters more than a flattering one."
          : g === "recomp"
            ? "Recomp eats close to maintenance, so this number is your daily target."
            : "This is roughly what keeps your weight steady.";
    case "training":
      return g === "build"
        ? "Lifting is what turns extra food into muscle. How long you've trained sets a realistic pace: gains are fastest early and slow down with each year."
        : g === "lose"
          ? "While losing, lifting tells your body to keep its muscle. Protein does the rest."
          : g === "recomp"
            ? "Recomp works best for newer lifters and people returning to training."
            : "Lifting days help us set protein.";
    case "goalWeight":
      return g === "build"
        ? "Pick somewhere a few months out. You can always set the next goal when you get there."
        : "Pick somewhere comfortable to aim for. We'll never plan below a healthy weight for your height.";
    case "protein":
      return g === "lose"
        ? "While losing, the higher end of the range can help keep muscle and manage hunger."
        : g === "build"
          ? "The evidence minimum is enough for most people. Going higher is safe, it just costs more and fills you up."
          : "Enough protein helps you keep and build muscle while your weight stays steady.";
    default:
      return null;
  }
}

/** The one-line headline on the reveal. */
export function revealHeadline(a: Answers): string {
  const name = a.name.trim();
  return name ? `${name}, here's your plan` : "Here's your plan";
}

export function revealSummary(a: Answers, plan: Plan): string {
  const kcal = `${fmt(plan.targets.kcal)} kcal a day`;
  switch (plan.goal) {
    case "build":
      return `A modest surplus to build muscle: ${kcal}, about ${fmt(Math.abs(plan.energy.deltaPct), 0)}% above maintenance, with ${fmt(plan.targets.protein_g)} g of protein.`;
    case "lose":
      return `A steady deficit with protein kept high: ${kcal}, about ${fmt(Math.abs(plan.energy.deltaPct), 0)}% below maintenance, with ${fmt(plan.targets.protein_g)} g of protein.`;
    case "recomp":
      return `Close to maintenance with protein high, so training can change what your weight is made of: ${kcal}.`;
    default:
      return isMinor(a)
        ? `Maintenance, to fuel growing, school and sport: ${kcal}.`
        : `Enough to fuel the body you have: ${kcal}.`;
  }
}
