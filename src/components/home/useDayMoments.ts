"use client";

import { useEffect, useEffectEvent, useRef } from "react";
import type { MacroTargets } from "@/lib/goals/types";
import type { Macro, MacroTotals } from "@/lib/rewards/criteria";
import type { CelebrationType } from "@/lib/rewards/ledger";
import { dueMoments, momentDuration, momentMessage } from "@/lib/rewards/moments";
import {
  useActiveCelebration,
  useRewards,
  type ActiveCelebration,
} from "@/components/motion/RewardProvider";
import { isSoundOn, playChime } from "@/components/motion/sound";

// Fires Today's reward moments (DESIGN-v2 §Reward moments items 2-4) and tells
// the hero, pills and week strip which part to play. The rules live in
// lib/rewards/moments.ts; the RewardProvider queue plays one at a time and its
// ledger keeps each (date, type) to a single play, so calling celebrate() for
// every due moment on each change is safe: already-fired keys are no-ops.

/** Let the page settle (boot reveal, arc count-up) before the first moment. */
const SETTLE_MS = 450;

export interface DayMomentsInput {
  date: string;
  today: string;
  totals: MacroTotals | null | undefined;
  macroTargets: MacroTargets | null | undefined;
  loaded: boolean;
  /** From useWeekStatus(today). */
  week?: { allLogged: boolean; weekStart: string; loaded: boolean };
}

export interface DayMoments {
  /** The celebration playing right now, if any. */
  active: ActiveCelebration | null;
  /** Day locked is playing (the hero's sweep, sparks and center word). */
  dayLocked: ActiveCelebration | null;
  /** Which pill plays its one-time glow pulse. */
  pulse: Partial<Record<Macro, boolean>>;
  /** Week complete is playing (the week strip's sequential glow). */
  weekComplete: ActiveCelebration | null;
}

export function useDayMoments(input: DayMomentsInput): DayMoments {
  const { celebrate } = useRewards();
  const active = useActiveCelebration();

  const due = dueMoments(input);
  const signature = due.join("|");

  const fire = useEffectEvent((types: CelebrationType[]) => {
    for (const type of types) {
      const week = type === "week-complete";
      celebrate({
        type,
        date: input.today,
        keyDate: week ? input.week?.weekStart : undefined,
        message: momentMessage(type, input.totals),
        durationMs: momentDuration(type),
      });
    }
  });

  useEffect(() => {
    if (!signature) return;
    const t = setTimeout(() => fire(signature.split("|") as CelebrationType[]), SETTLE_MS);
    return () => clearTimeout(t);
  }, [signature]);

  // The two-note chime belongs to Day locked only, when it starts playing
  // (it may wait behind macro hits in the queue), and only if sound is on.
  const chimed = useRef<number | null>(null);
  useEffect(() => {
    if (active?.type !== "day-locked" || chimed.current === active.id) return;
    chimed.current = active.id;
    if (isSoundOn()) playChime();
  }, [active]);

  const type = active?.type;
  return {
    active,
    dayLocked: type === "day-locked" ? active : null,
    pulse: {
      protein: type === "macro-hit:protein",
      carbs: type === "macro-hit:carbs",
      fat: type === "macro-hit:fat",
    },
    weekComplete: type === "week-complete" ? active : null,
  };
}
