import { describe, expect, it } from "vitest";
import {
  bmi,
  CALORIE_FLOOR,
  editorBounds,
  editTargets,
  GAIN_PACE,
  kcalFromMacros,
  KG_PER_LB,
  leanEstimateKg,
  planTargets,
  PROTEIN_G_PER_LB,
  typicalGainPctPerMonth,
  WEEKS_PER_MONTH,
  type PlanInput,
} from "../plan";
import { proteinPresets } from "../planCopy";
import { BULK_MAX_PCT_PER_WEEK, CUT_MAX_PCT_PER_WEEK } from "@/lib/progress/coach";
import { mifflinStJeor } from "../suggest";

const lb = (n: number) => n * KG_PER_LB;

/** 155 lb lifter aiming for 170 lb, 4 days a week. */
const builder: PlanInput = {
  age: 24,
  sex: "male",
  heightCm: 178,
  weightKg: lb(155),
  activityLevel: "moderate",
  liftDays: 4,
  experience: "new",
  goal: "build",
  goalWeightKg: lb(170),
  pace: null,
  proteinBase: null,
  proteinGPerLb: null,
  maintenanceKcal: null,
};

const loser: PlanInput = {
  ...builder,
  age: 34,
  sex: "female",
  heightCm: 165,
  weightKg: 72,
  activityLevel: "light",
  liftDays: 0,
  goal: "lose",
  goalWeightKg: 65,
};

const sumKcal = (t: { protein_g: number; carbs_g: number; fat_g: number }) => kcalFromMacros(t);

