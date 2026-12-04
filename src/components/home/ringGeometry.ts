// Pure geometry for the home dial (HeroRing) and its Day-locked moment. No React, no DOM,
// so it's unit-tested on its own. Angles are in degrees with 0 at 12 o'clock
// and positive clockwise, which is also the sense of CSS `rotate()`, so the
// comet can ride the arc as a transform instead of a path recompute.

/** The dial sweeps 270°, open at the bottom. */
export const SWEEP = 270;
/** Start angle: 7:30 on a clock face (bottom-left). */
export const START = -SWEEP / 2;
/** End angle: 4:30 (bottom-right). */
export const END = START + SWEEP;

export interface Point {
  x: number;
  y: number;
}

const clamp01 = (n: number) => (Number.isFinite(n) ? Math.min(Math.max(n, 0), 1) : 0);

/** A point on a circle of radius r around (cx, cy) at `deg` (0 = top, clockwise). */
export function polar(cx: number, cy: number, r: number, deg: number): Point {
  const a = ((deg - 90) * Math.PI) / 180;
  return { x: round(cx + r * Math.cos(a)), y: round(cy + r * Math.sin(a)) };
}

/** Round to 3 decimals so path strings stay short and stable between renders. */
function round(n: number): number {
  return Math.round(n * 1000) / 1000;
}

/** Clockwise SVG arc path from angle a0 to a1 (a1 > a0). */
export function arcPath(cx: number, cy: number, r: number, a0: number, a1: number): string {
  const s = polar(cx, cy, r, a0);
  const e = polar(cx, cy, r, a1);
  const large = a1 - a0 > 180 ? 1 : 0;
  return `M ${s.x} ${s.y} A ${r} ${r} 0 ${large} 1 ${e.x} ${e.y}`;
}

/** The dial angle for a fraction of the sweep, clamped to [0, 1]. */
export function angleFor(fraction: number, start = START, sweep = SWEEP): number {
  return start + sweep * clamp01(fraction);
}

export interface Segment {
  /** Arc angles this segment paints (may overhang its gradient span). */
  a0: number;
  a1: number;
  /** Gradient vector: from the segment's nominal start point to its end point. */
  from: Point;
  to: Point;
  /** Position of each end along the whole sweep, 0..1 (for color stops). */
  t0: number;
  t1: number;
}

/**
 * Split the sweep into `count` equal segments for a faux angular gradient: SVG
 * has no conic gradient, so each segment gets a userSpaceOnUse linearGradient
 * running from its start point to its end point, and the colors at each join
 * match (t1 of one = t0 of the next) so the seams vanish.
 *
 * `overlap` widens each painted arc by that many degrees past its joins to hide
 * anti-aliasing hairlines, and `capOverhang` extends the first and last segment
 * beyond the sweep so a round-capped mask has paint under its caps. The
 * gradient vectors stay on the nominal span; paint beyond them pads with the
 * end color.
 */
export function segments(
  cx: number,
  cy: number,
  r: number,
  count = 3,
  { overlap = 0.6, capOverhang = 0, start = START, sweep = SWEEP } = {},
): Segment[] {
  const step = sweep / count;
  return Array.from({ length: count }, (_, i) => {
    const n0 = start + step * i;
    const n1 = n0 + step;
    const first = i === 0;
    const last = i === count - 1;
    return {
      a0: first ? n0 - capOverhang : n0 - overlap,
      a1: last ? n1 + capOverhang : n1 + overlap,
      from: polar(cx, cy, r, n0),
      to: polar(cx, cy, r, n1),
      t0: i / count,
      t1: (i + 1) / count,
    };
  });
}

/** Linear blend of two #rrggbb colors at t (0 = a, 1 = b). */
export function mixHex(a: string, b: string, t: number): string {
  const pa = parseHex(a);
  const pb = parseHex(b);
  const k = clamp01(t);
  const out = pa.map((v, i) => Math.round(v + (pb[i] - v) * k));
  return `#${out.map((v) => v.toString(16).padStart(2, "0")).join("")}`;
}

function parseHex(hex: string): [number, number, number] {
  const h = hex.replace("#", "");
  const full = h.length === 3 ? [...h].map((c) => c + c).join("") : h;
  const n = parseInt(full, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** A radial tick at a fraction of the sweep, from radius r0 out to r1. */
export function tick(
  cx: number,
  cy: number,
  fraction: number,
  r0: number,
  r1: number,
): { x1: number; y1: number; x2: number; y2: number } {
  const deg = angleFor(fraction);
  const a = polar(cx, cy, r0, deg);
  const b = polar(cx, cy, r1, deg);
  return { x1: a.x, y1: a.y, x2: b.x, y2: b.y };
}

/** Dasharray for a pathLength=100 stroke showing `fraction` of the path. */
export function dash(fraction: number): string {
  const p = round(clamp01(fraction) * 100);
  return `${p} 100`;
}

/**
 * How far past target to draw the overshoot arc: the share above 100%, as a
 * fraction of the sweep (so 120% of target paints a fifth of a lap). 0 at or
 * under target, capped at one full lap.
 */
export function overshootFraction(pct: number): number {
  return clamp01(pct - 1);
}
