import { describe, expect, it } from "vitest";
import type { MacroTargets } from "@/lib/goals/types";
import type { SeriesPoint } from "../types";
import {
  BULK_MAX_PCT_PER_WEEK,
  CUT_MAX_PCT_PER_WEEK,
  DEFAULT_BULK_PCT_PER_WEEK,
  DEFAULT_CUT_PCT_PER_WEEK,
  HARD_FLOOR_KCAL,
  KCAL_PER_KG,
  MAX_ABS_DELTA_KCAL,
  MIN_WEIGH_INS,
  suggestMacroAdjustment,
  type SuggestInput,
} from "../coach";

/** Day `offset` after 2026-06-01 as YYYY-MM-DD (UTC, gap-free). */
function isoDay(offset: number): string {
  return new Date(Date.UTC(2026, 5, 1) + offset * 86_400_000)
    .toISOString()
    .slice(0, 10);
}

/** A perfectly linear weight series from `from`→`to` over `days` calendar days
 *  (days+1 points). linreg recovers exactly `to − from` as the net change. */
function weightSeries(from: number, to: number, days: number): SeriesPoint[] {
  const out: SeriesPoint[] = [];
  for (let i = 0; i <= days; i++) {
    out.push({ date: isoDay(i), value: from + ((to - from) * i) / days });
  }
  return out;
}

const CURRENT: MacroTargets = { kcal: 2200, protein_g: 150, carbs_g: 200, fat_g: 73 };

function baseInput(over: Partial<SuggestInput> = {}): SuggestInput {
  const sw = weightSeries(80, 80, 7); // flat 80 kg over a full week
  return {
    mode: "maintain",
    targetRate: null,
    current: CURRENT,
    smoothedWeight: sw,
    weighInCount: sw.length,
    avgDailyKcal: 2000,
    loggedDays: 6,
    profile: { age: 30, sex: "male", heightCm: 180 },
    ...over,
  };
}

/** Narrow to the ok branch (fails loudly if a test fed insufficient data). */
function ok(result: ReturnType<typeof suggestMacroAdjustment>) {
  if (result.status !== "ok") throw new Error(`expected ok, got: ${result.reason}`);
  return result;
}

describe("sufficiency gate (anti-noise)", () => {
  it("refuses with too few weigh-ins, even over a full week", () => {
    const r = suggestMacroAdjustment(baseInput({ weighInCount: MIN_WEIGH_INS - 1 }));
    expect(r.status).toBe("insufficient_data");
  });

  it("refuses when the weigh-ins span under a week", () => {
    const sw = weightSeries(80, 80, 5); // 6 weigh-ins but only 5 days
    const r = suggestMacroAdjustment(baseInput({ smoothedWeight: sw, weighInCount: sw.length }));
    expect(r.status).toBe("insufficient_data");
  });

  it("refuses with too few logged days", () => {
    const r = suggestMacroAdjustment(baseInput({ loggedDays: 4 }));
    expect(r.status).toBe("insufficient_data");
  });

  it("refuses when there's no average intake", () => {
    const r = suggestMacroAdjustment(baseInput({ avgDailyKcal: null }));
    expect(r.status).toBe("insufficient_data");
  });

  it("proceeds once it has ≥4 weigh-ins over ≥1 week and enough logged days", () => {
    expect(suggestMacroAdjustment(baseInput()).status).toBe("ok");
  });
});

describe("TDEE estimation", () => {
  it("equals average intake when weight holds steady", () => {
    const r = ok(suggestMacroAdjustment(baseInput()));
    expect(r.estimatedTdee).toBe(2000);
  });

  it("reads ABOVE intake when weight is trending down (real deficit)", () => {
    // −1 kg over 7 days ⇒ ~1100 kcal/day under expenditure.
    const sw = weightSeries(81, 80, 7);
    const r = ok(
      suggestMacroAdjustment(baseInput({ smoothedWeight: sw, weighInCount: sw.length })),
    );
    expect(r.estimatedTdee).toBe(2000 + Math.round((1 * KCAL_PER_KG) / 7));
    expect(r.estimatedTdee).toBeGreaterThan(2000);
  });

  it("reads BELOW intake when weight is trending up (real surplus)", () => {
    const sw = weightSeries(80, 81, 7);
    const r = ok(
      suggestMacroAdjustment(baseInput({ smoothedWeight: sw, weighInCount: sw.length })),
    );
    expect(r.estimatedTdee).toBe(2000 - Math.round((1 * KCAL_PER_KG) / 7));
    expect(r.estimatedTdee).toBeLessThan(2000);
  });
});

describe("goal direction & macro distribution", () => {
  it("keeps protein fixed in every suggestion", () => {
    for (const mode of ["maintain", "cut", "lean_bulk"] as const) {
      const r = ok(suggestMacroAdjustment(baseInput({ mode, targetRate: 0.1 })));
      expect(r.suggested.protein_g).toBe(CURRENT.protein_g);
    }
  });

  it("a cut suggests below estimated expenditure", () => {
    // small rate so the deficit doesn't hit the change cap
    const r = ok(suggestMacroAdjustment(baseInput({ mode: "cut", targetRate: 0.1 })));
    expect(r.suggestedKcal).toBeLessThan(r.estimatedTdee);
  });

  it("a lean bulk suggests above estimated expenditure", () => {
    // small %bw rate so the surplus doesn't hit the change cap
    const r = ok(
      suggestMacroAdjustment(
        baseInput({ mode: "lean_bulk", targetRate: 0.1, current: { ...CURRENT, kcal: 2000 } }),
      ),
    );
    expect(r.suggestedKcal).toBeGreaterThan(r.estimatedTdee);
  });

  it("maintain targets estimated expenditure", () => {
    const r = ok(suggestMacroAdjustment(baseInput()));
    expect(r.suggestedKcal).toBe(2000); // TDEE, within cap + above floor
    expect(r.deltaKcal).toBe(-200);
  });

  it("uses the mode's default rate when the rate is null or zero", () => {
    for (const targetRate of [null, 0]) {
      expect(
        ok(suggestMacroAdjustment(baseInput({ mode: "cut", targetRate }))).effectiveRate,
      ).toBe(DEFAULT_CUT_PCT_PER_WEEK);
      expect(
        ok(suggestMacroAdjustment(baseInput({ mode: "lean_bulk", targetRate }))).effectiveRate,
      ).toBe(DEFAULT_BULK_PCT_PER_WEEK);
    }
  });
});

