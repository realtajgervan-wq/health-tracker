import { describe, expect, it } from "vitest";
import {
  atMinutes,
  dbToLocalTime,
  formatClock,
  isLocalTime,
  localTimeOf,
  localTimeToDb,
  mealForTime,
  shiftTimes,
} from "../time";

describe("local times", () => {
  it.each([
    ["2026-12-04T08:15", true],
    ["2026-12-04T23:59", true],
    ["2026-12-04T00:00", true],
    ["2026-12-04T24:00", false],
    ["2026-12-04T08:60", false],
    ["2026-02-30T08:00", false],
    ["2026-12-04 08:15", false],
    ["2026-12-04T08:15:00", false],
    ["2026-12-04T08:15Z", false],
    [20261204, false],
    [null, false],
  ] as const)("%s → %s", (value, ok) => {
    expect(isLocalTime(value)).toBe(ok);
  });

  it("round-trips through the column without any timezone shift", () => {
    for (const t of ["2026-12-04T00:00", "2026-12-04T08:15", "2026-03-08T02:30", "2026-12-31T23:59"]) {
      expect(dbToLocalTime(localTimeToDb(t))).toBe(t);
    }
  });

  it("reads a Date's wall clock in the device's zone", () => {
    expect(localTimeOf(new Date(2026, 11, 4, 7, 5))).toBe("2026-12-04T07:05");
  });

  it("clamps minutes to the day", () => {
    expect(atMinutes("2026-12-04", -30)).toBe("2026-12-04T00:00");
    expect(atMinutes("2026-12-04", 24 * 60 + 10)).toBe("2026-12-04T23:59");
    expect(atMinutes("2026-12-04", 8 * 60 + 15)).toBe("2026-12-04T08:15");
  });

  it("formats a friendly clock", () => {
    expect(formatClock("2026-12-04T00:05")).toBe("12:05 am");
    expect(formatClock("2026-12-04T08:15")).toBe("8:15 am");
    expect(formatClock("2026-12-04T12:30")).toBe("12:30 pm");
    expect(formatClock("2026-12-04T18:45")).toBe("6:45 pm");
  });

  it("derives the legacy meal from the time", () => {
    expect(mealForTime("2026-12-04T07:00")).toBe("breakfast");
    expect(mealForTime("2026-12-04T10:30")).toBe("lunch");
    expect(mealForTime("2026-12-04T15:00")).toBe("snack");
    expect(mealForTime("2026-12-04T19:00")).toBe("dinner");
    expect(mealForTime("2026-12-04T22:00")).toBe("snack");
  });
});

describe("shiftTimes (copy/move a set of entries)", () => {
  it("puts the earliest at the target and keeps the spacing", () => {
    expect(shiftTimes(["2026-12-04T12:40", "2026-12-04T12:30", "2026-12-04T13:05"], "2026-12-06T18:00")).toEqual([
      "2026-12-06T18:10",
      "2026-12-06T18:00",
      "2026-12-06T18:35",
    ]);
  });

  it("keeps spacing across the source's midnight", () => {
    expect(shiftTimes(["2026-12-04T23:50", "2026-12-05T00:20"], "2026-12-07T12:00")).toEqual([
      "2026-12-07T12:00",
      "2026-12-07T12:30",
    ]);
  });

  it("never spills onto the next day", () => {
    expect(shiftTimes(["2026-12-04T12:00", "2026-12-04T13:00"], "2026-12-05T23:30")).toEqual([
      "2026-12-05T23:30",
      "2026-12-05T23:59",
    ]);
  });

  it("handles an empty set", () => {
    expect(shiftTimes([], "2026-12-05T12:00")).toEqual([]);
  });
});
