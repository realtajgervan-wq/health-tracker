import { describe, expect, it } from "vitest";
import { addDays } from "@/lib/date";
import type { DayMetric, SeriesPoint, WeekAggregate } from "@/lib/progress/types";
import { journey, type JourneyGoal } from "@/lib/journey/journey";
import type { CoachApplied } from "@/lib/progress/coachHistory";
import { detectMoments, planWrapped, MAX_MOMENTS, type Moment, type MomentInput } from "../moments";
import { hashString, pick } from "../seed";
import type { SeenLedger } from "../seen";

const TODAY = "2026-12-04";
const FROM = addDays(TODAY, -6);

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

function agg(perDay: DayMetric[], o: Partial<WeekAggregate> = {}): WeekAggregate {
  return {
    range: { from: "2000-01-01", to: TODAY, days: 0 },
    loggedDays: perDay.length,
    adherence: 1,
    perDay,
    weight: { raw: [], smoothed: [], netChange: null },
    sleep: [],
    water: [],
    macroCompletionSeries: [],
    microCompletenessSeries: [],
    sleepAvg: null,
    waterAvg: null,
    avgDailyKcal: null,
    currentStreak: 0,
    longestStreak: 0,
    daysHitProtein: perDay.filter((d) => d.hitProtein).length,
    daysHitCalories: perDay.filter((d) => d.hitCalories).length,
    bestDay: null,
    knaAvg: null,
    daysOverSodium: 0,
    sodiumCeiling: 2300,
    ...o,
  };
}

/** Days `fromBack`..`toBack` days before today (inclusive), shaped by `o`. */
function span(fromBack: number, toBack: number, o: (date: string) => Partial<DayMetric> = () => ({})): DayMetric[] {
  const out: DayMetric[] = [];
  for (let k = fromBack; k >= toBack; k--) {
    const date = addDays(TODAY, -k);
    out.push(day(date, o(date)));
  }
  return out;
}

const GOAL: JourneyGoal = { weightTargetKg: null, mode: "maintain", targetRate: null };

function input(all: DayMetric[], o: Partial<MomentInput> & { allOver?: Partial<WeekAggregate> } = {}): MomentInput {
  const allAgg = agg(all, o.allOver);
  const weekDays = all.filter((d) => d.date >= FROM);
  const week = agg(weekDays, { range: { from: FROM, to: TODAY, days: 7 }, ...o.allOver });
  return {
    week,
    all: allAgg,
    journey: journey(allAgg, GOAL, TODAY),
    goal: GOAL,
    coachHistory: [],
    seen: {},
    ...o,
  };
}

const types = (ms: Moment[]) => ms.map((m) => m.type);

describe("seed", () => {
  it("is stable and spreads", () => {
    expect(hashString("2026-11-28")).toBe(hashString("2026-11-28"));
    const picks = new Set(Array.from({ length: 20 }, (_, i) => pick(["a", "b", "c", "d"], addDays(TODAY, -7 * i), "x")));
    expect(picks.size).toBeGreaterThan(1);
  });
});

describe("detectors", () => {
  it("finds a protein-week record only with enough history", () => {
    // 3 earlier weeks with 3 protein days; this week 6.
    const earlier = span(27, 7, (d) => ({ hitProtein: Number(d.slice(-2)) % 7 < 3, hitCalories: false }));
    const week = span(6, 0, (d) => ({ hitProtein: d !== TODAY, hitCalories: false }));
    expect(types(detectMoments(input([...earlier, ...week])))).toContain("record-protein-week");
    // No history: no record.
    expect(types(detectMoments(input(week)))).not.toContain("record-protein-week");
  });

  it("flags a first 7/7 week, and not a repeat one", () => {
    const sparse = span(20, 7).filter((_, i) => i % 2 === 0);
    expect(types(detectMoments(input([...sparse, ...span(6, 0)])))).toContain("first-full-week");
    expect(types(detectMoments(input([...span(13, 7), ...span(6, 0)])))).not.toContain("first-full-week");
  });

  it("only compares when this week is up", () => {
    const lastUp = [...span(13, 7), ...span(6, 0, () => ({ hitProtein: false }))];
    expect(types(detectMoments(input(lastUp))).filter((t) => t.startsWith("up-"))).toEqual([]);
    const thisUp = [...span(13, 7, () => ({ hitProtein: false })), ...span(6, 0)];
    expect(types(detectMoments(input(thisUp)))).toContain("up-protein");
  });

  it("welcomes back after a 3+ day gap, warmly", () => {
    const all = [...span(20, 10), ...span(3, 0)];
    const m = detectMoments(input(all)).find((x) => x.type === "welcome-back");
    expect(m).toBeDefined();
    expect(`${m!.title} ${m!.detail}`).not.toMatch(/miss|broke|lost|fail/i);
  });

  it("spotlights a nutrient that stopped coming up short", () => {
    const all = [
      ...span(13, 7, () => ({ underMin: ["fiber_g"] })),
      ...span(6, 0, () => ({ underMin: [] })),
    ];
    const m = detectMoments(input(all)).find((x) => x.type === "spotlight");
    expect(m?.spotlight?.label).toBe("fiber");
    expect(m?.spotlight?.foods.length).toBeGreaterThan(0);
  });

  it("claims no records or streak bests in a first week", () => {
    const ts = types(detectMoments(input(span(6, 0))));
    expect(ts.filter((t) => t.startsWith("record-"))).toEqual([]);
  });

  it("reports coach follow-through in neutral pace words", () => {
    const raw: SeriesPoint[] = Array.from({ length: 10 }, (_, i) => ({ date: addDays(TODAY, -18 + 2 * i), value: 80 - 0.07 * 2 * i }));
    const history: CoachApplied[] = [
      { date: addDays(TODAY, -18), from: { kcal: 2400, protein_g: 150, carbs_g: 250, fat_g: 80 }, to: { kcal: 2200, protein_g: 150, carbs_g: 200, fat_g: 80 }, mode: "cut", option: "suggested" },
    ];
    const all = span(20, 0);
    const base = input(all, { allOver: { weight: { raw, smoothed: raw, netChange: null } } });
    const m = detectMoments({ ...base, coachHistory: history, goal: { weightTargetKg: 75, mode: "cut", targetRate: 0.5 } }).find((x) => x.type === "follow-through");
    expect(m).toBeDefined();
    expect(m!.neutral).toBe(true);
    expect(m!.detail).toMatch(/lb a week/);
    expect(m!.title).toMatch(/^2,200 kcal, 3 weeks on$/);
  });
});

