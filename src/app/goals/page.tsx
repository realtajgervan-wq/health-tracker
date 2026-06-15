"use client";

// Phase 4 — goals & profile settings (SPEC.md §5/§6/§7): profile, editable
// macro targets with a suggest-from-profile helper, looksmaxx presets, and
// per-nutrient micro overrides. Every save invalidates ["goal"], so the
// dashboard reflects changes live.

import { emphasizedKeys } from "@/lib/goals/presets";
import { useGoal } from "@/components/dashboard/hooks";
import { useProfile } from "@/components/goals/hooks";
import { PageHeader, DashboardLink } from "@/components/ui/PageHeader";
import { ProfileCard } from "@/components/goals/ProfileCard";
import { MacroCard } from "@/components/goals/MacroCard";
import { GoalModeCard } from "@/components/goals/GoalModeCard";
import { PresetCards } from "@/components/goals/PresetCards";
import { MicroTargetList } from "@/components/goals/MicroTargetList";

export default function GoalsPage() {
  const goal = useGoal();
  const profile = useProfile();

  return (
    <main className="mx-auto w-full max-w-md flex-1 px-4 pb-16">
      <PageHeader label="Goals" right={<DashboardLink />} />

      {goal.isError || profile.isError ? (
        <p className="mt-8 text-center text-sm text-alert">
          Couldn&apos;t load your goals. Check the connection and try again.
        </p>
      ) : !goal.data || !profile.data ? (
        <p className="mt-8 text-center text-sm text-text-faint">Loading…</p>
      ) : (
        <div className="mt-4 space-y-4">
          <ProfileCard initial={profile.data.profile} />
          <MacroCard
            // remount when saved targets change elsewhere (e.g. suggestion saved)
            key={JSON.stringify(goal.data.macroTargets)}
            targets={goal.data.macroTargets}
            profile={profile.data.profile}
            latestWeightKg={profile.data.latestWeightKg}
          />
          <GoalModeCard
            key={`${goal.data.mode}:${goal.data.targetRate}`}
            mode={goal.data.mode}
            targetRate={goal.data.targetRate}
          />
          <PresetCards active={goal.data.activePresets} />
          <MicroTargetList
            defaults={goal.data.microDefaults}
            overrides={goal.data.microOverrides}
            emphasized={emphasizedKeys(goal.data.activePresets)}
          />
        </div>
      )}
    </main>
  );
}
