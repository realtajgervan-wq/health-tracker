import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import type { MacroTargets } from "@/lib/goals/types";
import type { MacroTotals } from "../criteria";
import { dueMoments, macroMet, momentDuration, momentMessage, type MomentInput } from "../moments";

const TODAY = "2026-12-01";
const TARGETS: MacroTargets = { kcal: 2400, protein_g: 160, carbs_g: 260, fat_g: 75 };

/** Totals as shares of TARGETS. */
function at(kcal: number, protein: number, carbs = 0.5, fat = 0.5): MacroTotals {
  return {
    energy_kcal: TARGETS.kcal * kcal,
    protein_g: TARGETS.protein_g * protein,
    carbs_g: TARGETS.carbs_g * carbs,
    fat_g: TARGETS.fat_g * fat,
  };
}

function input(totals: MacroTotals, rest: Partial<MomentInput> = {}): MomentInput {
  return { date: TODAY, today: TODAY, totals, macroTargets: TARGETS, loaded: true, ...rest };
}

describe("dueMoments", () => {
  it("under (kcal 50%, protein 140%): protein hit only, never day-locked", () => {
    expect(dueMoments(input(at(0.5, 1.4)))).toEqual(["macro-hit:protein"]);
  });

  it("almost (kcal 86%, protein met): no lock", () => {
    const due = dueMoments(input(at(0.86, 1.05)));
    expect(due).not.toContain("day-locked");
    expect(due).toEqual(["macro-hit:protein"]);
  });

  it("over (kcal 115%, protein met): no lock", () => {
    expect(dueMoments(input(at(1.15, 1.2)))).not.toContain("day-locked");
  });

  it("locks inside the window, after the macro hits, in protein/carbs/fat order", () => {
    expect(dueMoments(input(at(0.95, 1.02, 1.0, 1.05)))).toEqual([
      "macro-hit:protein",
      "macro-hit:carbs",
      "macro-hit:fat",
      "day-locked",
    ]);
  });

  it("a past date is never due, even a locked one", () => {
    expect(dueMoments(input(at(1, 1.1, 1, 1), { date: "2026-11-30" }))).toEqual([]);
  });

  it("nothing is due while data is loading", () => {
    expect(dueMoments(input(at(1, 1.1), { loaded: false }))).toEqual([]);
  });

  it("missing targets → nothing due", () => {
    expect(dueMoments(input(at(1, 1.1), { macroTargets: null }))).toEqual([]);
  });

  it("week complete is due once all 7 days are logged, after the day moments", () => {
    const week = { allLogged: true, loaded: true };
    expect(dueMoments(input(at(0.95, 1.1), { week }))).toEqual([
      "macro-hit:protein",
      "day-locked",
      "week-complete",
    ]);
    // Logging alone counts (showing up), so an open day still completes a week.
    expect(dueMoments(input(at(0.3, 0.2), { week }))).toEqual(["week-complete"]);
    expect(dueMoments(input(at(0.3, 0.2), { week: { allLogged: false, loaded: true } }))).toEqual([]);
    expect(dueMoments(input(at(0.3, 0.2), { week: { allLogged: true, loaded: false } }))).toEqual([]);
  });

  it("carbs/fat far past target aren't celebrated as 'met'; protein has no ceiling", () => {
    expect(macroMet("carbs", at(1, 1, 1.3), TARGETS)).toBe(false);
    expect(macroMet("fat", at(1, 1, 0.5, 1.1), TARGETS)).toBe(true);
    expect(macroMet("protein", at(1, 2.5), TARGETS)).toBe(true);
    expect(macroMet("protein", at(1, 0.99), TARGETS)).toBe(false);
  });
});

describe("weight is never part of a moment", () => {
  it("weight data on the input changes nothing", () => {
    const totals = at(0.95, 1.1);
    const withWeight = { ...totals, weight_kg: 72.4, weight: 72.4 } as MacroTotals;
    expect(dueMoments(input(withWeight))).toEqual(dueMoments(input(totals)));
  });

  it("no moment type or message mentions weight", () => {
    const totals = at(0.95, 1.1, 1, 1);
    const all = dueMoments(input(totals, { week: { allLogged: true, loaded: true } }));
    for (const type of all) {
      expect(type).not.toMatch(/weight/i);
      expect(momentMessage(type, totals)).not.toMatch(/weight|kg|lb/i);
    }
  });

  it("the rules module never references weight", () => {
    const src = readFileSync(path.resolve(__dirname, "../moments.ts"), "utf8")
      // the guardrail comment that promises this is allowed
      .replace(/^\/\/.*$/gm, "");
    expect(src).not.toMatch(/weight/i);
  });
});

describe("momentMessage", () => {
  it("is calm and factual", () => {
    const totals = { ...at(0.95, 1), protein_g: 168 };
    expect(momentMessage("macro-hit:protein", { ...totals, protein_g: 160 })).toBe(
      "Protein target met. 160 g.",
    );
    expect(momentMessage("day-locked", totals)).toBe(
      "Day locked. Protein 168 g, calories on target.",
    );
    expect(momentMessage("week-complete", totals)).toBe("Week complete. 7 of 7 days logged.");
  });

  it("never runs past the 2s moment cap", () => {
    for (const t of ["macro-hit:fat", "day-locked", "week-complete"] as const) {
      expect(momentDuration(t)).toBeLessThanOrEqual(2000);
    }
  });
});