describe("planWrapped", () => {
  const all = [...span(40, 7, (d) => ({ hitProtein: Number(d.slice(-2)) % 3 === 0 })), ...span(6, 0)];

  it("is the same every time for the same week", () => {
    expect(types(planWrapped(input(all)).moments)).toEqual(types(planWrapped(input(all)).moments));
  });

  it("caps the middle and keeps one moment per topic", () => {
    const plan = planWrapped(input(all));
    expect(plan.moments.length).toBeLessThanOrEqual(MAX_MOMENTS);
    const topics = plan.moments.map((m) => m.topic);
    expect(new Set(topics).size).toBe(topics.length);
    expect(plan.chips.length).toBeLessThanOrEqual(3);
  });

  it("down-ranks types shown in the last two weeks", () => {
    const plan = planWrapped(input(all));
    const top = [...plan.moments].reverse()[0];
    const seen: SeenLedger = { [top.type]: [addDays(FROM, -7)] };
    const again = planWrapped(input(all, { seen }));
    expect(again.moments.at(-1)?.type).not.toBe(top.type);
  });

  it("puts the guess first and never makes weight the teaser", () => {
    const plan = planWrapped(input(all));
    const g = plan.moments.findIndex((m) => m.template === "guess");
    if (g !== -1) expect(g).toBe(0);
    expect(plan.teaser.toLowerCase()).not.toMatch(/weight|lb|kg/);
  });

  it("never repeats a non-counter template in one story", () => {
    const fixtures = [all, [...span(13, 7, () => ({ hitProtein: false, hitCalories: false })), ...span(6, 0)], [...span(20, 10), ...span(3, 0)]];
    for (const f of fixtures) {
      const ts = planWrapped(input(f)).moments.map((m) => m.template).filter((t) => t !== "counter" && t !== "guess");
      expect(new Set(ts).size).toBe(ts.length);
    }
  });

  it("never asks a guess the story answers elsewhere", () => {
    for (const f of [all, span(30, 0), [...span(20, 10), ...span(3, 0)]]) {
      const plan = planWrapped(input(f));
      const g = plan.moments.find((m) => m.template === "guess");
      if (g) expect(plan.moments.map((m) => m.topic)).not.toContain(g.type.replace("guess-", ""));
    }
  });

  it("falls back gently on a thin week, and handles an empty one", () => {
    const thin = planWrapped(input(span(1, 0)));
    expect(thin.moments.length).toBeGreaterThan(0);
    const empty = planWrapped(input([]));
    expect(empty.moments).toEqual([]);
    expect(empty.teaser).toMatch(/quiet week/i);
  });

  it("never uses shame words or praises a weight direction", () => {
    const fixtures = [all, span(3, 0), [...span(20, 10), ...span(3, 0)], span(30, 0)];
    for (const f of fixtures) {
      for (const m of detectMoments(input(f))) {
        const text = [m.kicker, m.title, m.detail, m.teaser, m.chip].join(" ");
        expect(text).not.toMatch(/\b(fail|failed|bad|missed|lost your|broke|behind|should have|guilt)\b/i);
        expect(text).not.toMatch(/\b(lost|dropped|gained)\b.*\b(lb|kg|pounds)\b/i);
      }
    }
  });
});
