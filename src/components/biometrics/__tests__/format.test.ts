import { describe, expect, it } from "vitest";
import { changeLine, daysBetween, signed } from "../format";

describe("signed", () => {
  it("uses a true minus sign and an explicit plus", () => {
    expect(signed(-1.84, 1)).toBe("−1.8");
    expect(signed(0.42, 1)).toBe("+0.4");
  });
  it("reads a change that rounds away as 0", () => {
    expect(signed(-0.04, 1)).toBe("0");
  });
});

describe("daysBetween", () => {
  it("counts whole days across a DST boundary", () => {
    expect(daysBetween("2026-03-01", "2026-03-31")).toBe(30);
  });
});

describe("changeLine", () => {
  const pts = (a: number, b: number) => [
    { date: "2026-11-01", value: a },
    { date: "2026-12-01", value: b },
  ];
  it("phrases weight change as a plain signed number over the span", () => {
    expect(changeLine(pts(180, 178.2), "lb", 1)).toBe("−1.8 lb over 30 days");
    expect(changeLine(pts(178.2, 180), "lb", 1)).toBe("+1.8 lb over 30 days");
  });
  it("says no change rather than +0", () => {
    expect(changeLine(pts(180, 180.01), "lb", 1)).toBe("No change over 30 days");
  });
  it("needs two points on different days", () => {
    expect(changeLine([{ date: "2026-12-01", value: 1 }], "lb", 1)).toBeNull();
    expect(
      changeLine(
        [
          { date: "2026-12-01", value: 1 },
          { date: "2026-12-01", value: 2 },
        ],
        "lb",
        1,
      ),
    ).toBeNull();
  });
});