describe("protein floor for training modes", () => {
  it("raises a below-minimum protein target to ~1.6 g/kg and flags it", () => {
    // 100 g at 80 kg = 1.25 g/kg; floor = round(1.6 × 80) = 128.
    const r = ok(
      suggestMacroAdjustment(
        baseInput({ mode: "cut", targetRate: 0.1, current: { ...CURRENT, protein_g: 100 } }),
      ),
    );
    expect(r.suggested.protein_g).toBe(128);
    expect(r.proteinFloored).toBe(true);
  });

  it("keeps a protein target already above the minimum (override wins)", () => {
    // CURRENT protein 150 g at 80 kg = 1.875 g/kg, above the 1.6 floor.
    const r = ok(suggestMacroAdjustment(baseInput({ mode: "cut", targetRate: 0.1 })));
    expect(r.suggested.protein_g).toBe(CURRENT.protein_g);
    expect(r.proteinFloored).toBe(false);
  });

  it("does not floor protein in maintain mode", () => {
    const r = ok(
      suggestMacroAdjustment(baseInput({ current: { ...CURRENT, protein_g: 100 } })),
    );
    expect(r.suggested.protein_g).toBe(100);
    expect(r.proteinFloored).toBe(false);
  });
});

describe("guardrail 1 — healthy-rate clamp + warning", () => {
  it("clamps an aggressive cut and warns", () => {
    const r = ok(suggestMacroAdjustment(baseInput({ mode: "cut", targetRate: 2 })));
    expect(r.effectiveRate).toBe(CUT_MAX_PCT_PER_WEEK);
    expect(r.rateClamped).toBe(true);
    expect(r.rateWarning).toBeTruthy();
  });

  it("clamps an aggressive bulk and warns", () => {
    const r = ok(suggestMacroAdjustment(baseInput({ mode: "lean_bulk", targetRate: 1 })));
    expect(r.effectiveRate).toBe(BULK_MAX_PCT_PER_WEEK);
    expect(r.rateClamped).toBe(true);
    expect(r.rateWarning).toBeTruthy();
  });

  it("does not warn for a rate within the healthy range", () => {
    const r = ok(suggestMacroAdjustment(baseInput({ mode: "cut", targetRate: 0.5 })));
    expect(r.rateClamped).toBe(false);
    expect(r.rateWarning).toBeNull();
  });
});

describe("guardrail 2 — per-week change cap", () => {
  it("caps at the ±250 kcal absolute limit", () => {
    // current 3000 ⇒ 10% (300) > 250, so the absolute cap binds.
    const r = ok(
      suggestMacroAdjustment(
        baseInput({ mode: "cut", targetRate: 1, current: { ...CURRENT, kcal: 3000 } }),
      ),
    );
    expect(r.deltaKcal).toBe(-MAX_ABS_DELTA_KCAL);
    expect(r.cappedByLimit).toBe(true);
  });

  it("caps at the ±10% limit when that's tighter", () => {
    // current 2000 ⇒ 10% (200) < 250, so the percentage cap binds.
    const r = ok(
      suggestMacroAdjustment(
        baseInput({ mode: "cut", targetRate: 1, current: { ...CURRENT, kcal: 2000 } }),
      ),
    );
    expect(r.deltaKcal).toBe(-200);
    expect(r.cappedByLimit).toBe(true);
  });
});

describe("guardrail 3 — floor wins over the deficit", () => {
  it("never suggests below the Mifflin–St Jeor BMR", () => {
    // BMR(male,30,180,80) = 1780; current near it so the cap can't reach the floor.
    const r = ok(
      suggestMacroAdjustment(
        baseInput({ mode: "cut", targetRate: 1, current: { ...CURRENT, kcal: 1850 } }),
      ),
    );
    expect(r.flooredByBmr).toBe(true);
    expect(r.suggestedKcal).toBe(1780);
    expect(r.floor).toBe(1780);
  });

  it("never suggests below the hard floor when no profile is available", () => {
    const r = ok(
      suggestMacroAdjustment(
        baseInput({
          mode: "cut",
          targetRate: 1,
          profile: null,
          current: { kcal: 1300, protein_g: 120, carbs_g: 100, fat_g: 40 },
        }),
      ),
    );
    expect(r.flooredByHardFloor).toBe(true);
    expect(r.flooredByBmr).toBe(false);
    expect(r.suggestedKcal).toBe(HARD_FLOOR_KCAL);
  });

  it("does not floor a comfortable suggestion", () => {
    const r = ok(suggestMacroAdjustment(baseInput()));
    expect(r.flooredByBmr).toBe(false);
    expect(r.flooredByHardFloor).toBe(false);
  });
});
