import { describe, expect, it } from "vitest";
import type { MicroScore, MicroStatus } from "@/lib/goals/score";
import { collapsedContributors, contributorState, sortContributors } from "../contributors";

function m(key: MicroScore["key"], status: MicroStatus, pct: number | null): MicroScore {
  return { key, status, pct, value: pct === null ? null : pct * 100, min: 100 };
}

describe("contributorState", () => {
  it("splits low into Open (< 70%) and Almost (>= 70%)", () => {
    expect(contributorState(m("iron_mg", "low", 0.69))).toBe("open");
    expect(contributorState(m("iron_mg", "low", 0.7))).toBe("almost");
  });

  it("maps the remaining statuses", () => {
    expect(contributorState(m("zinc_mg", "met", 1.1))).toBe("met");
    expect(contributorState(m("zinc_mg", "high", 2))).toBe("high");
    expect(contributorState(m("sodium_mg", "over", 1.2))).toBe("over");
    expect(contributorState(m("sodium_mg", "ok", 0.5))).toBe("ok");
    expect(contributorState(m("zinc_mg", "unknown", null))).toBe("unknown");
  });
});

describe("collapsedContributors", () => {
  const micros: MicroScore[] = [
    m("vitamin_c_mg", "low", 0.1),
    m("folate_mcg", "low", 0.3),
    m("thiamin_mg", "low", 0.3),
    m("copper_mg", "low", 0.35),
    m("calcium_mg", "low", 0.37),
    m("magnesium_mg", "low", 0.41),
    m("zinc_mg", "low", 0.52),
    m("b12_mcg", "low", 0.62),
    m("potassium_mg", "low", 0.48),
    m("iron_mg", "met", 1.2),
    m("vitamin_a_mcg", "unknown", null),
    m("sodium_mg", "ok", 0.6),
  ];

  it("caps at 5 rows, widest gaps first", () => {
    const out = collapsedContributors(micros);
    expect(out.map((x) => x.key)).toEqual([
      "vitamin_c_mg",
      "folate_mcg",
      "thiamin_mg",
      "copper_mg",
      "calcium_mg",
    ]);
  });

  it("always includes over and high, then emphasized gaps", () => {
    const withFlags = [
      ...micros.filter((x) => x.key !== "sodium_mg"),
      m("selenium_mcg", "high", 3),
      m("sodium_mg", "over", 1.3),
    ];
    const out = collapsedContributors(withFlags, ["potassium_mg", "zinc_mg"]);
    expect(out.map((x) => x.key)).toEqual([
      "sodium_mg", // over
      "selenium_mcg", // high
      "potassium_mg", // emphasized (sorted first within Open)
      "zinc_mg", // emphasized
      "vitamin_c_mg", // widest remaining gap
    ]);
  });

  it("never drops a flagged row, even past the cap", () => {
    const flags = [
      m("sodium_mg", "over", 1.3),
      m("zinc_mg", "high", 2),
      m("vitamin_a_mcg", "high", 2),
      m("niacin_mg", "high", 2),
      m("b6_mg", "high", 2),
      m("vitamin_d_mcg", "high", 2),
    ];
    expect(collapsedContributors([...flags, m("iron_mg", "low", 0.1)])).toHaveLength(6);
  });

  it("shows nothing when nothing is open or flagged", () => {
    expect(collapsedContributors([m("iron_mg", "met", 1.1), m("zinc_mg", "unknown", null)])).toEqual(
      [],
    );
  });

  it("sortContributors keeps every row", () => {
    expect(sortContributors(micros)).toHaveLength(micros.length);
  });
});
