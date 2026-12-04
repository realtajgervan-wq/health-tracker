"use client";

// Settings (opened from the profile button at the top right of every tab).
// Everything the old Goals tab used to hold, as quiet sections on the scenery
// photo of the tab it was opened from: you (profile), your goal (coaching
// mode, rate, target weight), daily targets (macros), focus (presets),
// micronutrient targets (collapsed) and sound. Every save invalidates
// ["goal"], so Today, Body and Goals update live.

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { emphasizedKeys } from "@/lib/goals/presets";
import { kgToLb } from "@/lib/weight";
import { useGoal } from "@/components/dashboard/hooks";
import { useProfile } from "@/components/goals/hooks";
import { ProfileCard } from "@/components/goals/ProfileCard";
import { MacroCard } from "@/components/goals/MacroCard";
import { GoalModeCard } from "@/components/goals/GoalModeCard";
import { PresetCards } from "@/components/goals/PresetCards";
import { MicroTargetList } from "@/components/goals/MicroTargetList";
import { SoundCard } from "@/components/goals/SoundCard";
import { AccountSection } from "@/components/settings/AccountSection";
import { TargetWeightEditor } from "@/components/goals/TargetWeightEditor";
import { ErrorNote, ICON_STROKE } from "@/components/goals/form";
import s from "@/components/ui/screen.module.css";
import m from "./settings.module.css";

export default function SettingsPage() {
  const router = useRouter();
  const goal = useGoal();
  const profile = useProfile();
  const [microOpen, setMicroOpen] = useState(false);

  // Back to wherever Settings was opened from; straight to Today on a cold open.
  function back() {
    if (window.history.length > 1) router.back();
    else router.push("/");
  }

  return (
    <main className="mx-auto w-full max-w-md flex-1 px-5 pb-10">
      <header className="relative flex items-center justify-center pt-[calc(env(safe-area-inset-top)+8px)]">
        <button
          type="button"
          onClick={back}
          aria-label="Back"
          className={`${s.press} absolute bottom-0 left-0 -ml-2.5 grid h-11 w-11 place-items-center rounded-full text-white/70 hover:text-white active:bg-white/[0.06]`}
        >
          <ChevronLeft aria-hidden size={22} strokeWidth={ICON_STROKE} />
        </button>
        <h1 className="flex min-h-11 items-center text-[17px] font-medium tracking-[-0.01em] text-white">
          Settings
        </h1>
      </header>

      {goal.isError || profile.isError ? (
        <ErrorNote className="mt-16 justify-center">
          Couldn&apos;t load your settings. Check the connection and try again.
        </ErrorNote>
      ) : !goal.data || !profile.data ? (
        <p className="mt-16 text-center text-[15px] text-white/40" aria-live="polite">
          Loading…
        </p>
      ) : (
        <div className={`${m.stack} mt-8`}>
          <div className={s.flat}>
            <ProfileCard initial={profile.data.profile} />
          </div>

          <div className={s.flat}>
            <GoalModeCard
              key={`${goal.data.mode}:${goal.data.targetRate}`}
              mode={goal.data.mode}
              targetRate={goal.data.targetRate}
            />
            <div className="mt-3">
              <TargetWeightEditor
                targetLb={goal.data.weightTargetKg != null ? kgToLb(goal.data.weightTargetKg) : null}
              />
            </div>
          </div>

          <div className={s.flat}>
            <MacroCard
              // remount when saved targets change elsewhere (e.g. suggestion saved)
              key={JSON.stringify(goal.data.macroTargets)}
              targets={goal.data.macroTargets}
              profile={profile.data.profile}
              latestWeightKg={profile.data.latestWeightKg}
            />
          </div>

          <div className={s.flat}>
            <PresetCards active={goal.data.activePresets} />
          </div>

          <div>
            <button
              type="button"
              onClick={() => setMicroOpen((o) => !o)}
              aria-expanded={microOpen}
              aria-controls="micro-targets"
              className={`${s.press} ${s.row} -mx-2 flex min-h-12 w-[calc(100%+1rem)] items-center justify-between gap-3 px-2 text-left`}
            >
              <span>
                <span className={`${s.sectionTitle} block`}>Micronutrient targets</span>
                <span className={`${s.sectionMeta} mt-0.5 block`}>
                  Per-nutrient overrides. Most people never need these.
                </span>
              </span>
              <ChevronRight
                aria-hidden
                size={18}
                strokeWidth={ICON_STROKE}
                className={`${s.chevron} shrink-0 text-white/50`}
                data-open={microOpen}
              />
            </button>
            <div id="micro-targets" className={s.reveal} data-open={microOpen} inert={!microOpen}>
              <div className={`${s.flat} pt-4`}>
                <MicroTargetList
                  defaults={goal.data.microDefaults}
                  overrides={goal.data.microOverrides}
                  emphasized={emphasizedKeys(goal.data.activePresets)}
                />
              </div>
            </div>
          </div>

          <div className={s.flat}>
            <SoundCard />
          </div>

          <AccountSection email={profile.data.email} />
        </div>
      )}
    </main>
  );
}
