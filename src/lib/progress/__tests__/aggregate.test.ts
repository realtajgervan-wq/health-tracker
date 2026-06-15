import { describe, expect, it } from "vitest";
import { emptyProfile, type NutrientProfile } from "@/lib/food/types";
import type { AggregateGoal, DayNutrition, SeriesPoint } from "../types";
import {
  aggregateWeek,
  average,
  currentStreak,
  dayMetric,
  dayNumber,
  enumerateDays,
  knaRatioOfTotals,
  linregNetChange,
  longestStreak,
  movingAverage,
  weightTrend,
} from "../aggregate";

/** A fully-null daily profile; override only the keys a test cares about. */
function profile(overrides: Partial<NutrientProfile>): NutrientProfile {
  return { ...emptyProfile(), ...overrides };
}

function day(date: string, overrides: Partial<NutrientProfile>): DayNutrition {
  return { date, totals: profile(overrides) };
}

function pts(values: [string, number][]): SeriesPoint[] {
  return values.map(([date, value]) => ({ date, value }));
}

const GOAL: AggregateGoal = {
  macroTargets: { kcal: 2000, protein_g: 150, carbs_g: 200, fat_g: 70 },
  microTargets: {
    vitamin_c_mg: { min: 90 },
    iron_mg: { min: 8, max: 45 },
    sodium_mg: { max: 2300 },
  },
  weightTargetKg: 75,
};

describe("enumerateDays / dayNumber", () => {
  it("lists every inclusive calendar day", () => {
    expect(enumerateDays("2026-06-08", "2026-06-14")).toEqual([
      "2026-06-08",
      "2026-06-09",
      "2026-06-10",
      "2026-06-11",
      "2026-06-12",
      "2026-06-13",
      "2026-06-14",
    ]);
  });

  it("crosses a month boundary correctly", () => {
    expect(enumerateDays("2026-01-30", "2026-02-02")).toHaveLength(4);
  });

  it("a single-day range is one day", () => {
    expect(enumerateDays("2026-06-14", "2026-06-14")).toEqual(["2026-06-14"]);
  });

  it("counts consecutive dates as adjacent integers", () => {
    expect(dayNumber("2026-06-09") - dayNumber("2026-06-08")).toBe(1);
  });
});

describe("average", () => {
  it("means the values", () => {
    expect(average(pts([["a", 2], ["b", 4]]))).toBe(3);
  });
  it("is null for an empty series", () => {
    expect(average([])).toBeNull();
  });
});

describe("movingAverage (centered, by date)", () => {
  it("smooths a noisy series toward its center", () => {
    const out = movingAverage(
      pts([
        ["2026-06-10", 80],
        ["2026-06-11", 82], // water spike
        ["2026-06-12", 80],
      ]),
      3,
    );
    // Middle point averages all three within ±1 day.
    expect(out[1].value).toBeCloseTo((80 + 82 + 80) / 3);
  });

  it("windows by DATE, so gaps don't pull distant points in", () => {
    const out = movingAverage(
      pts([
        ["2026-06-01", 80],
        ["2026-06-10", 90], // 9 days later — outside a ±3 window
      ]),
      7,
    );
    expect(out[0].value).toBe(80);
    expect(out[1].value).toBe(90);
  });

  it("returns [] for no points", () => {
    expect(movingAverage([], 7)).toEqual([]);
  });
});

describe("linregNetChange (least-squares, not raw endpoints)", () => {
  it("recovers the slope × span of a clean line", () => {
    // +1/day across 4 days → net +3.
    const out = linregNetChange(
      pts([
        ["2026-06-10", 80],
        ["2026-06-11", 81],
        ["2026-06-12", 82],
        ["2026-06-13", 83],
      ]),
    );
    expect(out).toBeCloseTo(3);
  });

  it("is not dominated by a single endpoint spike", () => {
    // A flat trend with one heavy final weigh-in: raw last−first = +5, but the
    // fit keeps the reported change far smaller.
    const raw = pts([
      ["2026-06-10", 80],
      ["2026-06-11", 80],
      ["2026-06-12", 80],
      ["2026-06-13", 85],
    ]);
    const net = linregNetChange(raw)!;
    expect(net).toBeLessThan(5);
    expect(net).toBeGreaterThan(0);
  });

  it("is null with fewer than two points", () => {
    expect(linregNetChange(pts([["a", 80]]))).toBeNull();
  });

  it("is null when every reading is on the same day", () => {
    expect(
      linregNetChange(pts([["2026-06-10", 80], ["2026-06-10", 82]])),
    ).toBeNull();
  });
});

