// On sign out, forget everything this device kept about the person: the
// coach's history, Wrapped rotation, celebration ledger, remembered servings
// and any session-scoped "last seen" totals. All of it lives under the "ht:"
// prefix. The sound preference is a device setting, not personal data, so it
// stays.

const KEEP = new Set(["ht:sound"]);

function clear(storage: Storage | undefined) {
  if (!storage) return;
  try {
    const doomed: string[] = [];
    for (let i = 0; i < storage.length; i++) {
      const key = storage.key(i);
      if (key && key.startsWith("ht:") && !KEEP.has(key)) doomed.push(key);
    }
    for (const key of doomed) storage.removeItem(key);
  } catch {
    // Storage blocked: nothing stored, nothing to clear.
  }
}

export function clearLocalUserData(): void {
  if (typeof window === "undefined") return;
  clear(window.localStorage);
  clear(window.sessionStorage);
}
