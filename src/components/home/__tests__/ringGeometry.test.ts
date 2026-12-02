import { describe, expect, it } from "vitest";
import {
  END,
  START,
  SWEEP,
  angleFor,
  arcPath,
  dash,
  mixHex,
  overshootFraction,
  polar,
  segments,
  tick,
} from "../ringGeometry";

const close = (a: number, b: number) => expect(a).toBeCloseTo(b, 2);

describe("polar", () => {
  it("puts 0° at 12 o'clock and runs clockwise", () => {
    const top = polar(100, 100, 50, 0);
    close(top.x, 100);
    close(top.y, 50);
    const right = polar(100, 100, 50, 90);
    close(right.x, 150);
    close(right.y, 100);
    const left = polar(100, 100, 50, -90);
    close(left.x, 50);
    close(left.y, 100);
  });
});

describe("the 270° sweep", () => {
  it("opens at the bottom: start bottom-left, end bottom-right", () => {
    expect(SWEEP).toBe(270);
    expect(START).toBe(-135);
    expect(END).toBe(135);
    const s = polar(0, 0, 10, START);
    const e = polar(0, 0, 10, END);
    expect(s.x).toBeLessThan(0);
    expect(s.y).toBeGreaterThan(0); // SVG y grows downward
    expect(e.x).toBeGreaterThan(0);
    close(s.y, e.y);
  });
});

describe("angleFor", () => {
  it("maps fractions of the sweep and clamps", () => {
    expect(angleFor(0)).toBe(-135);
    expect(angleFor(0.5)).toBe(0);
    expect(angleFor(1)).toBe(135);
    expect(angleFor(1.7)).toBe(135);
    expect(angleFor(-1)).toBe(-135);
    expect(angleFor(Number.NaN)).toBe(-135);
  });

  it("puts the 90% tick at 108°", () => {
    close(angleFor(0.9), 108);
  });
});

describe("arcPath", () => {
  it("uses the large-arc flag only past 180°", () => {
    expect(arcPath(0, 0, 10, -135, 135)).toContain(" 0 1 1 ");
    expect(arcPath(0, 0, 10, -45, 45)).toContain(" 0 0 1 ");
  });

  it("starts and ends at the polar points", () => {
    const d = arcPath(50, 50, 40, -90, 0);
    expect(d.startsWith("M 10 50 A 40 40")).toBe(true);
    expect(d.endsWith("50 10")).toBe(true);
  });
});

describe("segments", () => {
  const segs = segments(140, 140, 120, 3, { overlap: 0.5, capOverhang: 10 });

  it("splits the sweep into three 90° spans with continuous color stops", () => {
    expect(segs).toHaveLength(3);
    expect(segs.map((s) => [s.t0, s.t1])).toEqual([
      [0, 1 / 3],
      [1 / 3, 2 / 3],
      [2 / 3, 1],
    ]);
    // Each gradient ends exactly where the next one starts.
    for (let i = 0; i < segs.length - 1; i++) {
      expect(segs[i].to).toEqual(segs[i + 1].from);
      expect(segs[i].t1).toBe(segs[i + 1].t0);
    }
  });

  it("anchors gradient vectors on the nominal span", () => {
    expect(segs[0].from).toEqual(polar(140, 140, 120, START));
    expect(segs[2].to).toEqual(polar(140, 140, 120, END));
  });

  it("overlaps inner joins and overhangs the outer caps", () => {
    expect(segs[0].a0).toBe(START - 10);
    expect(segs[0].a1).toBe(-45 + 0.5);
    expect(segs[1].a0).toBe(-45 - 0.5);
    expect(segs[2].a1).toBe(END + 10);
  });
});

describe("mixHex", () => {
  it("blends endpoints and midpoints", () => {
    expect(mixHex("#000000", "#ffffff", 0)).toBe("#000000");
    expect(mixHex("#000000", "#ffffff", 1)).toBe("#ffffff");
    expect(mixHex("#000000", "#ffffff", 0.5)).toBe("#808080");
    expect(mixHex("#0e8c86", "#5ffbf1", 2)).toBe("#5ffbf1");
  });
});

describe("tick", () => {
  it("is radial at the given fraction", () => {
    const t = tick(100, 100, 0.5, 60, 70); // 0.5 of the sweep = 12 o'clock
    close(t.x1, 100);
    close(t.y1, 40);
    close(t.x2, 100);
    close(t.y2, 30);
  });
});

describe("dash", () => {
  it("expresses progress on a pathLength=100 stroke", () => {
    expect(dash(0)).toBe("0 100");
    expect(dash(0.4567)).toBe("45.67 100");
    expect(dash(3)).toBe("100 100");
  });
});

describe("overshootFraction", () => {
  it("is the share above target, clamped to one lap", () => {
    expect(overshootFraction(0.8)).toBe(0);
    expect(overshootFraction(1)).toBe(0);
    close(overshootFraction(1.2), 0.2);
    expect(overshootFraction(2.5)).toBe(1);
  });
});
