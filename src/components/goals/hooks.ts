"use client";

// TanStack Query hooks for the goals/settings screen. Every mutation that
// changes targets invalidates ["goal"] — the dashboard reads that query with
// staleTime: Infinity and relies on invalidation to update live (the contract
// documented in dashboard/hooks.ts). Profile changes also invalidate ["goal"]
// because RDA defaults derive from age/sex.

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/fetch-json";
import type { GoalPatch } from "@/lib/goals/parse";
import type { GoalDTO, ProfileDTO } from "@/lib/goals/types";

export interface ProfileResponse {
  profile: ProfileDTO | null;
  latestWeightKg: number | null;
  /** The signed-in account's email (Settings → Account). */
  email: string | null;
}

export function useProfile() {
  return useQuery({
    queryKey: ["profile"],
    queryFn: () => api<ProfileResponse>("/api/profile"),
  });
}

export function useSaveProfile() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (profile: ProfileDTO) =>
      api<{ profile: ProfileDTO }>("/api/profile", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(profile),
      }).then((r) => r.profile),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["profile"] });
      qc.invalidateQueries({ queryKey: ["goal"] }); // RDA defaults follow age/sex
    },
  });
}

export function useUpdateGoal() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (patch: GoalPatch) =>
      api<{ goal: GoalDTO }>("/api/goals", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(patch),
      }).then((r) => r.goal),
    onSuccess: (goal) => {
      qc.setQueryData(["goal"], goal); // PUT returns the resolved goal
      qc.invalidateQueries({ queryKey: ["goal"] });
    },
  });
}

/** Persist a weight measurement as today's biometric entry (SPEC §4: weight
 *  lives in biometrics, not the profile). */
export function useLogWeight() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ date, weightKg }: { date: string; weightKg: number }) =>
      api("/api/biometrics", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ date, type: "weight", value: weightKg }),
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["profile"] }),
  });
}
