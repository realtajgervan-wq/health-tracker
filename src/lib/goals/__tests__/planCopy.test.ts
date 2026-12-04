import { describe, expect, it } from "vitest";
import { PACE, planTargets, type GoalType, type LiftFreq, type PlanInput } from "../plan";
import {
  capNote,
  durationWords,
  ESTIMATE_NOTE,
  floorNote,
  fuelCard,
  issueNote,
  NOT_MEDICAL,
  paceCard,
  proteinCard,
} from "../planCopy";

const base: PlanInput = {
  age: 30,
  sex: "female",
  heightCm: 165,
  weightKg: 70,
  activityLevel: "light",
  lifts: "none",
  goal: "lose",
  goalWeightKg: 64,
  pacePct: 0.5,
  maintenanceKcal: null,
};

// Shame, loss framing and appearance promises the guardrails forbid.
const BANNED = /\b(fail|failed|bad|guilt|cheat|ruin|lazy|blew|shame|should have|toned|shredded|bikini|beach body|look better|flatter|slim down|fix your body)\b/i;

function allCopy(): string[] {
  const out: string[] = [ESTIMATE_NOTE, NOT_MEDICAL];
  const goals: GoalType[] = ["lose", "maintain", "gain"];
  const lifts: LiftFreq[] = ["none", "1-2", "3-4", "5+"];
  for (const goal of goals) {
    out.push(capNote(goal) ?? "");
    for (const pace of goal === "maintain" ? [0] : [PACE[goal].min, PACE[goal].presets.moderate, PACE[goal].max]) {
      const c = paceCard(goal, pace);
      if (c) out.push(c.title, c.body);
    }
    for (const l of lifts) {
      const plan = planTargets({ ...base, goal, lifts: l, goalWeightKg: goal === "gain" ? 75 : 64 });
      const p = proteinCard(plan, l, "metric", base.weightKg);
      out.push(p.title, p.body, fuelCard(plan).body);
    }
  }
  for (const input of [
    { ...base, age: 16 },
    { ...base, weightKg: 48, goalWeightKg: 45 },
    { ...base, goalWeightKg: 45 },
    { ...base, goalWeightKg: 80 },
    { ...base, heightCm: 150, weightKg: 52, goalWeightKg: 48, pacePct: 1, activityLevel: "sedentary" as const, age: 65 },
  ]) {
    const plan = planTargets(input);
    out.push(issueNote(plan, "metric") ?? "", issueNote(plan, "imperial") ?? "", floorNote(plan) ?? "");
  }
  return out.filter(Boolean);
}

describe("planner copy", () => {
  it("has no shame, loss-framed or appearance-promise words", () => {
    for (const line of allCopy()) expect(line).not.toMatch(BANNED);
  });

  it("every pace has an honest card, and faster gain mentions fat", () => {
    expect(paceCard("gain", PACE.gain.max)!.body).toMatch(/fat/);
    expect(paceCard("gain", PACE.gain.min)!.body).toMatch(/slow/);
    expect(paceCard("lose", PACE.lose.min)!.body).toMatch(/longer/);
    expect(paceCard("maintain", 0)).toBeNull();
  });

  it("shows the caps", () => {
    expect(capNote("lose")).toMatch(/1%/);
    expect(capNote("gain")).toMatch(/0\.5%/);
  });

  it("explains a floor when one was applied", () => {
    const floored = planTargets({ ...base, heightCm: 150, weightKg: 52, goalWeightKg: 48, pacePct: 1, activityLevel: "sedentary", age: 65 });
    expect(floored.flooredBy).not.toBeNull();
    expect(floorNote(floored)).toMatch(/stay at/);
    expect(floorNote(planTargets({ ...base, goal: "maintain" }))).toBeNull();
  });

  it("says why protein is where it is", () => {
    const lifting = planTargets({ ...base, goal: "gain", goalWeightKg: 75, lifts: "3-4" });
    expect(proteinCard(lifting, "3-4", "metric", 70).body).toMatch(/three or four times a week/);
    expect(proteinCard(planTargets(base), "none", "metric", 70).body).toMatch(/keep muscle/);
  });

  it("offers the healthy minimum for a too-low goal, in the user's units", () => {
    const plan = planTargets({ ...base, goalWeightKg: 45 });
    expect(issueNote(plan, "metric")).toMatch(/50\.4 kg|50\.\d kg/);
    expect(issueNote(plan, "imperial")).toMatch(/\d+ lb/);
  });

  it("durations read as estimates", () => {
    expect(durationWords(1)).toBe("About a week");
    expect(durationWords(6)).toBe("About 6 weeks");
    expect(durationWords(26)).toBe("About 6 months");
    expect(durationWords(150)).toBe("Over two years");
  });
});
