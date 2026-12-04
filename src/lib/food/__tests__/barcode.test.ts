import { beforeEach, describe, expect, it, vi } from "vitest";
import { FakeDb } from "@/test/fakePrisma";
import { barcodeVariants, isBarcode, ownBarcodeSourceId, upcEToUpcA } from "../barcode";
import type { NormalizedFood } from "../types";

const h = vi.hoisted(() => ({
  db: null as unknown as InstanceType<typeof import("@/test/fakePrisma").FakeDb>,
  off: new Map<string, unknown>(),
  offCalls: [] as string[],
}));
vi.mock("@/lib/db", () => ({
  get prisma() {
    return h.db;
  },
}));
vi.mock("@/lib/food/usda", () => ({ searchUsdaFoods: async () => [] }));
vi.mock("@/lib/food/off", () => ({
  lookupOffBarcode: async (code: string) => {
    h.offCalls.push(code);
    return h.off.get(code) ?? null;
  },
}));

import { createCustomFood, lookupBarcode } from "../index";

const EMPTY = {
  energy_kcal: null, protein_g: null, carbs_g: null, fat_g: null,
} as unknown as NormalizedFood["per100g"];

function offFood(code: string, per100g: Partial<NormalizedFood["per100g"]>): NormalizedFood {
  return {
    source: "off",
    sourceId: code,
    name: "Maple granola",
    brand: "Nature's Path",
    servingOptions: [{ label: "100 g", grams: 100 }],
    defaultServingG: 55,
    per100g: { ...EMPTY, ...per100g } as NormalizedFood["per100g"],
  };
}
const MACROS = { energy_kcal: 450, protein_g: 9, carbs_g: 68, fat_g: 16 };

beforeEach(() => {
  h.db = new FakeDb();
  h.off.clear();
  h.offCalls.length = 0;
});

describe("barcode helpers", () => {
  it("validates 6-14 digits only", () => {
    expect(isBarcode("058449771166")).toBe(true);
    expect(isBarcode("12345")).toBe(false);
    expect(isBarcode("05844977116a")).toBe(false);
    expect(isBarcode("123456789012345")).toBe(false);
  });

  it("expands UPC-E to UPC-A", () => {
    expect(upcEToUpcA("04252614")).toBe("042100005264");
    expect(upcEToUpcA("01234565")).toBe("012345000065");
    expect(upcEToUpcA("12345678")).not.toBeNull();
    expect(upcEToUpcA("21234565")).toBeNull();
  });

  it("tries UPC-A and EAN-13 forms of the same product", () => {
    expect(barcodeVariants("058449771166")).toEqual(["058449771166", "0058449771166"]);
    expect(barcodeVariants("0058449771166")).toEqual(["0058449771166", "058449771166"]);
    expect(barcodeVariants("3017624010701")).toEqual(["3017624010701"]);
    expect(barcodeVariants("04252614")).toEqual(["04252614", "042100005264", "0042100005264"]);
    expect(barcodeVariants("00058449771166")).toContain("058449771166");
  });

  it("own-food sourceIds are per user", () => {
    expect(ownBarcodeSourceId("123456", "a")).not.toBe(ownBarcodeSourceId("123456", "b"));
  });
});

describe("lookupBarcode", () => {
  it("finds a Canadian UPC-A filed on Open Food Facts as EAN-13, and caches it", async () => {
    h.off.set("0058449771166", offFood("0058449771166", MACROS));
    const r = await lookupBarcode("u1", "058449771166");
    expect(r.status).toBe("found");
    expect(h.offCalls).toEqual(["058449771166", "0058449771166"]);
    // Second scan: served from the shared cache, no OFF call.
    h.offCalls.length = 0;
    const again = await lookupBarcode("u2", "058449771166");
    expect(again.status).toBe("found");
    expect(h.offCalls).toEqual([]);
  });

  it("is not_found when no form of the code exists", async () => {
    expect((await lookupBarcode("u1", "0000000000000")).status).toBe("not_found");
  });

  it("is incomplete (with the name) when OFF has no core macros", async () => {
    h.off.set("4000000000001", offFood("4000000000001", { energy_kcal: 200 }));
    const r = await lookupBarcode("u1", "4000000000001");
    expect(r).toEqual({ status: "incomplete", name: "Maple granola", brand: "Nature's Path" });
  });

  it("prefers the user's own food for the code over Open Food Facts", async () => {
    h.off.set("058449771166", offFood("058449771166", MACROS));
    const own = await createCustomFood("u1", {
      name: "My granola",
      brand: null,
      servingGrams: 50,
      perServing: { ...EMPTY, energy_kcal: 200, protein_g: 5, carbs_g: 30, fat_g: 7 },
      barcode: "0058449771166",
    });
    const r = await lookupBarcode("u1", "058449771166");
    expect(r.status === "found" && r.food.id).toBe(own.id);
    expect(h.offCalls).toEqual([]);
    // Someone else scanning it gets the public product.
    const other = await lookupBarcode("u2", "058449771166");
    expect(other.status === "found" && other.food.name).toBe("Maple granola");
  });
});
