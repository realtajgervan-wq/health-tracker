import { describe, expect, it } from "vitest";
import { defaultMeal, defaultMealForMinutes } from "../defaultMeal";

const local = (h: number, m: number) => new Date(2026, 11, 1, h, m);

describe("defaultMeal", () => {
  it.each([
    [0, 0, "breakfast"],
    [6, 45, "breakfast"],
    [10, 29, "breakfast"],
    [10, 30, "lunch"],
    [13, 0, "lunch"],
    [14, 59, "lunch"],
    [15, 0, "snack"],
    [16, 59, "snack"],
    [17, 0, "dinner"],
    [19, 0, "dinner"],
    [21, 29, "dinner"],
    [21, 30, "snack"],
    [23, 59, "snack"],
  ] as const)("%i:%i → %s", (h, m, meal) => {
    expect(defaultMeal(local(h, m))).toBe(meal);
    expect(defaultMealForMinutes(h * 60 + m)).toBe(meal);
  });
});
