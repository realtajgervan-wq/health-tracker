"use client";

// Loads what the planner prefills from (profile, latest weight, goal), then
// mounts it once. New accounts simply get empty answers.

import { useGoal } from "@/components/dashboard/hooks";
import { useProfile } from "@/components/goals/hooks";
import a from "@/components/ui/flow.module.css";
import { GoalPlanner, type PlannerVariant } from "./GoalPlanner";

export function PlannerPage({ variant }: { variant: PlannerVariant }) {
  const profile = useProfile();
  const goal = useGoal();

  if (profile.isError || goal.isError) {
    return (
      <main className={a.screen}>
        <p className={a.error}>Couldn&apos;t load your details. Check the connection and try again.</p>
      </main>
    );
  }
  if (!profile.data || !goal.data) {
    return (
      <main className={a.screen}>
        <p className="mb-24 text-center text-[15px] text-white/40" aria-live="polite">
          Loading…
        </p>
      </main>
    );
  }
  return (
    <GoalPlanner
      variant={variant}
      initial={{ profile: profile.data.profile, latestWeightKg: profile.data.latestWeightKg, goal: goal.data }}
    />
  );
}
