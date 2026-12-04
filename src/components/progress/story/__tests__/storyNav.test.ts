import { describe, expect, it } from "vitest";
import { resolveGesture, step, SWIPE_PX } from "../storyNav";

const W = 390;

describe("resolveGesture", () => {
  it("treats a stationary press as a tap: left third back, rest forward", () => {
    expect(resolveGesture({ dx: 0, dy: 0, x: 40, width: W })).toBe("prev");
    expect(resolveGesture({ dx: 2, dy: -3, x: 129, width: W })).toBe("prev");
    expect(resolveGesture({ dx: 0, dy: 0, x: 131, width: W })).toBe("next");
    expect(resolveGesture({ dx: 0, dy: 0, x: 380, width: W })).toBe("next");
  });

  it("swipes at the 40px threshold", () => {
    expect(resolveGesture({ dx: -SWIPE_PX, dy: 4, x: 100, width: W })).toBe("next");
    expect(resolveGesture({ dx: SWIPE_PX, dy: 4, x: 300, width: W })).toBe("prev");
    expect(resolveGesture({ dx: -(SWIPE_PX - 1), dy: 0, x: 300, width: W })).toBeNull();
  });

  it("ignores vertical scrolls and diagonal wobbles", () => {
    expect(resolveGesture({ dx: -45, dy: 80, x: 200, width: W })).toBeNull();
    expect(resolveGesture({ dx: 4, dy: 30, x: 300, width: W })).toBeNull();
  });
});

describe("step", () => {
  it("clamps at both ends", () => {
    expect(step(0, "prev", 5)).toBe(0);
    expect(step(4, "next", 5)).toBe(4);
    expect(step(2, "next", 5)).toBe(3);
    expect(step(2, null, 5)).toBe(2);
    expect(step(3, "next", 0)).toBe(0);
  });
});
