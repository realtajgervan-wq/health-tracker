// Stable, seeded choices for the Weekly Wrapped: the same week always plays
// back the same way, and different weeks differ. No Math.random anywhere in
// the story, so renders are deterministic and testable.

/** FNV-1a 32-bit hash of a string. */
export function hashString(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** A stable 0..1 value for (seed, salt). */
export function unit(seed: string, salt: string): number {
  return hashString(`${seed}:${salt}`) / 0xffffffff;
}

/** A stable pick from a non-empty list for (seed, salt). */
export function pick<T>(items: readonly T[], seed: string, salt: string): T {
  return items[hashString(`${seed}:${salt}`) % items.length];
}
