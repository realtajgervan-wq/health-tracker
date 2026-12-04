import { describe, expect, it } from "vitest";
import {
  baselineBand,
  dayNumber,
  monotoneAreaPath,
  labelGutter,
  monotonePath,
  monotonePathSplit,
  monotoneTangents,
  nearestIndex,
  niceTicks,
  type XY,
} from "../geometry";

/** Sample every cubic segment of a monotonePath output. */
function sample(d: string, steps = 24): XY[] {
  const nums = (d.match(/-?\d+(\.\d+)?/g) ?? []).map(Number);
  const out: XY[] = [{ x: nums[0], y: nums[1] }];
  let p0 = out[0];
  for (let i = 2; i + 5 < nums.length + 1; i += 6) {
    const [c1x, c1y, c2x, c2y, x, y] = nums.slice(i, i + 6);
    for (let k = 1; k <= steps; k++) {
      const t = k / steps;
      const u = 1 - t;
      out.push({
        x: u * u * u * p0.x + 3 * u * u * t * c1x + 3 * u * t * t * c2x + t * t * t * x,
        y: u * u * u * p0.y + 3 * u * u * t * c1y + 3 * u * t * t * c2y + t * t * t * y,
      });
    }
    p0 = { x, y };
  }
  return out;
}

describe("monotonePath", () => {
  it("handles empty, single and two points", () => {
    expect(monotonePath([])).toBe("");
    expect(monotonePath([{ x: 1, y: 2 }])).toBe("M1,2");
    const two = monotonePath([
      { x: 0, y: 0 },
      { x: 3, y: 3 },
    ]);
    // A straight segment: control points on the line.
    expect(two).toBe("M0,0C1,1 2,2 3,3");
  });

  it("passes through every data point", () => {
    const pts = [
      { x: 0, y: 10 },
      { x: 10, y: 40 },
      { x: 20, y: 25 },
      { x: 35, y: 60 },
      { x: 50, y: 55 },
    ];
    const d = monotonePath(pts);
    for (const p of pts) expect(d).toContain(`${p.x},${p.y}`);
  });

  it("never overshoots monotone data", () => {
    const pts = [
      { x: 0, y: 0 },
      { x: 10, y: 1 },
      { x: 20, y: 30 },
      { x: 30, y: 31 },
      { x: 40, y: 80 },
    ];
    const s = sample(monotonePath(pts));
    for (let i = 1; i < s.length; i++) expect(s[i].y).toBeGreaterThanOrEqual(s[i - 1].y - 1e-6);
    expect(Math.max(...s.map((p) => p.y))).toBeLessThanOrEqual(80 + 1e-6);
  });

  it("keeps a flat run flat and peaks at the data", () => {
    const pts = [
      { x: 0, y: 5 },
      { x: 10, y: 5 },
      { x: 20, y: 9 },
      { x: 30, y: 2 },
    ];
    const m = monotoneTangents(pts);
    expect(m[1]).toBe(0); // flat on one side
    expect(m[2]).toBe(0); // local extremum
    const s = sample(monotonePath(pts));
    expect(Math.max(...s.map((p) => p.y))).toBeLessThanOrEqual(9 + 1e-6);
    expect(Math.min(...s.map((p) => p.y))).toBeGreaterThanOrEqual(2 - 1e-6);
  });

  it("tolerates duplicate x without NaN", () => {
    const d = monotonePath([
      { x: 0, y: 1 },
      { x: 0, y: 2 },
      { x: 5, y: 3 },
    ]);
    expect(d).not.toContain("NaN");
  });
});

describe("monotoneAreaPath", () => {
  it("closes down to the baseline", () => {
    const d = monotoneAreaPath(
      [
        { x: 0, y: 4 },
        { x: 10, y: 2 },
      ],
      20,
    );
    expect(d.endsWith("L10,20L0,20Z")).toBe(true);
    expect(monotoneAreaPath([{ x: 0, y: 0 }], 10)).toBe("");
  });
});

describe("nearestIndex", () => {
  it("finds the closest x", () => {
    const xs = [0, 10, 20, 40];
    expect(nearestIndex([], 3)).toBe(-1);
    expect(nearestIndex([7], 100)).toBe(0);
    expect(nearestIndex(xs, -5)).toBe(0);
    expect(nearestIndex(xs, 4)).toBe(0);
    expect(nearestIndex(xs, 6)).toBe(1);
    expect(nearestIndex(xs, 31)).toBe(3);
    expect(nearestIndex(xs, 99)).toBe(3);
  });
});

describe("niceTicks", () => {
  it("returns round values inside the domain", () => {
    expect(niceTicks(0, 100, 4)).toEqual([25, 50, 75]);
    expect(niceTicks(181.3, 186.9, 3)).toEqual([182, 184, 186]);
    for (const t of niceTicks(6.1, 8.4, 3)) {
      expect(t).toBeGreaterThan(6.1);
      expect(t).toBeLessThan(8.4);
    }
  });
  it("is empty for a degenerate domain", () => {
    expect(niceTicks(5, 5)).toEqual([]);
    expect(niceTicks(Number.NaN, 1)).toEqual([]);
  });
});

describe("baselineBand", () => {
  it("is the interquartile range", () => {
    expect(baselineBand([1, 2, 3, 4, 5])).toEqual({ lo: 2, hi: 4 });
  });
  it("is null with too few points or no spread", () => {
    expect(baselineBand([1, 2, 3])).toBeNull();
    expect(baselineBand([4, 4, 4, 4, 4])).toBeNull();
  });
});

describe("dayNumber", () => {
  it("spaces consecutive days by one", () => {
    expect(dayNumber("2026-03-01") - dayNumber("2026-02-28")).toBe(1);
    expect(dayNumber("2026-11-02") - dayNumber("2026-11-01")).toBe(1);
  });
});

describe("monotonePathSplit", () => {
  const pts = [
    { x: 0, y: 10 },
    { x: 10, y: 40 },
    { x: 20, y: 25 },
    { x: 30, y: 60 },
  ];
  it("joins back into the full curve", () => {
    const { head, tail } = monotonePathSplit(pts);
    const full = monotonePath(pts);
    expect(head + tail.replace(/^M[^C]+/, "")).toBe(full);
    expect(tail.startsWith("M20,25C")).toBe(true);
  });
  it("has no tail below two points", () => {
    expect(monotonePathSplit([{ x: 1, y: 1 }])).toEqual({ head: "M1,1", tail: "" });
  });
  it("is a single segment for two points", () => {
    const { head, tail } = monotonePathSplit(pts.slice(0, 2));
    expect(head).toBe("M0,10");
    expect(tail).toBe(monotonePath(pts.slice(0, 2)));
  });
});

describe("labelGutter", () => {
  it("fits the longest label", () => {
    expect(labelGutter(["8"])).toBe(17);
    expect(labelGutter(["1,500", "1,000"])).toBe(41);
    expect(labelGutter([])).toBe(16);
  });
});

describe("niceTicks fallback", () => {
  it("never leaves a single gridline when a finer step fits", () => {
    expect(niceTicks(165, 176, 3).length).toBeGreaterThanOrEqual(2);
  });
});
