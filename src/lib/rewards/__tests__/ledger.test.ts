import { describe, expect, it } from "vitest";
import {
  celebrationKey,
  createLedger,
  keyDate,
  LEDGER_STORAGE_KEY,
  type LedgerStorage,
} from "../ledger";

function memoryStorage(): LedgerStorage & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => void data.set(k, v),
  };
}

const throwing: LedgerStorage = {
  getItem: () => {
    throw new Error("SecurityError");
  },
  setItem: () => {
    throw new Error("QuotaExceededError");
  },
};

describe("celebrationKey", () => {
  it("keys by (date, type)", () => {
    expect(celebrationKey("2026-12-01", "day-locked")).toBe("2026-12-01:day-locked");
    expect(celebrationKey("2026-12-01", "macro-hit:protein")).toBe(
      "2026-12-01:macro-hit:protein",
    );
    expect(celebrationKey("2026-11-30", "week-complete")).toBe("2026-11-30:week-complete");
  });

  it("round-trips the date", () => {
    expect(keyDate(celebrationKey("2026-12-01", "macro-hit:fat"))).toBe("2026-12-01");
    expect(keyDate("garbage")).toBeNull();
    expect(keyDate("2026-12-01day-locked")).toBeNull();
  });
});

describe("ledger", () => {
  it("is idempotent: a key fires once", () => {
    const storage = memoryStorage();
    const ledger = createLedger(storage);
    const key = celebrationKey("2026-12-01", "day-locked");

    expect(ledger.hasFired(key)).toBe(false);
    ledger.markFired(key);
    ledger.markFired(key);
    expect(ledger.hasFired(key)).toBe(true);
    expect(JSON.parse(storage.data.get(LEDGER_STORAGE_KEY)!)).toEqual([key]);
  });

  it("keeps different dates and types separate", () => {
    const ledger = createLedger(memoryStorage());
    ledger.markFired(celebrationKey("2026-12-01", "macro-hit:protein"));
    expect(ledger.hasFired(celebrationKey("2026-12-01", "macro-hit:carbs"))).toBe(false);
    expect(ledger.hasFired(celebrationKey("2026-12-02", "macro-hit:protein"))).toBe(false);
  });

  it("persists across instances (a reload can't replay a moment)", () => {
    const storage = memoryStorage();
    createLedger(storage).markFired("2026-12-01:day-locked");
    expect(createLedger(storage).hasFired("2026-12-01:day-locked")).toBe(true);
  });

  it("sees keys fired by another instance sharing storage (another tab)", () => {
    const storage = memoryStorage();
    const a = createLedger(storage);
    const b = createLedger(storage);
    expect(b.hasFired("2026-12-01:day-locked")).toBe(false);
    a.markFired("2026-12-01:day-locked");
    expect(b.hasFired("2026-12-01:day-locked")).toBe(true);
  });

  it("prunes keys older than 21 days, keeping the boundary day", () => {
    const storage = memoryStorage();
    const ledger = createLedger(storage);
    ledger.markFired("2026-11-09:day-locked"); // 22 days before → dropped
    ledger.markFired("2026-11-10:week-complete"); // exactly 21 days → kept
    ledger.markFired("2026-12-01:macro-hit:fat");
    ledger.prune("2026-12-01");

    expect(ledger.hasFired("2026-11-09:day-locked")).toBe(false);
    expect(ledger.hasFired("2026-11-10:week-complete")).toBe(true);
    expect(ledger.hasFired("2026-12-01:macro-hit:fat")).toBe(true);
    expect(JSON.parse(storage.data.get(LEDGER_STORAGE_KEY)!)).not.toContain(
      "2026-11-09:day-locked",
    );
  });

  it("prunes across a month/year boundary and honours keepDays", () => {
    const ledger = createLedger(memoryStorage());
    ledger.markFired("2025-12-30:day-locked");
    ledger.markFired("2026-01-02:day-locked");
    ledger.prune("2026-01-05", 3);
    expect(ledger.hasFired("2025-12-30:day-locked")).toBe(false);
    expect(ledger.hasFired("2026-01-02:day-locked")).toBe(true);
  });

  it("drops corrupt entries on prune and survives corrupt JSON", () => {
    const storage = memoryStorage();
    storage.setItem(LEDGER_STORAGE_KEY, "{not json");
    const ledger = createLedger(storage);
    expect(ledger.hasFired("2026-12-01:day-locked")).toBe(false);
    ledger.markFired("2026-12-01:day-locked");
    expect(ledger.hasFired("2026-12-01:day-locked")).toBe(true);

    storage.setItem(LEDGER_STORAGE_KEY, JSON.stringify(["junk", 42, "2026-12-01:day-locked"]));
    const fresh = createLedger(storage);
    fresh.prune("2026-12-01");
    expect(JSON.parse(storage.data.get(LEDGER_STORAGE_KEY)!)).toEqual([
      "2026-12-01:day-locked",
    ]);
  });

  it("falls back to memory when storage throws", () => {
    const ledger = createLedger(throwing);
    const key = celebrationKey("2026-12-01", "day-locked");
    expect(() => ledger.hasFired(key)).not.toThrow();
    expect(ledger.hasFired(key)).toBe(false);
    expect(() => ledger.markFired(key)).not.toThrow();
    expect(ledger.hasFired(key)).toBe(true);
    expect(() => ledger.prune("2026-12-01")).not.toThrow();
    expect(ledger.hasFired(key)).toBe(true);
  });

  it("works memory-only with null storage and outside a browser", () => {
    const memoryOnly = createLedger(null);
    memoryOnly.markFired("2026-12-01:day-locked");
    expect(memoryOnly.hasFired("2026-12-01:day-locked")).toBe(true);

    const defaulted = createLedger(); // no window in the test env
    defaulted.markFired("2026-12-01:week-complete");
    expect(defaulted.hasFired("2026-12-01:week-complete")).toBe(true);
  });
});