describe("muscle gain: 155 lb → 170 lb", () => {
  const beginner = planTargets({ ...builder, experience: "new" });
  const intermediate = planTargets({ ...builder, experience: "some" });
  const advanced = planTargets({ ...builder, experience: "seasoned" });

  it("beginner and advanced lifters get different default paces, from the guidance bands", () => {
    expect(beginner.pace.value).toBe(GAIN_PACE.new.default);
    expect(advanced.pace.value).toBe(GAIN_PACE.seasoned.default);
    expect(beginner.pace.value).toBeGreaterThan(intermediate.pace.value);
    expect(intermediate.pace.value).toBeGreaterThan(advanced.pace.value);
    for (const [plan, exp] of [
      [beginner, "new"],
      [intermediate, "some"],
      [advanced, "seasoned"],
    ] as const) {
      expect(plan.pace.value).toBeGreaterThanOrEqual(GAIN_PACE[exp].min);
      expect(plan.pace.value).toBeLessThanOrEqual(GAIN_PACE[exp].max);
      expect(plan.pace.inGuidance).toBe(true);
      expect(plan.pace.unit).toBe("month");
    }
  });

  it("guidance bands are 1-1.5%, 0.5-1% and 0.25-0.5% a month", () => {
    expect(GAIN_PACE.new).toMatchObject({ min: 1, max: 1.5 });
    expect(GAIN_PACE.some).toMatchObject({ min: 0.5, max: 1 });
    expect(GAIN_PACE.seasoned).toMatchObject({ min: 0.25, max: 0.5 });
  });

  it("sizes the surplus from the pace at ~7,700 kcal/kg and reports it as % of maintenance", () => {
    for (const plan of [beginner, intermediate, advanced]) {
      const expected = (builder.weightKg * (plan.pace.value / WEEKS_PER_MONTH / 100) * 7700) / 7;
      expect(Math.abs(plan.energy.delta - expected)).toBeLessThan(10);
      expect(plan.energy.deltaPct).toBeCloseTo((plan.energy.delta / plan.maintenance) * 100, 5);
    }
    expect(beginner.energy.delta).toBeGreaterThan(advanced.energy.delta);
    expect(beginner.energy.deltaPct).toBeGreaterThan(5);
    expect(beginner.energy.deltaPct).toBeLessThan(15);
  });

  it("the weekly cap is a safety limit, never the default", () => {
    const capMonth = BULK_MAX_PCT_PER_WEEK * WEEKS_PER_MONTH;
    for (const plan of [beginner, intermediate, advanced]) {
      expect(plan.pace.cap).toBeCloseTo(capMonth, 5);
      expect(plan.pace.value).toBeLessThan(capMonth);
      expect(plan.pace.capped).toBe(false);
    }
    const pushed = planTargets({ ...builder, pace: 5 });
    expect(pushed.pace.capped).toBe(true);
    expect(pushed.pace.pctPerWeek).toBeLessThanOrEqual(BULK_MAX_PCT_PER_WEEK + 1e-9);
  });

  it("a beginner gets there sooner than an advanced lifter, shown as a range", () => {
    expect(beginner.weeksToGoal!).toBeLessThan(intermediate.weeksToGoal!);
    expect(intermediate.weeksToGoal!).toBeLessThan(advanced.weeksToGoal!);
    for (const plan of [beginner, intermediate]) {
      expect(plan.weeksRange!.fast!).toBeLessThan(plan.weeksToGoal!);
      expect(plan.weeksRange!.slow!).toBeGreaterThan(plan.weeksToGoal!);
    }
  });

  it("the projection decelerates (no straight line) and brackets a slower and faster path", () => {
    const pts = intermediate.projection;
    expect(pts.length).toBeGreaterThan(20);
    const step = (w: number) => pts[w].kg - pts[w - 1].kg;
    expect(step(1)).toBeGreaterThan(step(40));
    for (const pt of pts.slice(1, 40)) {
      expect(pt.slowKg).toBeLessThan(pt.kg);
      expect(pt.fastKg).toBeGreaterThan(pt.kg);
    }
    // Typical pace slows with training age.
    expect(typicalGainPctPerMonth(0.25)).toBeGreaterThan(typicalGainPctPerMonth(1));
    expect(typicalGainPctPerMonth(1)).toBeGreaterThan(typicalGainPctPerMonth(2));
    expect(typicalGainPctPerMonth(2)).toBeGreaterThan(typicalGainPctPerMonth(4));
    expect(pts.at(-1)!.kg).toBeCloseTo(builder.goalWeightKg!, 5);
  });

  it("faster gain means a smaller lean share; slower is leaner", () => {
    const slow = planTargets({ ...builder, pace: 0.8 });
    const fast = planTargets({ ...builder, pace: 2 });
    expect(slow.leanShare!.max).toBeGreaterThan(fast.leanShare!.max);
    expect(slow.leanShare!.min).toBeGreaterThan(fast.leanShare!.min);
    expect(slow.weeksToGoal!).toBeGreaterThan(fast.weeksToGoal!);
    expect(advanced.leanShare!.max).toBeLessThan(beginner.leanShare!.max);
    // Always a range, never one number.
    expect(beginner.leanShare!.max).toBeGreaterThan(beginner.leanShare!.min);
  });

  it("stores %/week for the coach, and lean_bulk mode", () => {
    expect(beginner.mode).toBe("lean_bulk");
    expect(beginner.storedRate).toBeCloseTo(GAIN_PACE.new.default / WEEKS_PER_MONTH, 2);
  });
});

describe("protein", () => {
  it("presets match their formulas on current weight", () => {
    const plan = planTargets(builder);
    const presets = Object.fromEntries(proteinPresets(plan).map((p) => [p.id, p.gPerLb]));
    expect(presets).toEqual({ min: 0.73, recommended: 0.9, high: 1 });
    for (const [gPerLb, grams] of [
      [0.73, Math.round(0.73 * 155)],
      [0.9, Math.round(0.9 * 155)],
      [1, 155],
    ] as const) {
      const p = planTargets({ ...builder, proteinGPerLb: gPerLb });
      expect(p.protein.grams).toBe(grams);
      expect(p.targets.protein_g).toBe(grams);
    }
    // Default is "recommended", about 0.9 g/lb.
    expect(plan.protein.grams).toBe(Math.round(0.9 * 155));
  });

  it("can be based on goal weight", () => {
    const p = planTargets({ ...builder, proteinBase: "goal" });
    expect(p.protein.base).toBe("goal");
    expect(p.protein.grams).toBe(Math.round(0.9 * 170));
  });

  it("falls back to current weight when there's no goal weight to base it on", () => {
    const p = planTargets({ ...builder, goalWeightKg: null, proteinBase: "goal" });
    expect(p.protein.base).toBe("current");
  });

  it("the evidence minimum is ~1.6 g/kg and the high preset ~1 g/lb", () => {
    expect(PROTEIN_G_PER_LB.evidenceMin / KG_PER_LB).toBeCloseTo(1.6, 1);
    expect(PROTEIN_G_PER_LB.high).toBe(1);
  });

  it("a lean estimate sits below current weight for a higher body weight, and defaults on at BMI 30+", () => {
    const heavy = { ...loser, weightKg: 110, heightCm: 175, goalWeightKg: 95 };
    expect(bmi(heavy.weightKg, heavy.heightCm)).toBeGreaterThan(30);
    expect(leanEstimateKg("female", 110, 175)).toBeLessThan(110);
    const p = planTargets(heavy);
    expect(p.protein.base).toBe("lean");
    expect(p.protein.baseKg).toBeLessThan(110);
  });

  it("never goes below 1.6 g/kg (of reference weight) in a training goal, even on the lean base", () => {
    const p = planTargets({ ...builder, proteinBase: "lean", proteinGPerLb: 0.5 });
    expect(p.protein.gPerLb).toBe(PROTEIN_G_PER_LB.evidenceMin);
    expect(p.protein.grams).toBeGreaterThanOrEqual(Math.round(1.6 * builder.weightKg));
  });
});

