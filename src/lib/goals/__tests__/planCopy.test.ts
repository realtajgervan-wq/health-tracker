import { describe, expect, it } from "vitest";
import { GAIN_PACE, GAIN_SLIDER, KG_PER_LB, LOSS_PACE, planTargets, type Experience, type MainGoal, type PlanInput } from "../plan";
import {
  capNote,
  durationWords,
  ESTIMATE_NOTE,
  floorNote,
  fuelCard,
  guidanceNote,
  issueNote,
  leanShareWords,
  NOT_MEDICAL,
  paceCard,
  proteinCard,
  rangeWords,
  SOURCES,
  surplusWords,
  whyTheseNumbers,
} from "../planCopy";

const base: PlanInput = {
  age: 30,
  sex: "female",
  heightCm: 165,
  weightKg: 70,
  activityLevel: "light",
  liftDays: 0,
  experience: "new",
  goal: "lose",
  goalWeightKg: 64,
  pace: 0.5,
  proteinBase: null,
  proteinGPerLb: null,
  maintenanceKcal: null,
};
const builder: PlanInput = { ...base, sex: "male", heightCm: 178, weightKg: 155 * KG_PER_LB, liftDays: 4, goal: "build", goalWeightKg: 170 * KG_PER_LB, pace: null };

// Shame, loss framing and appearance promises the guardrails forbid.
export const BANNED =
  /\b(fail|failed|bad|guilt|cheat|ruin|lazy|blew|shame|should have|toned|shredded|ripped|bikini|beach body|look better|look great|flatter|slim down|fix your body|transform your body|dream body|burn off|earn your|you'll lose|you lost|lost progress|guaranteed?)\b/i;

function allCopy(): string[] {
  const out: string[] = [ESTIMATE_NOTE, NOT_MEDICAL];
  const goals: MainGoal[] = ["build", "lose", "recomp", "track"];
  const exps: Experience[] = ["new", "some", "seasoned"];
  for (const goal of goals) {
    for (const experience of exps) {
      for (const liftDays of [0, 2, 5]) {
        const paces = goal === "build" ? [GAIN_SLIDER.min, null, GAIN_SLIDER.max] : goal === "lose" ? [LOSS_PACE.min, null, LOSS_PACE.max] : [null];
        for (const pace of paces) {
          const input = { ...(goal === "build" ? builder : base), goal, experience, liftDays, pace };
          const plan = planTargets(input);
          const c = paceCard(plan);
          if (c) out.push(c.title, c.body);
          out.push(guidanceNote(plan, experience) ?? "", capNote(plan.goal) ?? "", surplusWords(plan) ?? "", leanShareWords(plan) ?? "");
          for (const units of ["metric", "imperial"] as const) {
            const pc = proteinCard(plan, units, liftDays);
            out.push(pc.title, pc.body);
          }
          out.push(fuelCard(plan).body);
          for (const w of whyTheseNumbers(plan, experience)) out.push(w.title, w.body);
          if (plan.weeksRange) out.push(rangeWords(plan.weeksRange));
        }
      }
    }
  }
  for (const input of [
    { ...base, age: 16 },
    { ...base, weightKg: 48, goalWeightKg: 45 },
    { ...base, goalWeightKg: 45 },
    { ...base, goalWeightKg: 80 },
    { ...builder, goalWeightKg: 60 },
    { ...base, heightCm: 150, weightKg: 52, goalWeightKg: 48, pace: 1, activityLevel: "sedentary" as const, age: 65 },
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

  it("gain pace cards are honest: faster means more fat, slower takes longer", () => {
    expect(paceCard(planTargets({ ...builder, pace: 2 }))!.body).toMatch(/fat/);
    expect(paceCard(planTargets({ ...builder, pace: 0.3, experience: "some" }))!.body).toMatch(/slow/i);
    expect(paceCard(planTargets({ ...base, pace: 0.2 }))!.body).toMatch(/longer/);
    expect(paceCard(planTargets({ ...base, goal: "track" }))).toBeNull();
  });

  it("labels the experience pace bands as coaching guidance, not research", () => {
    const plan = planTargets(builder);
    expect(guidanceNote(plan, "new")).toMatch(/coaching guidance/);
    const why = whyTheseNumbers(plan, "new");
    const pace = why.find((w) => w.id === "pace")!;
    expect(pace.source.kind).toBe("coaching");
    expect(pace.body).toMatch(/not trials/);
    expect(pace.body).toMatch(new RegExp(`${GAIN_PACE.new.default}%`));
  });

  it("cites only the verified sources, and protein cites Morton 2018", () => {
    const plan = planTargets(builder);
    const research = whyTheseNumbers(plan, "new").filter((w) => w.source.kind === "research");
    const allowed = new Set<string>(Object.values(SOURCES).map((s) => s.url));
    for (const w of research) expect(allowed.has((w.source as { url: string }).url)).toBe(true);
    const protein = research.find((w) => w.id === "protein")!;
    expect((protein.source as { cite: string }).cite).toMatch(/Morton.*Br J Sports Med 2018/);
    expect(SOURCES.morton.url).toBe("https://doi.org/10.1136/bjsports-2017-097608");
  });

  it("explains protein as a range, with the honest ceiling", () => {
    const body = proteinCard(planTargets(builder), "imperial", 4).body;
    expect(body).toMatch(/1\.6–2\.2 g per kg/);
    expect(body).toMatch(/hasn't built extra muscle/);
    expect(body).toMatch(/money/);
    expect(body).toMatch(/0\.9 g per lb/);
  });

  it("shows the surplus as a % of maintenance, and the lean share as a range", () => {
    const plan = planTargets(builder);
    expect(surplusWords(plan)).toMatch(/surplus, \d+% of maintenance/);
    expect(leanShareWords(plan)).toMatch(/\d+–\d+%/);
    expect(surplusWords(planTargets({ ...base, goal: "track" }))).toBeNull();
  });

  it("shows the caps as safety limits", () => {
    expect(capNote("lose")).toMatch(/Safety limit: 1%/);
    expect(capNote("build")).toMatch(/0\.5%/);
    expect(capNote("maintain")).toBeNull();
  });

  it("explains a floor when one was applied", () => {
    const floored = planTargets({ ...base, heightCm: 150, weightKg: 52, goalWeightKg: 48, pace: 1, activityLevel: "sedentary", age: 65 });
    expect(floored.energy.flooredBy).not.toBeNull();
    expect(floorNote(floored)).toMatch(/lowest we'll suggest/);
    expect(floorNote(planTargets({ ...base, goal: "track" }))).toBeNull();
  });

  it("the under-18 note is warm and has no weight-change goal", () => {
    const note = issueNote(planTargets({ ...builder, age: 15 }), "imperial")!;
    expect(note).toMatch(/maintenance/);
    expect(note).toMatch(/growing/);
  });

  it("offers the healthy minimum for a too-low goal, in the user's units", () => {
    const plan = planTargets({ ...base, goalWeightKg: 45 });
    expect(issueNote(plan, "metric")).toMatch(/50\.\d kg/);
    expect(issueNote(plan, "imperial")).toMatch(/\d+ lb/);
  });

  it("durations read as estimates, and ranges as ranges", () => {
    expect(durationWords(1)).toBe("About a week");
    expect(durationWords(6)).toBe("About 6 weeks");
    expect(durationWords(26)).toBe("About 6 months");
    expect(durationWords(150)).toBe("Over two years");
    expect(rangeWords({ fast: 26, slow: 53 })).toBe("About 6–12 months");
    expect(rangeWords({ fast: 4, slow: 7 })).toBe("About 4–7 weeks");
    expect(rangeWords({ fast: 90, slow: null })).toMatch(/more than three years/);
  });
});
