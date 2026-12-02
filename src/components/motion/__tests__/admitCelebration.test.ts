import { describe, expect, it } from "vitest";
import { createLedger } from "@/lib/rewards/ledger";
import { admitCelebration } from "../RewardProvider";

const TODAY = "2026-12-01";

describe("admitCelebration", () => {
  it("admits a moment for today once, keyed by (date, type)", () => {
    const ledger = createLedger(null);
    const req = { type: "day-locked" as const, date: TODAY, message: "Day locked." };
    expect(admitCelebration(req, TODAY, ledger)).toBe("2026-12-01:day-locked");
    expect(admitCelebration(req, TODAY, ledger)).toBeNull();
    expect(ledger.hasFired("2026-12-01:day-locked")).toBe(true);
  });

  it("ignores any date that isn't today, without marking it fired", () => {
    const ledger = createLedger(null);
    const req = { type: "day-locked" as const, date: "2026-11-30", message: "Day locked." };
    expect(admitCelebration(req, TODAY, ledger)).toBeNull();
    expect(ledger.hasFired("2026-11-30:day-locked")).toBe(false);
  });

  it("keys week moments by keyDate (the Monday) while firing today", () => {
    const ledger = createLedger(null);
    const req = {
      type: "week-complete" as const,
      date: TODAY,
      keyDate: "2026-11-30",
      message: "Week complete.",
    };
    expect(admitCelebration(req, TODAY, ledger)).toBe("2026-11-30:week-complete");
    // Re-requesting the same week later in the week stays silent.
    expect(admitCelebration(req, "2026-12-02", ledger)).toBeNull();
    expect(admitCelebration({ ...req, date: "2026-12-02" }, "2026-12-02", ledger)).toBeNull();
  });

  it("honours an explicit key", () => {
    const ledger = createLedger(null);
    const req = { type: "macro-hit:protein" as const, date: TODAY, key: "custom", message: "x" };
    expect(admitCelebration(req, TODAY, ledger)).toBe("custom");
  });
});