describe("weightTrend", () => {
  it("exposes raw, smoothed, and a fitted net change", () => {
    const t = weightTrend(
      pts([
        ["2026-06-10", 80],
        ["2026-06-11", 79],
        ["2026-06-12", 78],
      ]),
    );
    expect(t.raw).toHaveLength(3);
    expect(t.smoothed).toHaveLength(3);
    expect(t.netChange).toBeCloseTo(-2);
  });
});

describe("dayMetric", () => {
  it("computes macro %, completeness, and under/over flags", () => {
    const m = dayMetric(
      day("2026-06-14", {
        energy_kcal: 2000,
        protein_g: 150,
        carbs_g: 100, // half target
        fat_g: 70,
        vitamin_c_mg: 45, // under min (90)
        iron_mg: 50, // over UL (45)
        sodium_mg: 1000,
      }),
      GOAL,
      2300,
    );
    expect(m.macroPct.kcal).toBeCloseTo(1);
    expect(m.macroPct.carbs).toBeCloseTo(0.5);
    expect(m.underMin).toContain("vitamin_c_mg");
    expect(m.overMax).toContain("iron_mg");
    expect(m.hitProtein).toBe(true);
    expect(m.hitCalories).toBe(true);
    expect(m.sodiumOverCeiling).toBe(false);
  });

  it("clamps macroCompletion so overeating never exceeds 100%", () => {
    const m = dayMetric(
      day("2026-06-14", {
        energy_kcal: 4000, // 2× target
        protein_g: 300,
        carbs_g: 400,
        fat_g: 140,
      }),
      GOAL,
      2300,
    );
    expect(m.macroCompletion).toBe(1);
  });

  it("flags sodium over the ceiling and a missed protein day", () => {
    const m = dayMetric(
      day("2026-06-14", { protein_g: 80, sodium_mg: 3000 }),
      GOAL,
      2300,
    );
    expect(m.sodiumOverCeiling).toBe(true);
    expect(m.hitProtein).toBe(false);
  });

  it("leaves flags null when the underlying nutrient is unlogged", () => {
    const m = dayMetric(day("2026-06-14", {}), GOAL, 2300);
    expect(m.macroCompletion).toBeNull();
    expect(m.sodiumOverCeiling).toBeNull();
    expect(m.hitProtein).toBeNull();
    expect(m.hitCalories).toBeNull();
  });

  it("treats calories within ±10% as hit, outside as miss", () => {
    expect(
      dayMetric(day("d", { energy_kcal: 1850 }), GOAL, 2300).hitCalories,
    ).toBe(true);
    expect(
      dayMetric(day("d", { energy_kcal: 1500 }), GOAL, 2300).hitCalories,
    ).toBe(false);
  });
});

describe("streaks", () => {
  const logged = new Set([
    "2026-06-09",
    "2026-06-10",
    "2026-06-11",
    // gap 06-12
    "2026-06-13",
    "2026-06-14",
  ]);

  it("counts the current streak back from `to`", () => {
    expect(currentStreak(logged, "2026-06-14")).toBe(2);
  });

  it("is 0 when the last day isn't logged", () => {
    expect(currentStreak(logged, "2026-06-12")).toBe(0);
  });

  it("finds the longest run anywhere in the range", () => {
    expect(longestStreak(logged)).toBe(3);
  });
});

describe("knaRatioOfTotals (ratio of totals, not mean of ratios)", () => {
  it("divides summed potassium by summed sodium", () => {
    const out = knaRatioOfTotals([
      day("d1", { potassium_mg: 3000, sodium_mg: 2000 }),
      day("d2", { potassium_mg: 4000, sodium_mg: 2000 }),
    ]);
    // (3000+4000) / (2000+2000) = 1.75 — NOT mean(1.5, 2.0)=1.75 here, but the
    // next test proves the methods diverge.
    expect(out).toBeCloseTo(1.75);
  });

  it("is not distorted by one very-low-sodium day", () => {
    const days = [
      day("d1", { potassium_mg: 3000, sodium_mg: 3000 }), // ratio 1.0
      day("d2", { potassium_mg: 100, sodium_mg: 10 }), // ratio 10 — would spike a mean
    ];
    const ofTotals = knaRatioOfTotals(days)!; // 3100/3010 ≈ 1.03
    expect(ofTotals).toBeCloseTo(3100 / 3010);
    const meanOfRatios = (1 + 10) / 2; // 5.5
    expect(ofTotals).toBeLessThan(meanOfRatios);
  });

  it("skips days with no sodium data rather than dividing by zero", () => {
    const out = knaRatioOfTotals([
      day("d1", { potassium_mg: 3000, sodium_mg: null }), // skipped
      day("d2", { potassium_mg: 4000, sodium_mg: 2000 }),
    ]);
    expect(out).toBeCloseTo(2); // 4000/2000 — d1 excluded entirely
  });

  it("counts a known potassium-null day's sodium but treats K as 0", () => {
    const out = knaRatioOfTotals([
      day("d1", { potassium_mg: null, sodium_mg: 1000 }),
      day("d2", { potassium_mg: 3000, sodium_mg: 1000 }),
    ]);
    expect(out).toBeCloseTo(3000 / 2000);
  });

  it("is null when no day carries sodium", () => {
    expect(knaRatioOfTotals([day("d1", { potassium_mg: 3000 })])).toBeNull();
  });
});

