"use client";

// Data assembly for the Progress area + Weekly Wrapped (SPEC §13 Part A). Both
// surfaces feed off ONE aggregate: this hook fetches the range's nutrition
// (read-only /api/progress), weight/sleep/water series, and the goal, then runs
// the pure `aggregateWeek`. The biometric query keys match the biometrics page
// so the two share cache when their windows line up.

import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/fetch-json";
import type { BiometricDTO } from "@/lib/biometrics/types";
import { useGoal } from "@/components/dashboard/hooks";
import { aggregateWeek } from "@/lib/progress/aggregate";
import type { DayNutrition, SeriesPoint, WeekAggregate } from "@/lib/progress/types";

function seriesQuery(type: string, from: string, to: string) {
  return {
    queryKey: ["biometrics", type, from, to],
    queryFn: () =>
      api<{ entries: BiometricDTO[] }>(
        `/api/biometrics?type=${type}&from=${from}&to=${to}`,
      ).then((r) => r.entries.map((e): SeriesPoint => ({ date: e.date, value: e.value }))),
  };
}

export interface ProgressData {
  agg: WeekAggregate | null;
  isLoading: boolean;
  isError: boolean;
}

/** Aggregate for an explicit inclusive [from, to] window. */
export function useProgress(from: string, to: string): ProgressData {
  const nutrition = useQuery({
    queryKey: ["progress", from, to],
    queryFn: () =>
      api<{ days: DayNutrition[] }>(`/api/progress?from=${from}&to=${to}`).then(
        (r) => r.days,
      ),
  });
  const weight = useQuery(seriesQuery("weight", from, to));
  const sleep = useQuery(seriesQuery("sleep_h", from, to));
  const water = useQuery(seriesQuery("water_ml", from, to));
  const goal = useGoal();

  const queries = [nutrition, weight, sleep, water, goal];

  const agg = useMemo<WeekAggregate | null>(() => {
    if (!nutrition.data || !weight.data || !sleep.data || !water.data || !goal.data) {
      return null;
    }
    return aggregateWeek({
      from,
      to,
      nutrition: nutrition.data,
      weight: weight.data,
      sleep: sleep.data,
      water: water.data,
      goal: goal.data,
    });
  }, [from, to, nutrition.data, weight.data, sleep.data, water.data, goal.data]);

  return {
    agg,
    isLoading: queries.some((q) => q.isLoading),
    isError: queries.some((q) => q.isError),
  };
}
