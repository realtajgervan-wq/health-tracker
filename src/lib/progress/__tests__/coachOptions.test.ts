import { describe, expect, it } from "vitest";
import { suggestMacroAdjustment, HARD_FLOOR_KCAL } from "../coach";
import { coachConfidence, coachOptions } from "../coachOptions";
import type { MacroTargets } from "@/lib/goals/types";

const current: MacroTargets = { kcal: 2400, protein_g: 160, carbs_g: 260, fat_g: 80 };

function ok(delta: number, floor = HARD_FLOOR_KCAL) {
  return {
    status: "ok" as const,
    estimatedTdee: 2600,
    currentKcal: current.kcal,
    suggestedKcal: current.kcal + delta,
    deltaKcal: delta,
    suggested: { ...current, kcal: current.kcal + delta },
    effectiveRate: 0.5,
    rateClamped: false,
    rateWarning: null,
    cappedByLimit: false,
    flooredByBmr: false,
    flooredByHardFloor: false,
    floor,
    proteinFloored: false,
  };
}

describe("coachOptions", () => {
  it("offers gentle (half), suggested and keep", () => {
    const opts = coachOptions(ok(-240), current);
    expect(opts.map((o) => o.id)).toEqual(["gentle", "suggested", "keep"]);
    expect(opts[0].targets.kcal).toBe(2280);
    expect(opts[0].targets.protein_g).toBe(160);
    expect(opts[2].targets).toEqual(current);
  });

  it("keeps the gentle option between current and suggested, above the floor", () => {
    const opts = coachOptions(ok(-240, 2300), current);
    const gentle = opts.find((o) => o.id === "gentle");
    if (gentle) {
      expect(gentle.targets.kcal).toBeGreaterThanOrEqual(2300);
      expect(gentle.targets.kcal).toBeLessThan(current.kcal);
    }
  });

  it("offers only keep when no change is suggested", () => {
    expect(coachOptions(ok(0), current).map((o) => o.id)).toEqual(["keep"]);
  });

  it("works on a real suggestion", () => {
    const s = suggestMacroAdjustment({
      mode: "cut",
      targetRate: 0.5,
      current,
      avgDailyKcal: 2400,
      loggedDays: 7,
      smoothedWeight: Array.from({ length: 8 }, (_, i) => ({ date: `2026-11-${String(10 + 2 * i).padStart(2, "0")}`, value: 80 })),
      weighInCount: 8,
      profile: null,
    });
    expect(s.status).toBe("ok");
    if (s.status === "ok") {
      for (const o of coachOptions(s, current)) expect(o.targets.kcal).toBeGreaterThanOrEqual(Math.min(s.floor, current.kcal));
    }
  });
});

describe("coachConfidence", () => {
  it("grades the data honestly", () => {
    expect(coachConfidence({ weighIns: 2, spanDays: 3, loggedDays: 7 }).label).toBe("Low");
    expect(coachConfidence({ weighIns: 4, spanDays: 7, loggedDays: 5 }).label).toBe("Medium");
    expect(coachConfidence({ weighIns: 9, spanDays: 15, loggedDays: 7 }).label).toBe("High");
    expect(coachConfidence({ weighIns: 1, spanDays: 1, loggedDays: 1 }).basis).toBe("1 weigh-in, 1 day logged");
  });
});