describe("fat and carbs", () => {
  const cases: PlanInput[] = [
    builder,
    { ...builder, experience: "seasoned" },
    loser,
    { ...loser, pace: 1 },
    { ...builder, goal: "track" },
    { ...builder, goal: "recomp" },
  ];

  it("fat is at least ~0.3 g/lb and at least 20% of calories", () => {
    for (const input of cases) {
      const p = planTargets(input);
      expect(p.targets.fat_g).toBeGreaterThanOrEqual(Math.floor(0.3 * (input.weightKg / KG_PER_LB)));
      expect(p.targets.fat_g * 9).toBeGreaterThanOrEqual(0.2 * p.targets.kcal - 9);
    }
  });

  it("carbs fill the rest and macros add up to the calories", () => {
    for (const input of cases) {
      const t = planTargets(input).targets;
      expect(Math.abs(sumKcal(t) - t.kcal)).toBeLessThanOrEqual(6);
    }
  });

  it("keeps a training carb minimum when there's room", () => {
    const p = planTargets(builder);
    expect(p.carbs.minG).toBe(Math.round(2 * builder.weightKg));
    expect(p.targets.carbs_g).toBeGreaterThanOrEqual(p.carbs.minG);
  });

  it("isn't one fixed split: the split changes with goal and pace", () => {
    const share = (input: PlanInput) => {
      const t = planTargets(input).targets;
      return Math.round((t.protein_g * 4 * 100) / t.kcal);
    };
    expect(new Set([share(builder), share(loser), share({ ...loser, pace: 1 })]).size).toBeGreaterThan(1);
  });
});

describe("lose and maintain still work", () => {
  it("loss uses %/week, defaults to 0.5%, and caps at 1%", () => {
    const p = planTargets(loser);
    expect(p.goal).toBe("lose");
    expect(p.mode).toBe("cut");
    expect(p.pace.unit).toBe("week");
    expect(p.pace.value).toBe(0.5);
    expect(p.energy.delta).toBeLessThan(0);
    expect(p.pace.kgPerWeek).toBeLessThan(0);
    const fast = planTargets({ ...loser, pace: 3 });
    expect(fast.pace.capped).toBe(true);
    expect(fast.pace.pctPerWeek).toBe(CUT_MAX_PCT_PER_WEEK);
    expect(p.weeksToGoal).not.toBeNull();
  });

  it("track and recomp sit at maintenance with no goal weight", () => {
    for (const goal of ["track", "recomp"] as const) {
      const p = planTargets({ ...builder, goal });
      expect(p.energy.delta).toBe(0);
      expect(p.goalWeightKg).toBeNull();
      expect(p.projection).toEqual([]);
      expect(p.mode).toBe("maintain");
    }
    expect(planTargets({ ...builder, goal: "recomp" }).goal).toBe("recomp");
  });

  it("uses their own maintenance when given and valid", () => {
    expect(planTargets({ ...builder, maintenanceKcal: 3000 }).maintenance).toBe(3000);
    expect(planTargets({ ...builder, maintenanceKcal: 3000 }).maintenanceSource).toBe("yours");
    expect(planTargets({ ...builder, maintenanceKcal: 50 }).maintenanceSource).toBe("estimate");
  });
});

