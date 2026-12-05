import { describe, expect, it } from "vitest";
import { addDays } from "@/lib/date";
import type { DayMetric, SeriesPoint, WeekAggregate } from "@/lib/progress/types";
import {
  journey,
  milestones,
  nextMilestone,
  paceWords,
  recentPace,
  thenNow,
  weightJourney,
  type JourneyGoal,
  type PaceStatus,
} from "../journey";

const TODAY = "2026-12-04";

function day(date: string, o: Partial<DayMetric> = {}): DayMetric {
  return {
    date,
    macroPct: { kcal: 1, protein: 1, carbs: 1, fat: 1 },
    macroCompletion: 1,
    completeness: 0.5,
    coverage: 1,
    underMin: [],
    overMax: [],
    potassium_mg: null,
    sodium_mg: null,
    sodiumOverCeiling: null,
    hitProtein: true,
    hitCalories: true,
    ...o,
  };
}

/** n consecutive days ending today. */
function run(n: number, o: (i: number) => Partial<DayMetric> = () => ({})): DayMetric[] {
  return Array.from({ length: n }, (_, i) => day(addDays(TODAY, i - n + 1), o(i)));
}

/** Weigh-ins every other day from `start` kg, changing `perWeek` kg/week. */
function weighIns(days: number, start: number, perWeek: number): SeriesPoint[] {
  const pts: SeriesPoint[] = [];
  for (let i = 0; i < days; i += 2) {
    pts.push({ date: addDays(TODAY, i - days + 1), value: start + (perWeek / 7) * i });
  }
  return pts;
}

function agg(perDay: DayMetric[], raw: SeriesPoint[] = [], o: Partial<WeekAggregate> = {}): WeekAggregate {
  return {
    range: { from: "2000-01-01", to: TODAY, days: 0 },
    loggedDays: perDay.length,
    adherence: 1,
    perDay,
    weight: { raw, smoothed: raw, netChange: null },
    sleep: [],
    water: [],
    macroCompletionSeries: [],
    microCompletenessSeries: [],
    sleepAvg: null,
    waterAvg: null,
    avgDailyKcal: null,
    currentStreak: 0,
    longestStreak: 0,
    daysHitProtein: 0,
    daysHitCalories: 0,
    bestDay: null,
    knaAvg: null,
    daysOverSodium: 0,
    sodiumCeiling: 2300,
    ...o,
  };
}

const cut = (target: number | null, rate: number | null = 0.5): JourneyGoal => ({
  weightTargetKg: target,
  mode: "cut",
  targetRate: rate,
});

describe("journey basics", () => {
  it("counts the start day as day 1 and locked days as protein + calories", () => {
    const days = run(10, (i) => ({ hitCalories: i % 2 === 0 }));
    const j = journey(agg(days), cut(null), TODAY);
    expect(j.startedOn).toBe(addDays(TODAY, -9));
    expect(j.dayNumber).toBe(10);
    expect(j.daysLocked).toBe(5);
    expect(j.weight).toBeNull();
  });

  it("nothing logged → no start, day 0, first milestone next", () => {
    const j = journey(agg([]), cut(null), TODAY);
    expect(j.startedOn).toBeNull();
    expect(j.dayNumber).toBe(0);
    expect(j.milestones).toEqual([]);
    expect(j.next?.label).toBe("7 days logged");
  });
});