describe("aggregateWeek", () => {
  const nutrition = [
    day("2026-06-12", {
      energy_kcal: 2000,
      protein_g: 160,
      carbs_g: 200,
      fat_g: 70,
      vitamin_c_mg: 80, // under min → completeness 0.5, so 06-14 is the clear best
      iron_mg: 10,
      sodium_mg: 1500,
      potassium_mg: 3000,
    }),
    day("2026-06-13", {
      energy_kcal: 1900,
      protein_g: 140,
      carbs_g: 180,
      fat_g: 60,
      vitamin_c_mg: 50, // under min
      iron_mg: 9,
      sodium_mg: 2500, // over ceiling
      potassium_mg: 3500,
    }),
    day("2026-06-14", {
      energy_kcal: 2050,
      protein_g: 155,
      carbs_g: 210,
      fat_g: 72,
      vitamin_c_mg: 120,
      iron_mg: 12,
      sodium_mg: 2000,
      potassium_mg: 4000,
    }),
  ];

  const agg = aggregateWeek({
    from: "2026-06-08",
    to: "2026-06-14",
    nutrition,
    weight: pts([
      ["2026-06-12", 80],
      ["2026-06-13", 79.6],
      ["2026-06-14", 79.2],
    ]),
    sleep: pts([["2026-06-12", 7], ["2026-06-13", 8], ["2026-06-14", 6]]),
    water: pts([["2026-06-13", 2000], ["2026-06-14", 3000]]),
    goal: GOAL,
  });

  it("reports adherence over the full range", () => {
    expect(agg.range.days).toBe(7);
    expect(agg.loggedDays).toBe(3);
    expect(agg.adherence).toBeCloseTo(3 / 7);
  });

  it("orders perDay oldest-first regardless of input order", () => {
    expect(agg.perDay.map((d) => d.date)).toEqual([
      "2026-06-12",
      "2026-06-13",
      "2026-06-14",
    ]);
  });

  it("counts wins: protein days, calorie days, current streak, best day", () => {
    expect(agg.daysHitProtein).toBe(2); // 06-13 ran 140 < 150
    expect(agg.daysHitCalories).toBe(3); // all within ±10% of 2000
    expect(agg.currentStreak).toBe(3); // 12→13→14 ends at `to`
    expect(agg.bestDay?.date).toBe("2026-06-14");
  });

  it("averages sleep and water null-safely", () => {
    expect(agg.sleepAvg).toBeCloseTo(7);
    expect(agg.waterAvg).toBeCloseTo(2500);
  });

  it("averages daily calories over logged days (feeds Part B coaching)", () => {
    expect(agg.avgDailyKcal).toBeCloseTo((2000 + 1900 + 2050) / 3);
  });

  it("smooths weight and trends it downward", () => {
    expect(agg.weight.smoothed).toHaveLength(3);
    expect(agg.weight.netChange).toBeLessThan(0);
  });

  it("aggregates K:Na as ratio of totals and counts sodium-ceiling days", () => {
    expect(agg.knaAvg).toBeCloseTo((3000 + 3500 + 4000) / (1500 + 2500 + 2000));
    expect(agg.daysOverSodium).toBe(1); // only 06-13
    expect(agg.sodiumCeiling).toBe(2300);
  });

  it("builds per-day chart series as percentages", () => {
    expect(agg.microCompletenessSeries).toHaveLength(3);
    expect(agg.macroCompletionSeries.every((p) => p.value <= 100)).toBe(true);
  });

  it("handles an empty week without throwing", () => {
    const empty = aggregateWeek({
      from: "2026-06-08",
      to: "2026-06-14",
      nutrition: [],
      weight: [],
      sleep: [],
      water: [],
      goal: GOAL,
    });
    expect(empty.adherence).toBe(0);
    expect(empty.knaAvg).toBeNull();
    expect(empty.bestDay).toBeNull();
    expect(empty.weight.netChange).toBeNull();
  });
});
