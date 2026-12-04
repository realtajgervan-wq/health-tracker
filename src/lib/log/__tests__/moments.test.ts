import { describe, expect, it } from "vitest";
import { groupMoments, partOfDay } from "../moments";

const e = (id: string, clock: string) => ({ id, loggedAt: `2026-12-04T${clock}` });

describe("groupMoments", () => {
  it("orders by time, not by insertion", () => {
    const m = groupMoments([e("late", "19:00"), e("early", "07:30")]);
    expect(m.map((x) => x.entries.map((y) => y.id))).toEqual([["early"], ["late"]]);
  });

  it("groups entries within about 45 minutes into one moment", () => {
    const m = groupMoments([e("a", "12:30"), e("b", "12:35"), e("c", "13:10"), e("d", "16:00")]);
    expect(m.map((x) => x.entries.map((y) => y.id))).toEqual([["a", "b", "c"], ["d"]]);
    expect(m[0].start).toBe("2026-12-04T12:30");
    expect(m[0].end).toBe("2026-12-04T13:10");
  });

  it("splits at a gap just over 45 minutes", () => {
    const m = groupMoments([e("a", "12:00"), e("b", "12:46")]);
    expect(m).toHaveLength(2);
    expect(groupMoments([e("a", "12:00"), e("b", "12:45")])).toHaveLength(1);
  });

  it("doesn't let grazing chain into one endless moment", () => {
    // Each step is 40 min, but a moment stops growing 90 min after it starts.
    const m = groupMoments([e("a", "13:00"), e("b", "13:40"), e("c", "14:20"), e("d", "15:00"), e("f", "15:40")]);
    expect(m.map((x) => x.entries.map((y) => y.id))).toEqual([["a", "b", "c"], ["d", "f"]]);
  });

  it("names moments by time of day; a skipped breakfast has no morning", () => {
    const m = groupMoments([e("lunch", "12:10"), e("snack", "15:45"), e("dinner", "19:20")]);
    expect(m.map((x) => x.part)).toEqual(["midday", "afternoon", "evening"]);
  });

  it("keeps insertion order for identical times", () => {
    const m = groupMoments([e("x", "08:00"), e("y", "08:00"), e("z", "08:00")]);
    expect(m[0].entries.map((y) => y.id)).toEqual(["x", "y", "z"]);
  });

  it("returns nothing for an empty day", () => {
    expect(groupMoments([])).toEqual([]);
  });
});

describe("partOfDay", () => {
  it.each([
    [2 * 60, "night"],
    [5 * 60, "morning"],
    [10 * 60 + 59, "morning"],
    [11 * 60, "midday"],
    [14 * 60 + 30, "afternoon"],
    [17 * 60, "evening"],
    [21 * 60 + 30, "late"],
  ] as const)("%i → %s", (min, part) => {
    expect(partOfDay(min)).toBe(part);
  });
});
