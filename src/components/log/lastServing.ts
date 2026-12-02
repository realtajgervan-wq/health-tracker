// Remembered serving per food (DESIGN-v2 §Faster logging). The server's
// /api/log/recent is the primary source (it knows the last grams logged on any
// device); this localStorage map is the fallback for foods that have aged out
// of the recent window. Every access is try/catch: private mode or blocked
// storage simply means no memory.

const KEY = "ht:lastServing:v1";
/** Keep the map small: newest N foods only. */
const MAX_FOODS = 200;

type ServingMap = Record<string, number>;

function read(): ServingMap {
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? (parsed as ServingMap) : {};
  } catch {
    return {};
  }
}

/** Last grams logged for a food on this device, or null. */
export function storedServing(foodId: string): number | null {
  const g = read()[foodId];
  return typeof g === "number" && Number.isFinite(g) && g > 0 ? g : null;
}

export function rememberServing(foodId: string, grams: number): void {
  try {
    const map = read();
    delete map[foodId]; // re-insert so insertion order = recency
    map[foodId] = grams;
    const keys = Object.keys(map);
    for (const k of keys.slice(0, Math.max(0, keys.length - MAX_FOODS))) delete map[k];
    window.localStorage.setItem(KEY, JSON.stringify(map));
  } catch {
    // storage unavailable: nothing to remember
  }
}
