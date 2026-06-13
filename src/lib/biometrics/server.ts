// Prisma-backed biometrics helpers (Phase 5). Pure parsing/aggregation lives in
// ./types so it tests without a DB; this file is the database edge.
//
// Storage rule: ONE row per (user, date, value-type). A write upserts that row,
// combining with any existing same-day value per its WriteOp (set | add). Weight,
// sleep and measurements overwrite; water accumulates (resolveWriteValue). Photos
// (a later slice) are exempt from this rule and never flow through here.

import { prisma } from "@/lib/db";
import { dayToDbDate, rowDay } from "@/lib/log/server";
import {
  resolveWriteValue,
  type BiometricDTO,
  type BiometricInput,
  type BiometricValueType,
} from "./types";

const USER_ID = "local";

/**
 * Upsert today's row for (type, date), combining with any existing value by op.
 * No DB unique constraint backs this (photos may repeat per day), so we read the
 * existing value-row then update or create — fine for the single-user app.
 */
export async function upsertBiometricEntry(
  input: BiometricInput,
): Promise<BiometricDTO> {
  const date = dayToDbDate(input.date);
  const existing = await prisma.biometricEntry.findFirst({
    where: { userId: USER_ID, date, type: input.type },
    orderBy: { createdAt: "asc" },
  });

  const value = resolveWriteValue(existing?.value ?? null, input.value, input.op);

  const row = existing
    ? await prisma.biometricEntry.update({
        where: { id: existing.id },
        data: { value },
      })
    : await prisma.biometricEntry.create({
        data: { userId: USER_ID, date, type: input.type, value },
      });

  return { id: row.id, date: rowDay(row.date), type: input.type, value };
}

/** Value entries for a type within [from, to] (inclusive), oldest first. */
export async function listBiometrics(params: {
  type: BiometricValueType;
  from: string;
  to: string;
}): Promise<BiometricDTO[]> {
  const rows = await prisma.biometricEntry.findMany({
    where: {
      userId: USER_ID,
      type: params.type,
      date: { gte: dayToDbDate(params.from), lte: dayToDbDate(params.to) },
      value: { not: null },
    },
    orderBy: { date: "asc" },
  });

  return rows.map((row) => ({
    id: row.id,
    date: rowDay(row.date),
    type: params.type,
    value: row.value as number,
  }));
}

/** Most recently dated weight entry, in kg. */
export async function latestWeightKg(): Promise<number | null> {
  const row = await prisma.biometricEntry.findFirst({
    where: { userId: USER_ID, type: "weight" },
    orderBy: [{ date: "desc" }, { createdAt: "desc" }],
  });
  return row?.value ?? null;
}