describe("guardrails", () => {
  it("under 18: maintenance only, no goal weight, no pace, no projection", () => {
    for (const goal of ["build", "lose", "recomp", "track"] as const) {
      const p = planTargets({ ...builder, age: 16, goal });
      expect(p.issue).toBe("minor");
      expect(p.goal).toBe("maintain");
      expect(p.goalWeightKg).toBeNull();
      expect(p.pace.value).toBe(0);
      expect(p.energy.delta).toBe(0);
      expect(p.projection).toEqual([]);
      expect(p.storedRate).toBeNull();
    }
  });

  it("calories never go below 1,500 (men) / 1,200 (women) or below BMR", () => {
    const small: PlanInput = {
      ...loser,
      age: 62,
      heightCm: 150,
      weightKg: 50,
      activityLevel: "sedentary",
      goalWeightKg: 46,
      pace: 1,
    };
    const p = planTargets(small);
    expect(p.targets.kcal).toBeGreaterThanOrEqual(CALORIE_FLOOR.female);
    expect(p.energy.flooredBy).not.toBeNull();
    // At or above maintenance, it doesn't pretend to be a loss plan.
    expect(p.pace.kgPerWeek).toBeLessThanOrEqual(0);
    expect(p.energy.delta).toBeLessThanOrEqual(0);

    const man = planTargets({ ...small, sex: "male" });
    expect(man.targets.kcal).toBeGreaterThanOrEqual(CALORIE_FLOOR.male);

    const big = planTargets({ ...loser, sex: "male", heightCm: 195, weightKg: 140, age: 25, activityLevel: "sedentary", pace: 1, goalWeightKg: 110 });
    const bmr = mifflinStJeor({ sex: "male", age: 25, heightCm: 195, weightKg: 140 });
    expect(big.targets.kcal).toBeGreaterThanOrEqual(bmr);
  });

  it("no loss goal under BMI 18.5, and no loss plan when already under it", () => {
    const low = planTargets({ ...loser, goalWeightKg: 45 });
    expect(low.issue).toBe("goal_below_healthy");
    expect(low.goalWeightKg).toBeNull();
    expect(bmi(low.minHealthyKg, loser.heightCm)).toBeGreaterThanOrEqual(18.5);

    const under = planTargets({ ...loser, weightKg: 49, goalWeightKg: 46 });
    expect(under.issue).toBe("low_bmi_now");
    expect(under.goal).toBe("maintain");
    expect(under.energy.delta).toBe(0);
  });

  it("a goal on the wrong side is set aside, not planned", () => {
    expect(planTargets({ ...loser, goalWeightKg: 80 }).issue).toBe("goal_wrong_side");
    expect(planTargets({ ...builder, goalWeightKg: lb(150) }).issue).toBe("goal_wrong_side");
    expect(planTargets({ ...builder, goalWeightKg: lb(150) }).weeksToGoal).toBeNull();
  });
});

describe("editing", () => {
  const plan = planTargets(builder);
  const bounds = editorBounds(plan);

  it("editor bounds keep the floors", () => {
    expect(bounds.kcal.min).toBe(plan.energy.floor);
    expect(bounds.protein.min).toBeGreaterThanOrEqual(plan.protein.floorG);
    expect(bounds.fat.min).toBe(plan.fat.floorG);
  });

  it("editing a macro re-sums calories; editing calories moves carbs", () => {
    const up = editTargets(plan.targets, "protein_g", plan.targets.protein_g + 20, plan.energy.floor);
    expect(up.kcal).toBe(sumKcal(up));
    expect(up.kcal).toBeGreaterThan(plan.targets.kcal - 6);
    const down = editTargets(plan.targets, "kcal", plan.targets.kcal - 200, plan.energy.floor);
    expect(down.protein_g).toBe(plan.targets.protein_g);
    expect(down.carbs_g).toBeLessThan(plan.targets.carbs_g);
  });

  it("can't edit calories below the floor", () => {
    const low = editTargets(plan.targets, "kcal", 500, plan.energy.floor);
    expect(low.kcal).toBeGreaterThanOrEqual(plan.energy.floor - 4);
    const lowFat = editTargets({ ...plan.targets, carbs_g: 0 }, "fat_g", 10, plan.energy.floor);
    expect(lowFat.kcal).toBeGreaterThanOrEqual(plan.energy.floor);
  });
});
