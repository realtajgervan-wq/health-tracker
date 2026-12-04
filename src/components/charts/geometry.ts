// Pure chart geometry for the trend charts (DESIGN-v2 §Charts). No React, no
// DOM: path strings, ticks, nearest-point lookup and a personal-baseline band,
// all unit-tested in ./__tests__/geometry.test.ts.

export interface XY {
  x: number;
  y: number;
}

/** Day number (days since epoch, UTC) for a YYYY-MM-DD string. */
export function dayNumber(day: string): number {
  const [y, m, d] = day.split("-").map(Number);
  return Date.UTC(y, m - 1, d) / 86_400_000;
}

const sign = (v: number) => (v < 0 ? -1 : 1);

/**
 * Tangent at an interior point (Steffen / Fritsch-Carlson style, as in d3's
 * curveMonotoneX): zero at a local extremum, otherwise a weighted mean of the
 * neighbouring secants clamped so the curve can never overshoot the data.
 */
function interiorTangent(p0: XY, p1: XY, p2: XY): number {
  const h0 = p1.x - p0.x;
  const h1 = p2.x - p1.x;
  const s0 = h0 ? (p1.y - p0.y) / h0 : 0;
  const s1 = h1 ? (p2.y - p1.y) / h1 : 0;
  if (s0 * s1 <= 0) return 0;
  const h = h0 + h1;
  const p = h ? (s0 * h1 + s1 * h0) / h : 0;
  return (sign(s0) + sign(s1)) * Math.min(Math.abs(s0), Math.abs(s1), 0.5 * Math.abs(p));
}

/** One-sided tangent at an end point, given its neighbour's tangent. */
function endTangent(a: XY, b: XY, neighbour: number): number {
  const h = b.x - a.x;
  if (!h) return neighbour;
  const secant = (b.y - a.y) / h;
  const t = (3 * secant - neighbour) / 2;
  // Keep the end monotone too: never point against the secant, never steeper
  // than 3x it.
  if (secant === 0 || t * secant <= 0) return 0;
  return Math.abs(t) > 3 * Math.abs(secant) ? 3 * secant : t;
}

/** Tangent per point for monotone cubic interpolation. */
export function monotoneTangents(pts: XY[]): number[] {
  const n = pts.length;
  if (n < 2) return pts.map(() => 0);
  if (n === 2) {
    const h = pts[1].x - pts[0].x;
    const s = h ? (pts[1].y - pts[0].y) / h : 0;
    return [s, s];
  }
  const m = new Array<number>(n).fill(0);
  for (let i = 1; i < n - 1; i++) m[i] = interiorTangent(pts[i - 1], pts[i], pts[i + 1]);
  m[0] = endTangent(pts[0], pts[1], m[1]);
  m[n - 1] = endTangent(pts[n - 2], pts[n - 1], m[n - 2]);
  return m;
}

const r = (v: number) => Math.round(v * 100) / 100;

/**
 * SVG path through every point as a monotone cubic: smooth, but it never
 * invents a peak or dip the data doesn't have (no overshoot between points).
 * Points must be sorted by x.
 */
export function monotonePath(pts: XY[]): string {
  if (pts.length === 0) return "";
  const first = `M${r(pts[0].x)},${r(pts[0].y)}`;
  if (pts.length === 1) return first;
  const m = monotoneTangents(pts);
  let d = first;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const dx = (b.x - a.x) / 3;
    d += `C${r(a.x + dx)},${r(a.y + dx * m[i])} ${r(b.x - dx)},${r(b.y - dx * m[i + 1])} ${r(b.x)},${r(b.y)}`;
  }
  return d;
}

/**
 * The same curve split before its last segment: `head` runs through every
 * point but the last, `tail` is the final segment on its own. Tangents come
 * from the whole series, so the two join seamlessly. Used to draw a partial
 * day (today, still in progress) differently from the settled ones.
 */
export function monotonePathSplit(pts: XY[]): { head: string; tail: string } {
  if (pts.length < 2) return { head: monotonePath(pts), tail: "" };
  const m = monotoneTangents(pts);
  const seg = (i: number) => {
    const a = pts[i];
    const b = pts[i + 1];
    const dx = (b.x - a.x) / 3;
    return `C${r(a.x + dx)},${r(a.y + dx * m[i])} ${r(b.x - dx)},${r(b.y - dx * m[i + 1])} ${r(b.x)},${r(b.y)}`;
  };
  let head = `M${r(pts[0].x)},${r(pts[0].y)}`;
  for (let i = 0; i < pts.length - 2; i++) head += seg(i);
  const n = pts.length;
  const tail = `M${r(pts[n - 2].x)},${r(pts[n - 2].y)}${seg(n - 2)}`;
  return { head, tail };
}

/** Width in px of the longest label at ~10px mono, plus a gap. */
export function labelGutter(labels: string[], charPx = 6.2, gap = 10, min = 16): number {
  const longest = labels.reduce((n, l) => Math.max(n, l.length), 0);
  return Math.max(min, Math.ceil(longest * charPx + gap));
}

/** The same curve closed down to `baseY`, for a gradient area fill. */
export function monotoneAreaPath(pts: XY[], baseY: number): string {
  if (pts.length < 2) return "";
  const last = pts[pts.length - 1];
  return `${monotonePath(pts)}L${r(last.x)},${r(baseY)}L${r(pts[0].x)},${r(baseY)}Z`;
}

/** Index of the x closest to `x` (xs sorted ascending). -1 when empty. */
export function nearestIndex(xs: number[], x: number): number {
  if (xs.length === 0) return -1;
  let lo = 0;
  let hi = xs.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (xs[mid] <= x) lo = mid;
    else hi = mid;
  }
  return Math.abs(xs[hi] - x) < Math.abs(xs[lo] - x) ? hi : lo;
}

/** A 1/2/2.5/5 x 10^k step that splits [min, max] into about `count` parts. */
function niceStep(span: number, count: number): number {
  const raw = span / Math.max(1, count);
  const mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const norm = raw / mag;
  const nice = norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 2.5 ? 2.5 : norm <= 5 ? 5 : 10;
  return nice * mag;
}

/** Round gridline values strictly inside (min, max). */
export function niceTicks(min: number, max: number, count = 3): number[] {
  if (!(max > min) || !Number.isFinite(min) || !Number.isFinite(max)) return [];
  const step = niceStep(max - min, count);
  const out: number[] = [];
  for (let v = Math.ceil(min / step) * step; v < max - step * 1e-9; v += step) {
    if (v > min + step * 1e-9) out.push(Math.round(v / step) * step);
  }
  // A step that rounded up can leave a single gridline: ask for a finer one.
  if (out.length < 2 && count < 12) return niceTicks(min, max, count * 2);
  return out;
}

/**
 * Personal baseline: the middle half (25th to 75th percentile) of the values.
 * null below `minPoints`, where a "usual range" would be noise.
 */
export function baselineBand(
  values: number[],
  minPoints = 5,
): { lo: number; hi: number } | null {
  if (values.length < minPoints) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const q = (p: number) => {
    const i = (sorted.length - 1) * p;
    const lo = Math.floor(i);
    const hi = Math.ceil(i);
    return sorted[lo] + (sorted[hi] - sorted[lo]) * (i - lo);
  };
  const lo = q(0.25);
  const hi = q(0.75);
  return hi > lo ? { lo, hi } : null;
}