describe("weight journey", () => {
  it("measures progress toward the target from the first trend point", () => {
    const raw = weighIns(56, 90, -0.5); // 90 kg falling 0.5 kg/week for 8 weeks
    const w = weightJourney(agg(run(56), raw), cut(84), TODAY)!;
    expect(w.direction).toBe("down");
    expect(w.totalKg).toBeCloseTo(6);
    expect(w.coveredKg).toBeCloseTo(90 - raw.at(-1)!.value);
    expect(w.fraction).toBeGreaterThan(0.5);
    expect(w.fraction).toBeLessThan(0.7);
    expect(w.reached).toBe(false);
  });

  it("works upward for a lean bulk target too", () => {
    const raw = weighIns(56, 70, 0.25);
    const w = weightJourney(agg(run(56), raw), { weightTargetKg: 74, mode: "lean_bulk", targetRate: 0.35 }, TODAY)!;
    expect(w.direction).toBe("up");
    expect(w.coveredKg).toBeGreaterThan(1.5);
    expect(w.pace?.status).toBe("on_plan"); // 0.25 kg/wk vs 0.35%/wk of ~72 kg ≈ 0.25 kg/wk
  });

  it("on plan: projects a date; slower and faster are named plainly", () => {
    // 0.5%/wk of ~87 kg ≈ 0.43 kg/wk planned.
    const on = weightJourney(agg(run(56), weighIns(56, 90, -0.45)), cut(80), TODAY)!;
    expect(on.pace?.status).toBe("on_plan");
    expect(on.projectedOn).not.toBeNull();
    expect(on.projectedOn! > TODAY).toBe(true);

    const slow = weightJourney(agg(run(56), weighIns(56, 90, -0.15)), cut(80), TODAY)!;
    expect(slow.pace?.status).toBe("slower");

    const fast = weightJourney(agg(run(56), weighIns(56, 90, -1.2)), cut(70), TODAY)!;
    expect(fast.pace?.status).toBe("faster");
  });

  it("steady and away never project a date", () => {
    const steady = weightJourney(agg(run(56), weighIns(56, 90, 0)), cut(80), TODAY)!;
    expect(steady.pace?.status).toBe("steady");
    expect(steady.projectedOn).toBeNull();

    const away = weightJourney(agg(run(56), weighIns(56, 90, 0.4)), cut(80), TODAY)!;
    expect(away.pace?.status).toBe("away");
    expect(away.projectedOn).toBeNull();
  });

  it("maintain has no planned rate: toward the target is just 'toward'", () => {
    const w = weightJourney(
      agg(run(56), weighIns(56, 90, -0.4)),
      { weightTargetKg: 85, mode: "maintain", targetRate: null },
      TODAY,
    )!;
    expect(w.pace?.planKgPerWeek).toBeNull();
    expect(w.pace?.status).toBe("toward");
  });

  it("sparse recent weigh-ins → no pace (mirrors the coach's minimums)", () => {
    const raw = [
      { date: addDays(TODAY, -60), value: 90 },
      { date: addDays(TODAY, -3), value: 88 },
      { date: TODAY, value: 87.9 },
    ];
    expect(recentPace(raw, TODAY)).toBeNull();
    expect(weightJourney(agg(run(10), raw), cut(80), TODAY)!.pace).toBeNull();
  });

  it("reached: fraction 1 and no pace", () => {
    const w = weightJourney(agg(run(56), weighIns(56, 90, -1)), cut(85), TODAY)!;
    expect(w.reached).toBe(true);
    expect(w.fraction).toBe(1);
    expect(w.pace).toBeNull();
  });
});

describe("then vs now", () => {
  it("needs 8 weeks of history", () => {
    const days = run(40);
    expect(thenNow(days, days[0].date, TODAY)).toBeNull();
  });

  it("compares the first and last four weeks", () => {
    const days = run(70, (i) => ({ hitProtein: i >= 42, completeness: i < 28 ? 0.4 : 0.8 }));
    const t = thenNow(days, days[0].date, TODAY)!;
    expect(t.protein).toEqual({ then: 0, now: 1 });
    expect(t.micros?.then).toBeCloseTo(0.4);
    expect(t.micros?.now).toBeCloseTo(0.8);
  });
});

describe("milestones", () => {
  it("dates showing-up milestones and orders them", () => {
    const days = run(31, (i) => ({ hitCalories: i >= 3 }));
    const m = milestones(days, null);
    expect(m.map((x) => x.id)).toEqual(["start", "lock-1", "logged-7", "streak-7", "logged-30", "streak-30"]);
    expect(m.find((x) => x.id === "lock-1")?.date).toBe(days[3].date);
  });

  it("next milestone is the closest one", () => {
    expect(nextMilestone(5, 5, 5)).toMatchObject({ label: "7 days logged", remaining: "2 more days logged" });
    expect(nextMilestone(29, 12, 2)?.label).toBe("30 days logged");
    expect(nextMilestone(400, 40, 3)).toBeNull();
  });
});

describe("guardrails", () => {
  it("pace words never praise or shame", () => {
    const all: PaceStatus[] = ["on_plan", "slower", "faster", "toward", "steady", "away"];
    for (const s of all) {
      expect(paceWords(s)).not.toMatch(/great|amazing|well done|good job|behind|fail|falling|bad|lost|gained/i);
    }
  });
});
