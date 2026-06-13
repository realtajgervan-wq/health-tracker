import { describe, expect, it } from "vitest";
import {
  defaultOp,
  parseBiometricInput,
  resolveWriteValue,
} from "../types";

describe("resolveWriteValue", () => {
  it("overwrites for the `set` op (weight / sleep / measurements)", () => {
    expect(resolveWriteValue(null, 80.2, "set")).toBe(80.2);
    expect(resolveWriteValue(80.2, 79.8, "set")).toBe(79.8); // re-weigh-in replaces
  });

  it("accumulates two same-day water logs into their sum", () => {
    // One row per day, but water is cumulative: +250 then +250 must total 500.
    let stored: number | null = null;
    stored = resolveWriteValue(stored, 250, "add");
    expect(stored).toBe(250);
    stored = resolveWriteValue(stored, 250, "add");
    expect(stored).toBe(500);
  });

  it("starts a fresh total when the day has no prior water", () => {
    expect(resolveWriteValue(null, 250, "add")).toBe(250);
  });
});

describe("defaultOp", () => {
  it("defaults water to add and everything else to set", () => {
    expect(defaultOp("water_ml")).toBe("add");
    expect(defaultOp("weight")).toBe("set");
    expect(defaultOp("waist_cm")).toBe("set");
  });
});

describe("parseBiometricInput", () => {
  it("fills the default op from the type when op is omitted", () => {
    expect(parseBiometricInput({ date: "2026-06-13", type: "water_ml", value: 250 })).toEqual({
      input: { date: "2026-06-13", type: "water_ml", value: 250, op: "add" },
    });
    expect(parseBiometricInput({ date: "2026-06-13", type: "weight", value: 80 })).toEqual({
      input: { date: "2026-06-13", type: "weight", value: 80, op: "set" },
    });
  });

  it("honors an explicit op", () => {
    const parsed = parseBiometricInput({
      date: "2026-06-13",
      type: "water_ml",
      value: 250,
      op: "set",
    });
    expect(parsed).toEqual({
      input: { date: "2026-06-13", type: "water_ml", value: 250, op: "set" },
    });
  });

  it("accepts the new measurement types", () => {
    const parsed = parseBiometricInput({ date: "2026-06-13", type: "neck_cm", value: 38 });
    expect(parsed).toHaveProperty("input");
  });

  it("rejects bad date, type, value, and op", () => {
    expect(parseBiometricInput({ date: "13-06-2026", type: "weight", value: 80 })).toHaveProperty("error");
    expect(parseBiometricInput({ date: "2026-06-13", type: "photo", value: 1 })).toHaveProperty("error");
    expect(parseBiometricInput({ date: "2026-06-13", type: "weight", value: 0 })).toHaveProperty("error");
    expect(parseBiometricInput({ date: "2026-06-13", type: "weight", value: -5 })).toHaveProperty("error");
    expect(parseBiometricInput({ date: "2026-06-13", type: "weight", value: 80, op: "nope" })).toHaveProperty("error");
  });
});
