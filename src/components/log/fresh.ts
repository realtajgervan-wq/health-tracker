// Entries created in this session, so /log can slide in ONLY what was just
// added (not the whole list on load or on day change). A tiny module-level
// registry: useAddEntry marks the new id; EntryRow checks it once on mount.

const FRESH_MS = 4000;
const fresh = new Map<string, number>();

export function markFresh(id: string): void {
  fresh.set(id, Date.now());
}

export function isFresh(id: string): boolean {
  const at = fresh.get(id);
  if (at === undefined) return false;
  if (Date.now() - at > FRESH_MS) {
    fresh.delete(id);
    return false;
  }
  return true;
}
