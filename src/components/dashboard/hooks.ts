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
    // Goals change only through the /goals editor, whose mutations invalidate
    // (or directly set) ["goal"] — otherwise static for the session.
    staleTime: Infinity,
  });
}
