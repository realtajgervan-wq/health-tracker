import { describe, expect, it } from "vitest";
import type { MacroTargets } from "@/lib/goals/types";
import type { MacroTotals } from "../criteria";
import { lockedCount, loggingStreak, pipState, weekDays, weekPips } from "../week";

const TARGETS: MacroTargets = { kcal: 2000, protein_g: 150, carbs_g: 220, fat_g: 70 };

function totals(kcal: number | null, protein: number | null): MacroTotals {
  return { energy_kcal: kcal, protein_g: protein, carbs_g: null, fat_g: null };
}

describe("weekDays", () => {
  it("returns Mon-Sun across a month boundary (Tue 1 Dec 2026)", () => {
    expect(weekDays("2026-12-01")).toEqual([
      "2026-11-30",
      "2026-12-01",
      "2026-12-02",
      "2026-12-03",
      "2026-12-04",
      "2026-12-05",
      "2026-12-06",
    ]);
  });

  it("puts a Sunday 'today' at the END of its week, not the start of the next", () => {
    const week = weekDays("2026-12-06");
    expect(week[0]).toBe("2026-11-30");
    expect(week[6]).toBe("2026-12-06");
  });

  it("starts on the same Monday when today IS Monday", () => {
    expect(weekDays("2026-11-30")[0]).toBe("2026-11-30");
  });

  it("crosses a year boundary", () => {
    expect(weekDays("2027-01-01")).toEqual([
      "2026-12-28",
      "2026-12-29",
      "2026-12-30",
      "2026-12-31",
      "2027-01-01",
      "2027-01-02",
      "2027-01-03",
    ]);
  });
});

describe("pipState", () => {
  it("is empty when the day has no log rows", () => {
    expect(pipState(undefined, TARGETS)).toBe("empty");
  });

  it("is locked when protein >= 100% and calories sit in the 90-110% window", () => {
    expect(pipState(totals(2000, 160), TARGETS)).toBe("locked");
  });

  it("GUARDRAIL: an under-eating day (85% kcal, high protein) is logged, never locked", () => {
    expect(pipState(totals(1700, 180), TARGETS)).toBe("logged");
  });

  it("is logged (not locked) past the 110% ceiling", () => {
    expect(pipState(totals(2300, 180), TARGETS)).toBe("logged");
  });

  it("counts a day with food but unknown macros as logged", () => {
    expect(pipState(totals(null, null), TARGETS)).toBe("logged");
  });

  it("never locks without targets", () => {
    expect(pipState(totals(2000, 160), undefined)).toBe("logged");
  });
});

describe("loggingStreak", () => {
  it("counts consecutive days ending today", () => {
    expect(loggingStreak(["2026-11-29", "2026-11-30", "2026-12-01"], "2026-12-01")).toBe(3);
  });

  it("counts through yesterday when today isn't logged yet (never 'broken' mid-day)", () => {
    expect(loggingStreak(["2026-11-29", "2026-11-30"], "2026-12-01")).toBe(2);
  });

  it("is 0 when neither today nor yesterday is logged", () => {
    expect(loggingStreak(["2026-11-28", "2026-11-29"], "2026-12-01")).toBe(0);
  });

  it("stops at the first gap", () => {
    expect(
      loggingStreak(["2026-11-26", "2026-11-28", "2026-11-29", "2026-12-01"], "2026-12-01"),
    ).toBe(1);
  });

  it("runs across a month boundary", () => {
    const dates = ["2026-10-30", "2026-10-31", "2026-11-01", "2026-11-02"];
    expect(loggingStreak(dates, "2026-11-02")).toBe(4);
  });

  it("ignores duplicate and future dates", () => {
    expect(
      loggingStreak(["2026-11-30", "2026-11-30", "2026-12-01", "2026-12-03"], "2026-12-01"),
    ).toBe(2);
  });

  it("is 0 with no data", () => {
    expect(loggingStreak([], "2026-12-01")).toBe(0);
  });
});

describe("lockedCount", () => {
  it("counts only locked pips", () => {
    expect(lockedCount(["locked", "logged", "empty", "locked"])).toBe(2);
  });
});

describe("weekPips", () => {
  const days = [
    { date: "2026-11-30", totals: totals(2000, 160) }, // locked
    { date: "2026-12-01", totals: totals(900, 60) }, // logged (under-eating)
    { date: "2026-12-04", totals: totals(2000, 160) }, // future row: ignored
  ];

  it("builds 7 pips with today and future flags", () => {
    const pips = weekPips(days, TARGETS, "2026-12-01");
    expect(pips.map((p) => p.state)).toEqual([
      "locked",
      "logged",
      "empty",
      "empty",
      "empty",
      "empty",
      "empty",
    ]);
    expect(pips[1].isToday).toBe(true);
    expect(pips.filter((p) => p.isFuture)).toHaveLength(5);
    expect(lockedCount(pips.map((p) => p.state))).toBe(1);
  });

  it("has no future pips on a Sunday", () => {
    const pips = weekPips(days, TARGETS, "2026-12-06");
    expect(pips.some((p) => p.isFuture)).toBe(false);
    expect(pips[6].isToday).toBe(true);
  });
});
