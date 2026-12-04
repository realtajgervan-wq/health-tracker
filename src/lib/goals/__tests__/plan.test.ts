import { describe, expect, it } from "vitest";
import {
  bmi,
  CALORIE_FLOOR,
  editorBounds,
  editTargets,
  kcalFromMacros,
  PACE,
  paceBand,
  planTargets,
  proteinPerKg,
  splitMacros,
  storedRate,
  type PlanInput,
} from "../plan";
import { mifflinStJeor } from "../suggest";

const LB = 0.45359237;

const lifter: PlanInput = {
  age: 25,
  sex: "male",
  heightCm: 180,
  weightKg: 175 * LB, // 79.4 kg
  activityLevel: "moderate",
  lifts: "3-4",
  goal: "gain",
  goalWeightKg: 185 * LB,
  pacePct: PACE.gain.presets.moderate,
  maintenanceKcal: null,
};

const woman: PlanInput = {
  age: 34,
  sex: "female",
  heightCm: 165,
  weightKg: 72,
  activityLevel: "light",
  lifts: "none",
  goal: "lose",
  goalWeightKg: 65,
  pacePct: PACE.lose.presets.moderate,
  maintenanceKcal: null,
};

describe("planTargets: the sanity case", () => {
  it("175 lb lifting male gaining gets 150-190 g protein and a bulk-level carb target", () => {
    const p = planTargets(lifter);
    expect(p.targets.protein_g).toBeGreaterThanOrEqual(150);
    expect(p.targets.protein_g).toBeLessThanOrEqual(190);
    expect(p.targets.protein_g).not.toBeCloseTo(112, -1);
    // Surplus over maintenance, carbs carry most of it.
    expect(p.targets.kcal).toBeGreaterThan(p.maintenance);
    expect(p.targets.carbs_g).toBeGreaterThan(330);
    expect(p.targets.fat_g).toBeGreaterThanOrEqual(Math.ceil(0.7 * lifter.weightKg));
  });

  it("macros sum to the calories (within rounding)", () => {
    for (const input of [lifter, woman, { ...lifter, goal: "maintain" as const }]) {
      const t = planTargets(input).targets;
      expect(Math.abs(kcalFromMacros(t) - t.kcal)).toBeLessThan(10);
    }
  });
});

describe("maintenance and calories", () => {
  it("maintenance = Mifflin-St Jeor × activity factor", () => {
    const p = planTargets({ ...lifter, goal: "maintain" });
    expect(p.maintenance).toBeCloseTo(mifflinStJeor(lifter) * 1.55, 5);
    expect(p.maintenanceSource).toBe("estimate");
    expect(p.targets.kcal).toBe(Math.round(p.maintenance / 10) * 10);
    expect(p.kgPerWeek).toBe(0);
  });

  it("uses the person's own maintenance when given", () => {
    const p = planTargets({ ...lifter, goal: "maintain", maintenanceKcal: 3100 });
    expect(p.maintenanceSource).toBe("yours");
    expect(p.targets.kcal).toBe(3100);
  });

  it("ignores an implausible maintenance figure", () => {
    expect(planTargets({ ...lifter, maintenanceKcal: 200 }).maintenanceSource).toBe("estimate");
  });

  it("pace drives the surplus/deficit at ~7,700 kcal per kg", () => {
    const p = planTargets({ ...woman, maintenanceKcal: 2400 });
    const weeklyKg = woman.weightKg * 0.005;
    expect(p.targets.kcal).toBeCloseTo(2400 - (weeklyKg * 7700) / 7, -1);
    expect(p.kgPerWeek).toBeCloseTo(-weeklyKg, 1);
  });

  it("a faster gain means more calories", () => {
    const slow = planTargets({ ...lifter, pacePct: PACE.gain.presets.slow });
    const fast = planTargets({ ...lifter, pacePct: PACE.gain.presets.fast });
    expect(fast.targets.kcal).toBeGreaterThan(slow.targets.kcal);
    expect(fast.weeksToGoal!).toBeLessThan(slow.weeksToGoal!);
  });
});

describe("protein", () => {
  it("is 1.6-2.2 g/kg, higher on a cut and when lifting", () => {
    expect(proteinPerKg("maintain", "none")).toBe(1.6);
    expect(proteinPerKg("gain", "none")).toBe(1.6);
    expect(proteinPerKg("lose", "none")).toBeCloseTo(1.8);
    expect(proteinPerKg("gain", "3-4")).toBeCloseTo(2.0);
    expect(proteinPerKg("lose", "3-4")).toBeCloseTo(2.2);
    expect(proteinPerKg("lose", "5+")).toBeCloseTo(2.2);
  });

  it("uses a reference weight for BMI ≥ 30 so it isn't oversized", () => {
    const big = { ...woman, weightKg: 120, goalWeightKg: 100 };
    const p = planTargets(big);
    expect(bmi(120, 165)).toBeGreaterThan(30);
    expect(p.referenceKg).toBeLessThan(120);
    expect(p.targets.protein_g).toBeLessThan(1.8 * 120);
  });
});

