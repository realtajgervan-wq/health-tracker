"use client";

import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/fetch-json";
import type { GoalDTO } from "@/lib/goals/types";

export function useGoal() {
  return useQuery({
    queryKey: ["goal"],
    queryFn: async () => (await api<{ goal: GoalDTO }>("/api/goals")).goal,
    // Goals change only through the /goals editor, whose mutations invalidate
    // (or directly set) ["goal"] — otherwise static for the session.
    staleTime: Infinity,
  });
}
