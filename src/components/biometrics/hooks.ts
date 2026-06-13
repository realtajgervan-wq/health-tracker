"use client";

// TanStack Query hooks for biometrics (Phase 5). A series query
// ["biometrics", type, from, to] backs each trend chart; logging invalidates
// ["biometrics", type] (all ranges) plus ["profile"] (latest weight feeds the
// goals MacroCard). The weight goal line lives on the Goal row, so the target
// editor reuses the goals PUT via useUpdateGoal.

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/fetch-json";
import type { BiometricDTO, BiometricValueType, WriteOp } from "@/lib/biometrics/types";
import { rangeWindow, type RangeId } from "./ranges";

export function useBiometricSeries(type: BiometricValueType, range: RangeId) {
  const { from, to } = rangeWindow(range);
  return useQuery({
    queryKey: ["biometrics", type, from, to],
    queryFn: () =>
      api<{ entries: BiometricDTO[] }>(
        `/api/biometrics?type=${type}&from=${from}&to=${to}`,
      ).then((r) => r.entries),
  });
}

/** Today's stored value for a metric, or null — drives the dashboard weigh-in
 *  prompt and the water card's running total. */
export function useTodayValue(type: BiometricValueType, date: string) {
  return useQuery({
    queryKey: ["biometrics", type, date, date],
    queryFn: () =>
      api<{ entries: BiometricDTO[] }>(
        `/api/biometrics?type=${type}&from=${date}&to=${date}`,
      ).then((r) => r.entries[0]?.value ?? null),
  });
}

export interface LogBiometricInput {
  date: string;
  type: BiometricValueType;
  value: number;
  /** Omit to use the metric's default (water → add, everything else → set). */
  op?: WriteOp;
}

export function useLogBiometric() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: LogBiometricInput) =>
      api<{ entry: BiometricDTO }>("/api/biometrics", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(input),
      }).then((r) => r.entry),
    onSuccess: (_entry, input) => {
      qc.invalidateQueries({ queryKey: ["biometrics", input.type] });
      if (input.type === "weight") {
        qc.invalidateQueries({ queryKey: ["profile"] }); // latest weight
      }
    },
  });
}
