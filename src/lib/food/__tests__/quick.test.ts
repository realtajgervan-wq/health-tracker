import { describe, expect, it } from "vitest";
import { kcalFromMacros, macroMismatch, parseQuickValues, quickFood, QUICK_NAME } from "../quick";
import { NUTRIENT_KEYS } from "../types";

describe("kcalFromMacros", () => {
  it("uses 4/4/9", () => {
    expect(kcalFromMacros(30, 50, 10)).toBe(410);
    expect(kcalFromMacros(0, 0, 0)).toBe(0);
    expect(kcalFromMacros(25.5, 0, 0)).toBe(102);
  });
});

describe("macroMismatch (the gentle note)", () => {
  it("stays quiet when the numbers roughly agree", () => {
    expect(macroMismatch({ kcal: 410, protein_g: 30, carbs_g: 50, fat_g: 10 })).toBeNull();
    // A label that's 15% off (fibre, rounding) is normal.
    expect(macroMismatch({ kcal: 360, protein_g: 30, carbs_g: 50, fat_g: 10 })).toBeNull();
  });

  it("stays quiet with no macros", () => {
    expect(macroMismatch({ kcal: 500, protein_g: 0, carbs_g: 0, fat_g: 0 })).toBeNull();
  });

  it("ignores small absolute gaps on small foods", () => {
    expect(macroMismatch({ kcal: 60, protein_g: 0, carbs_g: 25, fat_g: 0 })).toBeNull();
  });

  it("speaks up when they clearly don't add up", () => {
    expect(macroMismatch({ kcal: 200, protein_g: 30, carbs_g: 50, fat_g: 10 })).toBe(410);
    expect(macroMismatch({ kcal: 900, protein_g: 30, carbs_g: 50, fat_g: 10 })).toBe(410);
  });
});

describe("parseQuickValues", () => {
  it("needs calories; blank macros are 0; name is trimmed", () => {
    expect(parseQuickValues({ kcal: 450, protein_g: 30, name: "  Burrito " })).toEqual({
      value: { name: "Burrito", kcal: 450, protein_g: 30, carbs_g: 0, fat_g: 0 },
    });
    expect(parseQuickValues({ protein_g: 30 })).toHaveProperty("error");
  });

  it("allows 0 kcal only with some macro, and rejects junk", () => {
    expect(parseQuickValues({ kcal: 0, protein_g: 0 })).toHaveProperty("error");
    expect(parseQuickValues({ kcal: 0, protein_g: 5 })).toHaveProperty("value");
    expect(parseQuickValues({ kcal: -1 })).toHaveProperty("error");
    expect(parseQuickValues({ kcal: "450" })).toHaveProperty("error");
    expect(parseQuickValues({ kcal: 20_000 })).toHaveProperty("error");
    expect(parseQuickValues({ kcal: 100, fat_g: Infinity })).toHaveProperty("error");
    expect(parseQuickValues({ kcal: 100, name: 5 })).toHaveProperty("error");
  });
});

describe("quickFood", () => {
  it("is a 100 g profile of the typed numbers with every micro unknown", () => {
    const food = quickFood({ name: "", kcal: 450, protein_g: 30, carbs_g: 40, fat_g: 15 }, "x");
    expect(food.source).toBe("quick");
    expect(food.name).toBe(QUICK_NAME);
    expect(food.defaultServingG).toBe(100);
    expect(food.per100g).toMatchObject({ energy_kcal: 450, protein_g: 30, carbs_g: 40, fat_g: 15 });
    for (const key of NUTRIENT_KEYS.filter((k) => !["energy_kcal", "protein_g", "carbs_g", "fat_g"].includes(k))) {
      expect(food.per100g[key]).toBeNull();
    }
  });
});
