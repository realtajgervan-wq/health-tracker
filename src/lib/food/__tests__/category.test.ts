import { describe, expect, it } from "vitest";
import banana from "../__fixtures__/usda-banana-173944.json";
import { normalizeUsdaFood, usdaCategory, type UsdaFood } from "../normalize-usda";
import { offCategory } from "../normalize-off";

describe("source categories (for food icons)", () => {
  it("USDA details carry foodCategory as an object", () => {
    expect(normalizeUsdaFood(banana as unknown as UsdaFood).category).toBe("Fruits and Fruit Juices");
  });

  it("USDA search hits carry it as a string; branded foods as brandedFoodCategory", () => {
    expect(usdaCategory({ foodCategory: "Poultry Products" } as UsdaFood)).toBe("Poultry Products");
    expect(usdaCategory({ brandedFoodCategory: "Cheese " } as UsdaFood)).toBe("Cheese");
    expect(usdaCategory({} as UsdaFood)).toBeNull();
  });

  it("Open Food Facts keeps the most specific English tags, readable", () => {
    expect(
      offCategory({
        code: "1",
        categories_tags: ["en:dairies", "en:fermented-foods", "fr:fromages-quebecois", "en:cheeses", "en:cheddar-cheese"],
      }),
    ).toBe("dairies, fermented foods, cheeses, cheddar cheese");
    expect(offCategory({ code: "1" })).toBeNull();
  });
});
