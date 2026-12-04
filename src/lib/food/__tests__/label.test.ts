import { describe, expect, it } from "vitest";
import {
  hasUsefulNumbers,
  LABEL_JSON_SCHEMA,
  labelPrefill,
  parseLabelReading,
  sniffImageType,
} from "../label";
import { NUTRIENT_KEYS } from "../types";

const nutrients = (over: Record<string, number | null> = {}) =>
  Object.fromEntries(NUTRIENT_KEYS.map((k) => [k, over[k] ?? null]));

const RAW = {
  is_nutrition_label: true,
  product_name: "  Oat   crisps ",
  brand: "Prairie Mills",
  serving_description: "3/4 cup (30 g)",
  column_amount: 30,
  column_unit: "g",
  nutrients: nutrients({ energy_kcal: 120, protein_g: 3, carbs_g: 22, fat_g: 2, fiber_g: 3, sugar_g: 5, sodium_mg: 160 }),
  problem: null,
};

/** Every object in a strict structured-output schema needs required = all keys and no extras. */
function assertStrict(node: unknown, path = "$"): void {
  if (!node || typeof node !== "object") return;
  const n = node as Record<string, unknown>;
  if (n.type === "object") {
    expect(n.additionalProperties, path).toBe(false);
    expect([...(n.required as string[])].sort(), path).toEqual(Object.keys(n.properties as object).sort());
  }
  for (const [k, v] of Object.entries(n)) {
    if (Array.isArray(v)) v.forEach((x, i) => assertStrict(x, `${path}.${k}[${i}]`));
    else assertStrict(v, `${path}.${k}`);
  }
}

describe("label schema", () => {
  it("is strict all the way down and covers every nutrient", () => {
    assertStrict(LABEL_JSON_SCHEMA);
    expect(Object.keys(LABEL_JSON_SCHEMA.properties.nutrients.properties).sort()).toEqual([...NUTRIENT_KEYS].sort());
  });
});

describe("parseLabelReading", () => {
  it("reads a good label", () => {
    const r = parseLabelReading(RAW);
    expect(r.isLabel).toBe(true);
    expect(r.productName).toBe("Oat crisps");
    expect(r.amount).toBe(30);
    expect(r.unit).toBe("g");
    expect(r.nutrients.sodium_mg).toBe(160);
    expect(r.nutrients.vitamin_c_mg).toBeNull();
    expect(hasUsefulNumbers(r)).toBe(true);
  });

  it("drops impossible or negative numbers instead of trusting them", () => {
    const r = parseLabelReading({
      ...RAW,
      column_amount: -5,
      nutrients: nutrients({ energy_kcal: 99999, protein_g: -1, carbs_g: Number.NaN as unknown as number, fat_g: 2 }),
    });
    expect(r.nutrients.energy_kcal).toBeNull();
    expect(r.nutrients.protein_g).toBeNull();
    expect(r.nutrients.carbs_g).toBeNull();
    expect(r.nutrients.fat_g).toBe(2);
    expect(r.amount).toBeNull();
    expect(r.unit).toBeNull();
  });

  it("not a label → nothing useful", () => {
    const r = parseLabelReading({ ...RAW, is_nutrition_label: false, nutrients: nutrients(), problem: "That's a cat." });
    expect(hasUsefulNumbers(r)).toBe(false);
    expect(r.problem).toBe("That's a cat.");
  });

  it("rejects output that isn't the shape at all", () => {
    expect(() => parseLabelReading("nope")).toThrow();
    expect(() => parseLabelReading({ nutrients: {} })).toThrow();
  });
});

describe("labelPrefill", () => {
  it("fills the form per serving and has nothing to flag on a clean read", () => {
    const p = labelPrefill(parseLabelReading(RAW));
    expect(p).toMatchObject({ name: "Oat crisps", brand: "Prairie Mills", servingGrams: "30" });
    expect(p.values).toMatchObject({ energy_kcal: "120", protein_g: "3", sodium_mg: "160" });
    expect(p.values.vitamin_c_mg).toBeUndefined();
    expect(p.notes).toEqual([]);
  });

  it("asks for grams when the label is in mL, and names missing macros", () => {
    const p = labelPrefill(
      parseLabelReading({ ...RAW, column_amount: 250, column_unit: "ml", nutrients: nutrients({ energy_kcal: 110, carbs_g: 26 }) }),
    );
    expect(p.servingGrams).toBe("");
    expect(p.notes.join(" ")).toMatch(/250 mL/);
    expect(p.notes.join(" ")).toMatch(/protein, fat/);
  });

  it("flags calories that don't add up with the macros", () => {
    const p = labelPrefill(parseLabelReading({ ...RAW, nutrients: nutrients({ energy_kcal: 400, protein_g: 3, carbs_g: 22, fat_g: 2 }) }));
    expect(p.notes.join(" ")).toMatch(/don't quite add up/);
  });

  it("never writes a non-number into the form", () => {
    const r = parseLabelReading(RAW);
    const partial = { ...r, nutrients: { energy_kcal: 120, protein_g: 3 } as unknown as typeof r.nutrients };
    const p = labelPrefill(partial);
    expect(Object.values(p.values).every((v) => /^\d+(\.\d+)?$/.test(v!))).toBe(true);
    expect(p.values.b12_mcg).toBeUndefined();
  });

  it("keeps the scanned product's name when the photo shows none", () => {
    const p = labelPrefill(parseLabelReading({ ...RAW, product_name: null, brand: null }), { name: "Samosa", brand: "Corner" });
    expect(p.name).toBe("Samosa");
    expect(p.brand).toBe("Corner");
  });
});

describe("sniffImageType", () => {
  it("recognises JPEG, PNG and WebP by their bytes only", () => {
    expect(sniffImageType(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe("image/jpeg");
    expect(sniffImageType(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))).toBe("image/png");
    expect(sniffImageType(new TextEncoder().encode("RIFF\0\0\0\0WEBPVP8 "))).toBe("image/webp");
    expect(sniffImageType(new TextEncoder().encode("<svg xmlns="))).toBeNull();
    expect(sniffImageType(new TextEncoder().encode("GIF89a"))).toBeNull();
  });
});
