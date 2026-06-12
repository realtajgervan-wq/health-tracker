"use client";

import { useQuery } from "@tanstack/react-query";
import type { GoalDTO } from "@/lib/goals/types";

export function useGoal() {
  return useQuery({
    queryKey: ["goal"],
    queryFn: async () => {
      const res = await fetch("/api/goals");
      if (!res.ok) throw new Error(`Request failed (${res.status})`);
      const body = (await res.json()) as { goal: GoalDTO };
      return body.goal;
    },
    // Goals only change through Phase 4's editor; until then they're static
    // per session. Phase 4 mutations must invalidate ["goal"].
    staleTime: Infinity,
  });
}
