import { describe, expect, it } from "vitest";
import { KG_PER_LB, planTargets } from "../plan";
import {
  canContinue,
  DRAFT_MAX_AGE_MS,
  effectiveGoal,
  explainer,
  initialState,
  ORDER,
  progress,
  reduce,
  reflect,
  restore,
  revealHeadline,
  revealSummary,
  serialize,
  stepsFor,
  toPlanInput,
  type Action,
  type Answers,
  type FlowState,
  type StepId,
} from "../onboarding";
import { BANNED } from "./banned";

const lb = (n: number) => n * KG_PER_LB;

const planFor = (s: FlowState) => {
  const input = toPlanInput(s.answers);
  return input ? planTargets(input) : null;
};

/** Answer the current step (if given), then press Continue. */
function step(s: FlowState, patch?: Partial<Answers>): FlowState {
  const answered = patch ? reduce(s, { type: "set", patch }) : s;
  return reduce(answered, { type: "next", plan: planFor(answered) });
}

function run(s: FlowState, ...actions: Array<Partial<Answers> | Action>): FlowState {
  for (const a of actions) {
    s = "type" in a ? reduce(s, a as Action) : step(s, a as Partial<Answers>);
  }
  return s;
}

/** Walk a whole flow, recording each screen seen. */
function walk(answers: Partial<Answers>): StepId[] {
  let s = initialState();
  const seen: StepId[] = [];
  for (let i = 0; i < 20 && s.step !== "summary"; i++) {
    seen.push(s.step);
    s = step(s, s.step === "goal" ? answers : undefined);
    if (i === 0) s = reduce(s, { type: "set", patch: answers });
  }
  seen.push(s.step);
  return seen;
}

const builder: Partial<Answers> = {
  goal: "build",
  name: "Sam",
  age: 24,
  sex: "male",
  units: "imperial",
  heightCm: 178,
  weightKg: lb(155),
  activity: "moderate",
  liftDays: 4,
  experience: "new",
  goalWeightKg: lb(170),
};

