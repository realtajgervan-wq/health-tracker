// Celebration ledger (PLAN §4). Remembers which moments already fired so
// nothing ever replays: keys are (date, type), written when a celebration is
// ENQUEUED (a reload mid-animation can't replay it), pruned after 21 days.
//
// Storage is localStorage under "ht:fired:v1", but every access is wrapped:
// private mode / blocked site data throws, and then the ledger keeps working
// from an in-memory Set for the session. Storage is injectable for tests.

import type { Macro } from "./criteria";

export type CelebrationType = "day-locked" | `macro-hit:${Macro}` | "week-complete";

export const LEDGER_STORAGE_KEY = "ht:fired:v1";
export const LEDGER_KEEP_DAYS = 21;

/** "2026-12-01:day-locked", "2026-12-01:macro-hit:protein",
 *  "2026-11-30:week-complete" (week keys use the Monday date). */
export function celebrationKey(date: string, type: CelebrationType): string {
  return `${date}:${type}`;
}

/** The YYYY-MM-DD a key belongs to, or null for a malformed key. */
export function keyDate(key: string): string | null {
  const date = key.slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(date) && key[10] === ":" ? date : null;
}

/** The subset of the Web Storage API the ledger needs. */
export interface LedgerStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export interface Ledger {
  hasFired(key: string): boolean;
  markFired(key: string): void;
  /** Drop keys dated more than `keepDays` before `today` (and malformed ones). */
  prune(today: string, keepDays?: number): void;
}

/** YYYY-MM-DD shifted by whole days, in UTC so DST can't skew it. */
function shiftDay(day: string, delta: number): string {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + delta)).toISOString().slice(0, 10);
}

function browserStorage(): LedgerStorage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null; // merely touching localStorage can throw when site data is blocked
  }
}

/**
 * Build a ledger over `storage`. With no argument it uses localStorage,
 * resolved lazily so the module is safe to import during SSR. Pass `null` for
 * a memory-only ledger.
 */
export function createLedger(storage?: LedgerStorage | null): Ledger {
  const memory = new Set<string>();
  const getStorage = () => (storage === undefined ? browserStorage() : storage);

  // Merge what's persisted into memory. Re-read on every call so a moment fired
  // in another tab isn't replayed here.
  function load(): void {
    const s = getStorage();
    if (!s) return;
    try {
      const parsed: unknown = JSON.parse(s.getItem(LEDGER_STORAGE_KEY) ?? "[]");
      if (Array.isArray(parsed)) {
        for (const k of parsed) if (typeof k === "string") memory.add(k);
      }
    } catch {
      // unreadable or corrupt: memory stays authoritative
    }
  }

  function save(): void {
    const s = getStorage();
    if (!s) return;
    try {
      s.setItem(LEDGER_STORAGE_KEY, JSON.stringify([...memory]));
    } catch {
      // quota / private mode: memory still holds the key for this session
    }
  }

  return {
    hasFired(key) {
      load();
      return memory.has(key);
    },
    markFired(key) {
      load();
      if (memory.has(key)) return;
      memory.add(key);
      save();
    },
    prune(today, keepDays = LEDGER_KEEP_DAYS) {
      load();
      const cutoff = shiftDay(today, -keepDays);
      let changed = false;
      for (const k of memory) {
        const d = keyDate(k);
        if (d === null || d < cutoff) {
          memory.delete(k);
          changed = true;
        }
      }
      if (changed) save();
    },
  };
}

/** The app-wide ledger, backed by localStorage. */
export const ledger: Ledger = createLedger();