describe("guardrails", () => {
  it("under 18: maintenance only, no goal weight, no pace", () => {
    const p = planTargets({ ...lifter, age: 16 });
    expect(p.issue).toBe("minor");
    expect(p.goal).toBe("maintain");
    expect(p.goalWeightKg).toBeNull();
    expect(p.pacePct).toBe(0);
    expect(p.targets.kcal).toBe(Math.round(p.maintenance / 10) * 10);
    expect(p.projection).toEqual([]);
    expect(storedRate(p)).toBeNull();
  });

  it("caps loss at 1%/week and gain at 0.5%/week, and says so", () => {
    const loss = planTargets({ ...woman, pacePct: 2 });
    expect(loss.pacePct).toBe(1);
    expect(loss.paceCapped).toBe(true);
    expect(loss.paceCapPct).toBe(1);
    const gain = planTargets({ ...lifter, pacePct: 1.5 });
    expect(gain.pacePct).toBe(0.5);
    expect(gain.paceCapped).toBe(true);
    expect(planTargets(lifter).paceCapped).toBe(false);
  });

  it("never goes below the sex floor or BMR", () => {
    const small: PlanInput = {
      ...woman,
      age: 60,
      heightCm: 152,
      weightKg: 55,
      goalWeightKg: 50,
      activityLevel: "sedentary",
      pacePct: 1,
    };
    const p = planTargets(small);
    expect(p.targets.kcal).toBeGreaterThanOrEqual(CALORIE_FLOOR.female);
    expect(p.targets.kcal).toBeGreaterThanOrEqual(Math.round(p.bmr));
    expect(p.flooredBy).not.toBeNull();
    // The floor slows the plan; the projection uses the real pace.
    expect(Math.abs(p.kgPerWeek)).toBeLessThan(55 * 0.01);

    const man = planTargets({ ...small, sex: "male" });
    expect(man.targets.kcal).toBeGreaterThanOrEqual(CALORIE_FLOOR.male);
  });

  it("rejects a loss goal under BMI 18.5, kindly falling back", () => {
    const p = planTargets({ ...woman, goalWeightKg: 45 });
    expect(p.issue).toBe("goal_below_healthy");
    expect(p.goalWeightKg).toBeNull();
    expect(p.minHealthyKg).toBeCloseTo(18.5 * 1.65 * 1.65, 0);
    expect(bmi(p.minHealthyKg, 165)).toBeGreaterThanOrEqual(18.5);
  });

  it("no loss plan when BMI is already under 18.5", () => {
    const p = planTargets({ ...woman, weightKg: 48, goalWeightKg: 45 });
    expect(p.issue).toBe("low_bmi_now");
    expect(p.goal).toBe("maintain");
    expect(p.targets.kcal).toBeGreaterThanOrEqual(Math.round(p.maintenance / 10) * 10 - 10);
  });

  it("flags a goal weight on the wrong side of the chosen direction", () => {
    expect(planTargets({ ...woman, goalWeightKg: 80 }).issue).toBe("goal_wrong_side");
    expect(planTargets({ ...lifter, goalWeightKg: 70 }).issue).toBe("goal_wrong_side");
  });
});

describe("time to goal and projection", () => {
  it("estimates weeks and projects weekly, ending at the goal", () => {
    const p = planTargets(woman);
    expect(p.weeksToGoal).not.toBeNull();
    expect(p.weeksToGoal!).toBeCloseTo(7 / Math.abs(p.kgPerWeek), 5);
    expect(p.projection[0]).toEqual({ week: 0, kg: 72 });
    expect(p.projection.at(-1)!.kg).toBeCloseTo(65, 5);
    for (let i = 1; i < p.projection.length; i++) {
      expect(p.projection[i].kg).toBeLessThanOrEqual(p.projection[i - 1].kg);
    }
  });

  it("no goal weight → no estimate", () => {
    const p = planTargets({ ...woman, goalWeightKg: null });
    expect(p.weeksToGoal).toBeNull();
    expect(p.projection).toEqual([]);
  });
});

describe("customising", () => {
  const base = planTargets(lifter);

  it("editing a macro re-sums the calories", () => {
    const t = editTargets(base.targets, "protein_g", base.targets.protein_g + 20, base.floor);
    expect(t.kcal).toBe(kcalFromMacros(t));
    expect(t.kcal).toBeGreaterThan(kcalFromMacros(base.targets));
  });

  it("editing calories moves carbs and keeps protein and fat", () => {
    const t = editTargets(base.targets, "kcal", base.targets.kcal - 300, base.floor);
    expect(t.protein_g).toBe(base.targets.protein_g);
    expect(t.fat_g).toBe(base.targets.fat_g);
    expect(t.carbs_g).toBeLessThan(base.targets.carbs_g);
    expect(t.kcal).toBe(kcalFromMacros(t));
  });

  it("can't be edited below the calorie floor", () => {
    const low = editTargets(base.targets, "kcal", 400, base.floor);
    expect(low.kcal).toBeGreaterThanOrEqual(base.floor);
    const noCarbs = editTargets(base.targets, "carbs_g", 0, base.floor);
    expect(noCarbs.kcal).toBeGreaterThanOrEqual(base.floor);
  });

  it("editor bounds keep protein ≥ 1.6 g/kg and fat ≥ 0.7 g/kg in a gain plan", () => {
    const b = editorBounds(base, lifter.weightKg);
    expect(b.protein.min).toBeGreaterThanOrEqual(Math.floor(1.6 * lifter.weightKg) - 5);
    expect(b.fat.min).toBe(Math.ceil(0.7 * lifter.weightKg));
    expect(b.kcal.min).toBe(base.floor);
  });
});

describe("helpers", () => {
  it("splitMacros gives carbs the remainder and never goes negative", () => {
    const t = splitMacros(1200, 200, 60);
    expect(t.carbs_g).toBeGreaterThanOrEqual(0);
    expect(t.fat_g).toBeGreaterThanOrEqual(60);
  });

  it("paceBand names in-between paces", () => {
    expect(paceBand("gain", 0.1)).toBe("slow");
    expect(paceBand("gain", 0.25)).toBe("moderate");
    expect(paceBand("gain", 0.5)).toBe("fast");
    expect(paceBand("lose", 0.6)).toBe("moderate");
  });

  it("storedRate is %/week for both directions", () => {
    expect(storedRate(planTargets(lifter))).toBe(0.25);
    expect(storedRate(planTargets(woman))).toBe(0.5);
  });
});
