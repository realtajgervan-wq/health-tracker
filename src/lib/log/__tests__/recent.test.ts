import { describe, expect, it } from "vitest";
import { emptyProfile } from "@/lib/food/types";
import type { LogEntryDTO, Meal } from "../types";
import { dedupeRecent, parseRecentLimit, RECENT_DEFAULT_LIMIT, RECENT_MAX_LIMIT } from "../recent";

let seq = 0;
function entry(
  foodId: string,
  grams: number,
  meal: Meal = "lunch",
  date = "2026-12-01",
  source: LogEntryDTO["food"]["source"] = "usda",
): LogEntryDTO {
  seq += 1;
  return {
    id: `e${seq}`,
    date,
    loggedAt: `${date}T12:30`,
    meal,
    gramsConsumed: grams,
    food: {
      id: foodId,
      source,
      name: foodId,
      brand: null,
      servingOptions: [],
      defaultServingG: 100,
      per100g: emptyProfile(),
      category: null,
    },
  };
}

describe("dedupeRecent", () => {
  it("returns [] for no entries", () => {
    expect(dedupeRecent([])).toEqual([]);
  });

  it("keeps the most recent use of each food (input is newest first)", () => {
    const out = dedupeRecent([
      entry("banana", 118, "snack", "2026-12-01"),
      entry("oats", 80, "breakfast", "2026-12-01"),
      entry("banana", 90, "breakfast", "2026-11-30"),
    ]);
    expect(out.map((r) => r.food.id)).toEqual(["banana", "oats"]);
    expect(out[0]).toMatchObject({ gramsConsumed: 118, meal: "snack", date: "2026-12-01" });
  });

  it("preserves newest-first order across many repeats", () => {
    const out = dedupeRecent([
      entry("a", 1),
      entry("b", 1),
      entry("a", 2),
      entry("c", 1),
      entry("b", 2),
    ]);
    expect(out.map((r) => r.food.id)).toEqual(["a", "b", "c"]);
    expect(out.map((r) => r.gramsConsumed)).toEqual([1, 1, 1]);
  });

  it("stops at the limit", () => {
    const entries = Array.from({ length: 10 }, (_, i) => entry(`f${i}`, 50));
    expect(dedupeRecent(entries, 3).map((r) => r.food.id)).toEqual(["f0", "f1", "f2"]);
  });

  it("returns only the RecentFood fields", () => {
    const [r] = dedupeRecent([entry("x", 42, "dinner", "2026-11-29")]);
    expect(Object.keys(r).sort()).toEqual(["date", "food", "gramsConsumed", "meal"]);
  });
});

describe("dedupeRecent and quick adds", () => {
  it("leaves quick adds out of Recent", () => {
    const out = dedupeRecent([entry("q1", 100, "lunch", "2026-12-01", "quick"), entry("banana", 118)]);
    expect(out.map((r) => r.food.id)).toEqual(["banana"]);
  });
});

describe("parseRecentLimit", () => {
  it("defaults when missing or junk", () => {
    expect(parseRecentLimit(null)).toBe(RECENT_DEFAULT_LIMIT);
    expect(parseRecentLimit("")).toBe(RECENT_DEFAULT_LIMIT);
    expect(parseRecentLimit("abc")).toBe(RECENT_DEFAULT_LIMIT);
  });

  it("clamps to 1..max and floors", () => {
    expect(parseRecentLimit("0")).toBe(1);
    expect(parseRecentLimit("-5")).toBe(1);
    expect(parseRecentLimit("12.9")).toBe(12);
    expect(parseRecentLimit("9999")).toBe(RECENT_MAX_LIMIT);
  });
});
