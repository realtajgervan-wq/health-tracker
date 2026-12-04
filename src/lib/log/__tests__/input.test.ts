import { describe, expect, it } from "vitest";
import { COPY_MAX, parseCopy, parseEntryPatch, parseNewEntry, parseWhen } from "../input";

const DAY = "2026-12-04";

describe("parseWhen", () => {
  it("takes a time and derives the meal (no meal needed)", () => {
    expect(parseWhen({ date: DAY, loggedAt: `${DAY}T19:10` })).toEqual({
      value: { date: DAY, loggedAt: `${DAY}T19:10`, meal: "dinner" },
    });
  });

  it("keeps an explicit meal", () => {
    expect(parseWhen({ date: DAY, loggedAt: `${DAY}T19:10`, meal: "snack" })).toEqual({
      value: { date: DAY, loggedAt: `${DAY}T19:10`, meal: "snack" },
    });
  });

  it("gives old meal-only clients a typical time", () => {
    expect(parseWhen({ date: DAY, meal: "lunch" })).toEqual({
      value: { date: DAY, loggedAt: `${DAY}T12:30`, meal: "lunch" },
    });
  });

  it("rejects a time on another day, a bad time, and neither", () => {
    expect(parseWhen({ date: DAY, loggedAt: "2026-12-05T08:00" })).toHaveProperty("error");
    expect(parseWhen({ date: DAY, loggedAt: `${DAY}T25:00` })).toHaveProperty("error");
    expect(parseWhen({ date: DAY })).toHaveProperty("error");
    expect(parseWhen({ date: DAY, meal: "brunch" })).toHaveProperty("error");
    expect(parseWhen({ loggedAt: `${DAY}T08:00` })).toHaveProperty("error");
  });
});

describe("parseNewEntry", () => {
  it("needs a food and positive grams", () => {
    const base = { date: DAY, loggedAt: `${DAY}T08:00` };
    expect(parseNewEntry({ ...base, foodId: "f", gramsConsumed: 120 })).toHaveProperty("value");
    expect(parseNewEntry({ ...base, gramsConsumed: 120 })).toHaveProperty("error");
    expect(parseNewEntry({ ...base, foodId: "f", gramsConsumed: 0 })).toHaveProperty("error");
    expect(parseNewEntry({ ...base, foodId: "f", gramsConsumed: "120" })).toHaveProperty("error");
    expect(parseNewEntry(null)).toHaveProperty("error");
  });
});

describe("parseEntryPatch", () => {
  it("a new time moves the entry: date follows, meal re-derived", () => {
    expect(parseEntryPatch({ loggedAt: "2026-12-03T07:45" })).toEqual({
      value: { loggedAt: "2026-12-03T07:45", date: "2026-12-03", meal: "breakfast" },
    });
  });

  it("amount only", () => {
    expect(parseEntryPatch({ gramsConsumed: 90 })).toEqual({ value: { gramsConsumed: 90 } });
  });

  it("rejects nothing, a date without a time, and a mismatched date", () => {
    expect(parseEntryPatch({})).toHaveProperty("error");
    expect(parseEntryPatch({ date: "2026-12-03" })).toHaveProperty("error");
    expect(parseEntryPatch({ loggedAt: "2026-12-03T07:45", date: "2026-12-04" })).toHaveProperty("error");
    expect(parseEntryPatch({ gramsConsumed: -1 })).toHaveProperty("error");
  });
});

describe("parseCopy", () => {
  it("dedupes ids", () => {
    expect(parseCopy({ ids: ["a", "b", "a"], loggedAt: `${DAY}T12:00` })).toEqual({
      value: { ids: ["a", "b"], loggedAt: `${DAY}T12:00` },
    });
  });

  it("rejects empty, oversized, non-string ids and bad times", () => {
    expect(parseCopy({ ids: [], loggedAt: `${DAY}T12:00` })).toHaveProperty("error");
    expect(parseCopy({ ids: Array.from({ length: COPY_MAX + 1 }, (_, i) => `e${i}`), loggedAt: `${DAY}T12:00` })).toHaveProperty("error");
    expect(parseCopy({ ids: [1], loggedAt: `${DAY}T12:00` })).toHaveProperty("error");
    expect(parseCopy({ ids: ["a"], loggedAt: DAY })).toHaveProperty("error");
  });
});
