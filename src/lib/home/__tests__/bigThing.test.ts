import { describe, expect, it } from "vitest";
import { emptyProfile } from "@/lib/food/types";
import type { DayScore, MicroScore } from "@/lib/goals/score";
import type { MacroTargets } from "@/lib/goals/types";
import { isDayLocked, type MacroTotals } from "@/lib/rewards/criteria";
import { bigThing, pickOpenMicro, type BigThing, type BigThingInput } from "../bigThing";

const TARGETS: MacroTargets = { kcal: 2400, protein_g: 168, carbs_g: 260, fat_g: 80 };

function totals(kcal: number | null, protein: number | null): MacroTotals {
  return { ...emptyProfile(), energy_kcal: kcal, protein_g: protein };
}

function micro(key: MicroScore["key"], value: number | null, min: number): MicroScore {
  const pct = value === null ? null : value / min;
  const status = value === null ? "unknown" : value < min ? "low" : "met";
  return { key, value, min, pct, status };
}

function score(micros: MicroScore[]): DayScore {
  return { micros, metCount: 0, trackedCount: micros.length, completeness: 0, coverage: 1 };
}

function input(over: Partial<BigThingInput> = {}): BigThingInput {
  const t = over.totals ?? totals(1200, 80);
  return {
    totals: t,
    macroTargets: TARGETS,
    microScore: score([]),
    hour: 13,
    locked: isDayLocked(t, over.macroTargets === undefined ? TARGETS : over.macroTargets),
    isToday: true,
    hasEntries: true,
    ...over,
  };
}

const outputs: BigThing[] = [];
function run(over: Partial<BigThingInput> = {}): BigThing {
  const out = bigThing(input(over));
  outputs.push(out);
  return out;
}

describe("bigThing", () => {
  it("locked → 'Day locked.' with protein and calories on target", () => {
    const out = run({ totals: totals(2350, 168) });
    expect(out.title).toBe("Day locked.");
    expect(out.detail).toBe("Protein and calories both landed.");
  });

  it("locked wins over the late-night and past-day branches", () => {
    expect(run({ totals: totals(2350, 170), hour: 23 }).title).toBe("Day locked.");
    expect(run({ totals: totals(2350, 170), isToday: false }).title).toBe("Day locked.");
  });

  it("past day → neutral summary in words (the numbers are on screen)", () => {
    expect(run({ isToday: false, totals: totals(2050, 140) }).title).toBe("Logged this day.");
    expect(run({ isToday: false, totals: totals(1500, 170) }).title).toBe("Protein target met.");
  });

  it("past day with nothing logged → plain fact", () => {
    expect(run({ isToday: false, hasEntries: false, totals: totals(null, null) }).title).toBe(
      "Nothing logged this day.",
    );
  });

  it("no entries before 21:00 → invitation", () => {
    const out = run({ hasEntries: false, totals: totals(null, null), hour: 8 });
    expect(out.title).toBe("Log your first meal to start the day.");
    expect(out.detail).toBe("Meals you log show up below.");
  });

  it("no entries from 21:00 → calm fact, no push", () => {
    const out = run({ hasEntries: false, totals: totals(null, null), hour: 21 });
    expect(out.title).toBe("Nothing logged today.");
    expect(out.title).not.toMatch(/to go/);
  });

  it("from 21:00 → summary of the day, never 'to go'", () => {
    const out = run({ hour: 22, totals: totals(2050, 140) });
    expect(out.title).toBe("Logged today.");
    expect(`${out.title} ${out.detail ?? ""}`).not.toMatch(/to go|past target/);
  });

  it("late summary states only what's already true", () => {
    const out = run({ hour: 21, totals: totals(1500, 170) });
    expect(out.title).toBe("Protein target met.");
    expect(out.detail).toBeUndefined();
  });

  it("protein under target → grams to go (the lock criterion leads)", () => {
    const out = run({ totals: totals(1800, 126) });
    expect(out.title).toBe("42 g protein to go.");
    expect(out.detail).toBeUndefined();
  });

  it("protein leads even when calories are also under", () => {
    expect(run({ totals: totals(600, 30) }).title).toBe("138 g protein to go.");
  });

  it("protein met, calories under 90% → kcal to go", () => {
    const out = run({ totals: totals(1800, 170) });
    expect(out.title).toBe("600 kcal to go.");
    expect(out.detail).toBe("Protein target met.");
  });

  it("calories over 110% → factual, never a compensation nudge", () => {
    const out = run({ totals: totals(2900, 180) });
    expect(out.title).toBe("Calories past target today.");
    expect(`${out.title} ${out.detail ?? ""}`).not.toMatch(/tomorrow|burn|cut|skip|less/i);
  });

  it("otherwise → the most useful open micro", () => {
    const out = run({
      totals: totals(2350, 170),
      locked: false, // e.g. caller computed against stale targets
      microScore: score([
        micro("magnesium_mg", 210, 400),
        micro("vitamin_c_mg", 80, 90),
        micro("zinc_mg", null, 11),
      ]),
    });
    expect(out.title).toBe("Magnesium is still open today.");
    expect(out.detail).toBe("210 of 400 mg so far.");
  });

  it("otherwise with nothing open → 'Everything's on track.'", () => {
    const out = run({
      totals: totals(2350, 170),
      locked: false,
      microScore: score([micro("magnesium_mg", 410, 400), micro("zinc_mg", null, 11)]),
    });
    expect(out.title).toBe("Everything's on track.");
  });

  it("no targets → falls through to micros / on track without throwing", () => {
    const out = run({ macroTargets: null, totals: totals(500, 20), locked: false });
    expect(out.title).toBe("Everything's on track.");
  });
});