describe("branching", () => {
  it("muscle gain asks about experience, goal weight, a monthly pace and protein", () => {
    const seen = walk(builder);
    expect(seen).toEqual(["goal", "name", "age", "sex", "body", "activity", "training", "goalWeight", "pace", "protein", "reveal", "summary"]);
    expect(seen.filter((s) => s !== "reveal" && s !== "summary").length).toBeLessThanOrEqual(10);
    const plan = planFor(initialState(builder))!;
    expect(plan.pace.unit).toBe("month");
  });

  it("fat loss gets a weekly pace and never sees experience", () => {
    const a = { ...builder, goal: "lose" as const, goalWeightKg: lb(145) };
    expect(walk(a)).toEqual(["goal", "name", "age", "sex", "body", "activity", "training", "goalWeight", "pace", "protein", "reveal", "summary"]);
    const s = initialState(a);
    expect(planFor(s)!.pace.unit).toBe("week");
    // The training screen doesn't require (or show) experience for loss.
    expect(canContinue("training", { ...s.answers, experience: null }, null)).toBe(true);
    expect(canContinue("training", { ...initialState(builder).answers, experience: null }, null)).toBe(false);
  });

  it("recomp skips weight goals; just-track skips weight goals and protein", () => {
    expect(walk({ ...builder, goal: "recomp" })).not.toContain("goalWeight");
    expect(walk({ ...builder, goal: "recomp" })).toContain("protein");
    expect(walk({ ...builder, goal: "track" })).toEqual(["goal", "name", "age", "sex", "body", "activity", "training", "reveal", "summary"]);
  });

  it("under 18 gets the maintenance version whatever they picked first", () => {
    for (const goal of ["build", "lose", "recomp"] as const) {
      const seen = walk({ ...builder, goal, age: 16 });
      expect(seen).not.toContain("goalWeight");
      expect(seen).not.toContain("pace");
      expect(seen).toContain("reveal");
      const s = initialState({ ...builder, goal, age: 16 });
      expect(effectiveGoal(s.answers)).toBe("track");
      const plan = planFor(s)!;
      expect(plan.goal).toBe("maintain");
      expect(plan.goalWeightKg).toBeNull();
      expect(plan.energy.delta).toBe(0);
    }
    const note = reflect("age", { ...initialState(builder).answers, age: 16 }, null)!;
    expect(note).toMatch(/maintenance/);
    expect(note).toMatch(/Sam/);
  });

  it("the branch follows the answer: becoming a minor mid-flow drops the weight questions", () => {
    let s = run(initialState(), { goal: "build" }, { name: "Ana" }, { age: 16 });
    expect(stepsFor(s.answers)).not.toContain("pace");
    s = run(s, { sex: "female" }, { heightCm: 160, weightKg: 55 }, { activity: "light" }, { liftDays: 2 });
    expect(s.step).toBe("reveal");
  });

  it("an adult already under BMI 18.5 isn't offered a loss plan", () => {
    const a = { ...builder, goal: "lose" as const, heightCm: 180, weightKg: 58 };
    expect(effectiveGoal(initialState(a).answers)).toBe("track");
    expect(walk(a)).not.toContain("pace");
    expect(reflect("body", initialState(a).answers, planFor(initialState(a)))).toMatch(/won't plan a loss/);
  });

  it("can't continue past a goal weight below the healthy range or on the wrong side", () => {
    const low = initialState({ ...builder, goal: "lose", heightCm: 170, weightKg: 60, goalWeightKg: 50 });
    expect(canContinue("goalWeight", low.answers, planFor(low))).toBe(false);
    const wrong = initialState({ ...builder, goalWeightKg: lb(150) });
    expect(canContinue("goalWeight", wrong.answers, planFor(wrong))).toBe(false);
    const none = initialState({ ...builder, goalWeightKg: null, noGoalWeight: true });
    expect(canContinue("goalWeight", none.answers, planFor(none))).toBe(true);
  });
});

describe("Back keeps answers", () => {
  it("goes back one screen at a time with every answer intact", () => {
    let s = run(initialState(), { goal: "build" }, { name: "Sam" }, { age: 24 }, { sex: "male" });
    expect(s.step).toBe("body");
    s = reduce(s, { type: "back" });
    expect(s.step).toBe("sex");
    s = reduce(s, { type: "back" });
    s = reduce(s, { type: "back" });
    expect(s.step).toBe("name");
    expect(s.answers).toMatchObject({ goal: "build", name: "Sam", age: 24, sex: "male" });
    expect(s.direction).toBe(-1);
    // And forward again without re-answering.
    s = run(s, {}, {}, {});
    expect(s.step).toBe("body");
  });

  it("Back on the first screen stays put", () => {
    expect(reduce(initialState(), { type: "back" }).step).toBe("goal");
  });

  it("untouched steppers accept their defaults on Continue", () => {
    let s = run(initialState(), { goal: "track" }, { name: "" });
    expect(s.step).toBe("age");
    s = step(s);
    expect(s.answers.age).toBe(30);
    expect(s.step).toBe("sex");
  });
});

describe("resume after interruption", () => {
  it("restores the step and answers from a saved draft", () => {
    const mid = run(initialState(), { goal: "build" }, { name: "Sam" }, { age: 24 }, { sex: "male" }, { heightCm: 178, weightKg: lb(155) });
    expect(mid.step).toBe("activity");
    const saved = serialize(mid, 1_000);
    const back = restore(saved, 2_000)!;
    expect(back.step).toBe("activity");
    expect(back.answers).toEqual(mid.answers);
    expect(back.resumed).toBe(true);
    // Carries on from there.
    expect(step(back, { activity: "moderate" }).step).toBe("training");
  });

  it("ignores missing, corrupt, stale or empty drafts", () => {
    expect(restore(null)).toBeNull();
    expect(restore("{not json")).toBeNull();
    expect(restore(JSON.stringify({ v: 1, savedAt: 0, step: "age", answers: {} }), 1)).toBeNull();
    const mid = run(initialState(), { goal: "lose" }, { name: "Jo" });
    expect(restore(serialize(mid, 0), DRAFT_MAX_AGE_MS + 1)).toBeNull();
    expect(restore(serialize(initialState(), 0), 1)).toBeNull();
  });

  it("a saved step that no longer applies falls back to the start", () => {
    const raw = JSON.stringify({ v: 2, savedAt: 0, step: "pace", answers: { ...builder, age: 15 } });
    expect(restore(raw, 1)!.step).toBe("goal");
  });
});

describe("edit from the summary", () => {
  const atSummary = () => {
    let s = initialState(builder);
    for (let i = 0; i < 20 && s.step !== "summary"; i++) s = step(s);
    return s;
  };

  it("jumps to the answer, then Continue returns straight to the summary", () => {
    let s = atSummary();
    expect(s.step).toBe("summary");
    s = reduce(s, { type: "edit", step: "activity" });
    expect(s.step).toBe("activity");
    expect(s.returnTo).toBe("summary");
    s = step(s, { activity: "active" });
    expect(s.step).toBe("summary");
    expect(s.answers.activity).toBe("active");
    expect(s.returnTo).toBeNull();
  });

  it("Back from an edit returns to the summary without losing anything", () => {
    let s = reduce(atSummary(), { type: "edit", step: "pace" });
    s = reduce(s, { type: "back" });
    expect(s.step).toBe("summary");
    expect(s.answers.goalWeightKg).toBeCloseTo(lb(170), 5);
  });

  it("switching goal asks only the new questions it opens", () => {
    let s = initialState({ ...builder, goal: "track" });
    for (let i = 0; i < 20 && s.step !== "summary"; i++) s = step(s);
    s = reduce(s, { type: "edit", step: "goal" });
    s = reduce(s, { type: "set", patch: { goal: "lose", goalWeightKg: null } });
    s = reduce(s, { type: "next", plan: planFor(s) });
    expect(s.step).toBe("goalWeight");
    s = step(s, { goalWeightKg: lb(145) });
    expect(s.step).toBe("summary");
  });

  it("edited macros reset when an answer changes the plan, but not for a name change", () => {
    let s = atSummary();
    const t = planFor(s)!.targets;
    s = reduce(s, { type: "set", patch: { macros: { from: "x", targets: { ...t, protein_g: t.protein_g + 20 } } } });
    expect(s.answers.macros).not.toBeNull();
    expect(reduce(s, { type: "set", patch: { name: "Sammy" } }).answers.macros).not.toBeNull();
    expect(reduce(s, { type: "set", patch: { activity: "light" } }).answers.macros).toBeNull();
  });

  it("can't edit a step that isn't in this person's flow", () => {
    const s = initialState({ ...builder, goal: "track" });
    expect(reduce({ ...s, step: "summary" }, { type: "edit", step: "pace" }).step).toBe("summary");
  });
});

describe("progress and copy", () => {
  it("progress runs 0 → 1", () => {
    const s = initialState(builder);
    expect(progress(s)).toBe(0);
    expect(progress({ ...s, step: "summary" })).toBe(1);
    expect(progress({ ...s, step: "pace" })).toBeGreaterThan(progress({ ...s, step: "goalWeight" }));
  });

  it("reflects answers back using what they said", () => {
    const s = initialState(builder);
    const plan = planFor(s);
    expect(reflect("goalWeight", s.answers, plan)).toBe("155 lb, lifting 4 days a week, aiming for 170 lb. That's a solid, realistic target.");
    expect(reflect("name", s.answers, plan)).toBe("Nice to meet you, Sam.");
    expect(reflect("training", s.answers, plan)).toMatch(/4 days a week, under a year in/);
    expect(revealHeadline(s.answers)).toBe("Sam, here's your plan");
    expect(revealHeadline({ ...s.answers, name: "" })).toBe("Here's your plan");
    expect(revealSummary(s.answers, plan!)).toMatch(/kcal a day, about \d+% above maintenance, with 140 g of protein/);
  });

  it("is honest about a far-off goal", () => {
    const s = initialState({ ...builder, experience: "seasoned", goalWeightKg: lb(200) });
    expect(reflect("goalWeight", s.answers, planFor(s))).toMatch(/big goal|longer road/);
  });

  it("different goals get different explainers", () => {
    const a = initialState(builder).answers;
    for (const st of ["activity", "training", "goalWeight", "protein"] as const) {
      expect(explainer(st, a)).not.toEqual(explainer(st, { ...a, goal: "lose" }));
    }
  });

  it("no reflection, explainer or reveal line uses shame, loss-framed or appearance words", () => {
    const goals = ["build", "lose", "recomp", "track"] as const;
    for (const goal of goals) {
      for (const age of [16, 30]) {
        for (const liftDays of [0, 3, 6]) {
          for (const experience of ["new", "some", "seasoned"] as const) {
            const a = initialState({ ...builder, goal, age, liftDays, experience, goalWeightKg: goal === "lose" ? lb(140) : lb(175) }).answers;
            const plan = planTargets(toPlanInput(a)!);
            for (const st of ORDER) {
              for (const line of [reflect(st, a, plan), explainer(st, a)]) if (line) expect(line).not.toMatch(BANNED);
            }
            expect(revealSummary(a, plan)).not.toMatch(BANNED);
          }
        }
      }
    }
  });
});
