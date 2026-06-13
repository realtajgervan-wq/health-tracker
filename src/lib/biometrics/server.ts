// Minimal biometrics support for Phase 4: the macro-suggestion helper logs
// the weight it was given as a BiometricEntry (weight lives in biometrics,
// not UserProfile — SPEC.md §4) and reads the latest one back as the form
// default. Phase 5 builds the full biometrics feature on the same table.

import { DAY_RE } from "@/lib/date";
import { prisma } from "@/lib/db";
import { dayToDbDate, rowDay } from "@/lib/log/server";

/** Value-typed biometrics; photos are Phase 5. */
const VALUE_TYPES = ["weight", "sleep_h", "water_ml", "waist_cm"] as const;
export type BiometricValueType = (typeof VALUE_TYPES)[number];

export interface BiometricInput {
  date: string;
  type: BiometricValueType;
  value: number;
}

export interface BiometricDTO extends BiometricInput {
  id: string;
}

export function parseBiometricInput(
  body: unknown,
): { input: BiometricInput } | { error: string } {
  const raw = (body ?? {}) as Record<string, unknown>;

  if (typeof raw.date !== "string" || !DAY_RE.test(raw.date)) {
    return { error: "date must be YYYY-MM-DD" };
  }
  if (!VALUE_TYPES.includes(raw.type as BiometricValueType)) {
    return { error: `type must be one of: ${VALUE_TYPES.join(", ")}` };
  }
  if (
    typeof raw.value !== "number" ||
    !Number.isFinite(raw.value) ||
    raw.value <= 0
  ) {
    return { error: "value must be a positive number" };
  }

  return {
    input: {
      date: raw.date,
      type: raw.type as BiometricValueType,
      value: raw.value,
    },
  };
}

export async function createBiometricEntry(
  input: BiometricInput,
): Promise<BiometricDTO> {
  const row = await prisma.biometricEntry.create({
    data: {
      date: dayToDbDate(input.date),
      type: input.type,
      value: input.value,
    },
  });
  return { id: row.id, date: rowDay(row.date), type: input.type, value: input.value };
}

/** Most recently dated weight entry, in kg. */
export async function latestWeightKg(): Promise<number | null> {
  const row = await prisma.biometricEntry.findFirst({
    where: { type: "weight" },
    orderBy: [{ date: "desc" }, { createdAt: "desc" }],
  });
  return row?.value ?? null;
}