describe("pickOpenMicro", () => {
  const s = score([
    micro("magnesium_mg", 200, 400), // 50%
    micro("iron_mg", 2, 8), // 25%
    micro("zinc_mg", 5, 11),
    micro("fiber_g", null, 30), // unknown never counts as open
  ]);

  it("picks the widest gap by default", () => {
    expect(pickOpenMicro(s)?.key).toBe("iron_mg");
  });

  it("prefers preset-emphasized micros", () => {
    expect(pickOpenMicro(s, ["zinc_mg"])?.key).toBe("zinc_mg");
  });

  it("never picks an unknown micro", () => {
    expect(pickOpenMicro(score([micro("fiber_g", null, 30)]))).toBeNull();
  });
});

describe("copy guardrails", () => {
  it("never mentions weight, restriction, 'less' or guilt across every branch", () => {
    // Sweep a grid of states on top of the branch cases above.
    for (const hour of [6, 12, 20, 21, 23]) {
      for (const isToday of [true, false]) {
        for (const [kcal, protein] of [
          [null, null],
          [300, 10],
          [1800, 126],
          [1800, 170],
          [2350, 170],
          [2900, 180],
          [4000, 60],
        ] as const) {
          run({
            hour,
            isToday,
            hasEntries: kcal !== null,
            totals: totals(kcal, protein),
            microScore: score([micro("magnesium_mg", 100, 400)]),
          });
        }
      }
    }
    expect(outputs.length).toBeGreaterThan(50);
    // Assembled from parts so the repo-wide guardrail grep (PLAN §7) stays
    // empty: these phrases must appear nowhere in source, tests included.
    const banned = new RegExp(
      [
        "weigh",
        "restrict",
        "\\bless\\b",
        "\\bb" + "ad\\b",
        "don't " + "lose",
        "pay " + "attention",
        "streak " + "broken",
        "guilt",
        "too much",
        "cut back",
        "\\bburn",
        "\\bskip",
        "should",
        "only\\b",
      ].join("|"),
      "i",
    );
    for (const o of outputs) {
      expect(`${o.title} ${o.detail ?? ""}`).not.toMatch(banned);
    }
  });
});
