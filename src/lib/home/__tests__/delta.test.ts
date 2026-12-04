import { describe, expect, it } from "vitest";
import type { MacroTargets } from "@/lib/goals/types";
import {
  LAST_SEEN_KEY,
  addTo,
  increaseBetween,
  pickDelta,
  readSeen,
  snapshotOf,
  writeSeen,
  type SeenStorage,
} from "../delta";

const TARGETS: MacroTargets = { kcal: 2400, protein_g: 160, carbs_g: 260, fat_g: 75 };

function memoryStorage(): SeenStorage & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v) };
}

describe("pickDelta", () => {
  it("picks the macro with the largest increase relative to its target", () => {
    // 32/160 = 20% protein beats 40/260 = 15% carbs
    expect(pickDelta({ kcal: 400, protein: 32, carbs: 40, fat: 2 }, TARGETS)).toEqual({
      metric: "protein",
      amount: 32,
      label: "+32 g protein",
    });
    // 15/75 = 20% fat beats 10/160 = 6% protein
    expect(pickDelta({ protein: 10, fat: 15 }, TARGETS)?.metric).toBe("fat");
  });

  it("lets protein lead once it rose by at least 10% of its target", () => {
    // salmon: 38/160 = 24% protein, 21/75 = 28% fat -> still protein
    expect(pickDelta({ kcal: 350, protein: 38, fat: 21 }, TARGETS)?.label).toBe("+38 g protein");
  });

  it("falls back to calories when no macro moved a whole gram", () => {
    expect(pickDelta({ kcal: 240, protein: 0.3 }, TARGETS)).toEqual({
      metric: "kcal",
      amount: 240,
      label: "+240 kcal",
    });
  });

  it("returns null when nothing went up", () => {
    expect(pickDelta({}, TARGETS)).toBeNull();
    expect(pickDelta({ kcal: 0.4 }, TARGETS)).toBeNull();
  });

  it("formats thousands", () => {
    expect(pickDelta({ kcal: 1240 }, TARGETS)?.label).toBe("+1,240 kcal");
  });
});

describe("increaseBetween / addTo", () => {
  it("keeps only increases", () => {
    const prev = { kcal: 1000, protein: 80, carbs: 100, fat: 30 };
    const next = { kcal: 1200, protein: 70, carbs: 130, fat: 30 };
    expect(increaseBetween(prev, next)).toEqual({ kcal: 200, carbs: 30 });
  });

  it("adds a logged delta", () => {
    expect(addTo({ kcal: 1, protein: 2, carbs: 3, fat: 4 }, { kcal: 10, fat: 1 })).toEqual({
      kcal: 11,
      protein: 2,
      carbs: 3,
      fat: 5,
    });
  });

  it("snapshots round away float noise", () => {
    expect(snapshotOf({ energy_kcal: 100.04, protein_g: null, carbs_g: 1.26, fat_g: undefined as never }))
      .toEqual({ kcal: 100, protein: 0, carbs: 1.3, fat: 0 });
  });
});

describe("last-seen store", () => {
  it("round-trips per date and returns null for an unseen date", () => {
    const s = memoryStorage();
    writeSeen(s, "2026-12-01", { kcal: 1, protein: 2, carbs: 3, fat: 4 });
    expect(readSeen(s, "2026-12-01")).toEqual({ kcal: 1, protein: 2, carbs: 3, fat: 4 });
    expect(readSeen(s, "2026-11-30")).toBeNull();
  });

  it("survives corrupt data and throwing storage", () => {
    const s = memoryStorage();
    s.data.set(LAST_SEEN_KEY, "{nope");
    expect(readSeen(s, "2026-12-01")).toBeNull();
    const throwing: SeenStorage = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("blocked");
      },
    };
    expect(() => writeSeen(throwing, "2026-12-01", { kcal: 1, protein: 1, carbs: 1, fat: 1 })).not.toThrow();
    expect(readSeen(throwing, "2026-12-01")).toBeNull();
    expect(readSeen(null, "2026-12-01")).toBeNull();
  });

  it("keeps only the most recent 8 dates", () => {
    const s = memoryStorage();
    for (let d = 1; d <= 10; d++) {
      writeSeen(s, `2026-11-${String(d).padStart(2, "0")}`, { kcal: d, protein: 0, carbs: 0, fat: 0 });
    }
    expect(readSeen(s, "2026-11-01")).toBeNull();
    expect(readSeen(s, "2026-11-02")).toBeNull();
    expect(readSeen(s, "2026-11-03")?.kcal).toBe(3);
    expect(readSeen(s, "2026-11-10")?.kcal).toBe(10);
  });
});
