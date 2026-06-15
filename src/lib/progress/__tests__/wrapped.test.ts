import { describe, expect, it } from "vitest";
import type { DayMetric, WeekAggregate } from "../types";
import { buildNudges, weekGrade } from "../wrapped";

function metric(over: Partial<DayMetric>): DayMetric {
  return {
    date: "2026-06-14",
    macroPct: { kcal: 1, protein: 1, carbs: 1, fat: 1 },
    macroCompletion: 1,
    completeness: 1,
    coverage: 1,
    underMin: [],
    overMax: [],
    potassium_mg: null,
    sodium_mg: null,
    sodiumOverCeiling: null,
    hitProtein: true,
    hitCalories: true,
    ...over,
  };
}

function agg(over: Partial<WeekAggregate>): WeekAggregate {
  return {
    range: { from: "2026-06-08", to: "2026-06-14", days: 7 },
    loggedDays: 7,
    adherence: 1,
    perDay: [],
    weight: { smoothed: [], raw: [], netChange: null },
    sleep: [],
    water: [],
    macroCompletionSeries: [],
    microCompletenessSeries: [],
    sleepAvg: 8,
    waterAvg: 2500,
    avgDailyKcal: 2000,
    currentStreak: 7,
    longestStreak: 7,
    daysHitProtein: 7,
    daysHitCalories: 7,
    bestDay: { date: "2026-06-14", completeness: 1 },
    knaAvg: 2,
    daysOverSodium: 0,
    sodiumCeiling: 2300,
    ...over,
  };
}

describe("buildNudges", () => {
  it("leads with the K:Na nudge when potassium trails sodium", () => {
    const out = buildNudges(agg({ knaAvg: 0.5 })); // sodium 2× potassium
    expect(out[0]).toMatch(/sodium ran about 2\.0× your potassium/);
    expect(out[0]).toMatch(/try/i);
  });

  it("flags recurring sodium-ceiling days when K:Na is fine", () => {
    const out = buildNudges(agg({ knaAvg: 2, daysOverSodium: 3 }));
    expect(out[0]).toMatch(/Sodium edged over its ceiling on 3 days/);
  });

  it("surfaces a recurring micronutrient gap, capitalized and named", () => {
    const perDay = [
      metric({ underMin: ["vitamin_c_mg"] }),
      metric({ underMin: ["vitamin_c_mg"] }),
    ];
    const out = buildNudges(agg({ knaAvg: 2, perDay }));
    expect(out.join(" ")).toMatch(/Vit C came in under target on 2 days/);
  });

  it("frames a missed-day nudge without guilt", () => {
    const out = buildNudges(agg({ knaAvg: 2, loggedDays: 4 }));
    const line = out.find((n) => n.includes("logged 4 of 7"));
    expect(line).toMatch(/No pressure/);
  });

  it("returns at most three nudges", () => {
    const perDay = [
      metric({ underMin: ["vitamin_c_mg"] }),
      metric({ underMin: ["vitamin_c_mg"] }),
    ];
    const out = buildNudges(
      agg({ knaAvg: 0.5, daysOverSodium: 2, sleepAvg: 5, loggedDays: 3, perDay }),
    );
    expect(out.length).toBeLessThanOrEqual(3);
  });

  it("gives a single encouraging line when nothing needs improving", () => {
    const out = buildNudges(agg({}));
    expect(out).toHaveLength(1);
    expect(out[0]).toMatch(/dialed in/i);
  });
});

describe("weekGrade", () => {
  it("rewards a fully-on-target week with a high grade", () => {
    const perDay = Array.from({ length: 7 }, () => metric({}));
    const g = weekGrade(agg({ perDay }))!;
    expect(g.score).toBe(100);
    expect(g.letter).toBe("A");
  });

  it("stays encouraging (never punitive) for a sparse week", () => {
    const g = weekGrade(
      agg({
        adherence: 1 / 7,
        loggedDays: 1,
        daysHitProtein: 0,
        daysHitCalories: 0,
        perDay: [metric({ completeness: 0.2 })],
      }),
    )!;
    expect(g.score).toBeLessThan(55);
    expect(g.label).toMatch(/on your way/i);
  });

  it("is null when nothing was logged", () => {
    expect(weekGrade(agg({ loggedDays: 0, perDay: [] }))).toBeNull();
  });
});
