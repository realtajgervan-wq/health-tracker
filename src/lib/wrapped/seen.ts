// The Wrapped's memory of what it showed, so it rotates: a small localStorage
// ledger of moment type → the weeks it appeared. Recently shown types are
// down-ranked by the moment engine. Client only; every read is defensive.

const KEY = "ht:wrapped:seen";
/** Weeks of history kept per type. */
const KEEP = 6;

export type SeenLedger = Record<string, string[]>; // type → week starts (YYYY-MM-DD)

export function readSeen(): SeenLedger {
  try {
    const raw = typeof localStorage === "undefined" ? null : localStorage.getItem(KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === "object" ? (parsed as SeenLedger) : {};
  } catch {
    return {};
  }
}

/** Record that these moment types were shown in the week starting `weekStart`. */
export function markSeen(types: readonly string[], weekStart: string): void {
  try {
    const ledger = readSeen();
    for (const t of types) {
      const weeks = new Set([...(ledger[t] ?? []), weekStart]);
      ledger[t] = [...weeks].sort().slice(-KEEP);
    }
    localStorage.setItem(KEY, JSON.stringify(ledger));
  } catch {
    // Private mode / quota: rotation just falls back to the seed.
  }
}

/** Was this type shown in one of the two weeks before `weekStart`? */
export function shownRecently(ledger: SeenLedger, type: string, weekStart: string, weeksBefore: readonly string[]): boolean {
  return (ledger[type] ?? []).some((w) => w !== weekStart && weeksBefore.includes(w));
}
