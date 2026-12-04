// Story navigation rules for the Weekly Wrapped story (DESIGN-v2 §Reward
// moments item 5). Pure so the gesture thresholds are pinned by tests.

/** Horizontal travel that counts as a swipe. */
export const SWIPE_PX = 40;
/** Movement still treated as a tap (finger jitter). */
export const TAP_SLOP_PX = 10;
/** The left share of the stage that steps back on tap; the rest goes forward. */
export const BACK_ZONE = 1 / 3;

export type StoryMove = "next" | "prev" | null;

/**
 * Decide what a finished pointer gesture means.
 * - A mostly horizontal drag of at least SWIPE_PX: swipe left = next,
 *   swipe right = previous.
 * - A near-stationary press: a tap. The left third goes back, the right two
 *   thirds go forward.
 * - Anything else (a vertical scroll, a short wobble): nothing.
 */
export function resolveGesture(g: {
  dx: number;
  dy: number;
  /** Pointer-up x relative to the stage's left edge. */
  x: number;
  width: number;
}): StoryMove {
  const adx = Math.abs(g.dx);
  const ady = Math.abs(g.dy);
  if (adx >= SWIPE_PX && adx > ady) return g.dx < 0 ? "next" : "prev";
  if (adx <= TAP_SLOP_PX && ady <= TAP_SLOP_PX && g.width > 0) {
    return g.x < g.width * BACK_ZONE ? "prev" : "next";
  }
  return null;
}

/** Apply a move to an index, staying inside [0, count - 1]. */
export function step(index: number, move: StoryMove, count: number): number {
  if (count <= 0) return 0;
  const next = move === "next" ? index + 1 : move === "prev" ? index - 1 : index;
  return Math.min(Math.max(next, 0), count - 1);
}
