// Pure biometrics types + write logic — no prisma import, so the per-day
// aggregation rules unit-test without a database (mirrors lib/goals/parse.ts).
// Phase 5: weight, sleep, water, and body measurements. Photos are a later
// slice; `photo` is intentionally absent from VALUE_TYPES.

import { DAY_RE } from "@/lib/date";

/** Value-typed biometrics (everything except photos). */
export const VALUE_TYPES = [
  "weight",
  "sleep_h",
  "water_ml",
  "waist_cm",
  "chest_cm",
  "hips_cm",
  "thigh_cm",
  "arm_cm",
  "neck_cm",
] as const;

export type BiometricValueType = (typeof VALUE_TYPES)[number];

export function isValueType(value: unknown): value is BiometricValueType {
  return VALUE_TYPES.includes(value as BiometricValueType);
}

/**
 * How a write combines with any existing same-day value:
 * - `set` overwrites — the right model for weight, sleep, measurements, where
 *   the day has one true reading.
 * - `add` accumulates — water is logged in sips/glasses through the day, so a
 *   +250 then +250 must total 500 while storage stays one row per day.
 */
export type WriteOp = "set" | "add";

/** Per-metric display + input metadata, consumed by the UI. */
export interface MetricMeta {
  label: string;
  unit: string;
  /** Decimals for display + the rounding applied on the way into storage. */
  decimals: number;
  /** `add` is the default write op (water); everything else is `set`. */
  cumulative?: boolean;
  /** Quick-add increments (water). */
  increments?: number[];
  measurement?: boolean;
}

export const METRICS: Record<BiometricValueType, MetricMeta> = {
  weight: { label: "Weight", unit: "kg", decimals: 1 },
  sleep_h: { label: "Sleep", unit: "h", decimals: 1 },
  water_ml: {
    label: "Water",
    unit: "ml",
    decimals: 0,
    cumulative: true,
    increments: [250, 500],
  },
  waist_cm: { label: "Waist", unit: "cm", decimals: 1, measurement: true },
  chest_cm: { label: "Chest", unit: "cm", decimals: 1, measurement: true },
  hips_cm: { label: "Hips", unit: "cm", decimals: 1, measurement: true },
  thigh_cm: { label: "Thigh", unit: "cm", decimals: 1, measurement: true },
  arm_cm: { label: "Arm", unit: "cm", decimals: 1, measurement: true },
  neck_cm: { label: "Neck", unit: "cm", decimals: 1, measurement: true },
};

/** Default write op for a metric — water accumulates, the rest overwrite. */
export function defaultOp(type: BiometricValueType): WriteOp {
  return METRICS[type].cumulative ? "add" : "set";
}

export interface BiometricInput {
  date: string;
  type: BiometricValueType;
  value: number;
  op: WriteOp;
}

export interface BiometricDTO {
  id: string;
  date: string;
  type: BiometricValueType;
  value: number;
}

/**
 * The value to store for a (date, type) given any existing same-day value.
 * `set` replaces; `add` accumulates onto the prior total (null → start fresh).
 * This is the keystone of correct water math, so it's tested in isolation.
 */
export function resolveWriteValue(
  existing: number | null,
  input: number,
  op: WriteOp,
): number {
  if (op === "add") return (existing ?? 0) + input;
  return input;
}

export function parseBiometricInput(
  body: unknown,
): { input: BiometricInput } | { error: string } {
  const raw = (body ?? {}) as Record<string, unknown>;

  if (typeof raw.date !== "string" || !DAY_RE.test(raw.date)) {
    return { error: "date must be YYYY-MM-DD" };
  }
  if (!isValueType(raw.type)) {
    return { error: `type must be one of: ${VALUE_TYPES.join(", ")}` };
  }
  if (
    typeof raw.value !== "number" ||
    !Number.isFinite(raw.value) ||
    raw.value <= 0
  ) {
    return { error: "value must be a positive number" };
  }
  if (raw.op !== undefined && raw.op !== "set" && raw.op !== "add") {
    return { error: "op must be 'set' or 'add'" };
  }

  return {
    input: {
      date: raw.date,
      type: raw.type,
      value: raw.value,
      op: (raw.op as WriteOp | undefined) ?? defaultOp(raw.type),
    },
  };
}
