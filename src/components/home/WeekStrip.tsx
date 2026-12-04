"use client";

import { useMemo, type CSSProperties } from "react";
import { useQuery } from "@tanstack/react-query";
import { addDays, todayLocal } from "@/lib/date";
import { api } from "@/lib/fetch-json";
import { scaleProfile, sumProfiles } from "@/lib/food/scale";
import type { DayNutrition } from "@/lib/progress/types";
import {
  lockedCount,
  loggingStreak,
  weekDays,
  weekPips,
  type PipState,
  type WeekPip,
} from "@/lib/rewards/week";
import { useGoal } from "@/components/dashboard/hooks";
import { useDayLog } from "@/components/log/hooks";
import { useActiveCelebration } from "@/components/motion/RewardProvider";
import { useReducedMotion } from "@/components/motion/useReducedMotion";
import s from "./feed.module.css";
import m from "./moments.module.css";

// Week strip (DESIGN-v2 §Reward moments item 4): seven pips Mon-Sun (empty
// dot, logged ring, locked glow), "N of 7 days locked" and the logging streak.
// All derived from the existing read-only /api/progress plus today's log, so
// today's pip updates the moment a log mutation invalidates ["log", today].
// A missed day is just an empty pip; the streak is never loss-framed.

/** How far back the streak looks. One query covers the strip and the streak. */
export const STREAK_WINDOW_DAYS = 120;

export interface WeekStatus {
  today: string;
  /** Monday of the current week (the slice 5 "week-complete" key date). */
  weekStart: string;
  pips: WeekPip[];
  lockedCount: number;
  loggedCount: number;
  /** All seven days have food logged (only possible from Sunday). */
  allLogged: boolean;
  /** All seven days locked. */
  allLocked: boolean;
  /** Consecutive days with any food, through today (or yesterday). */
  streak: number;
  /** True when the streak reaches the edge of the window ("120+"). */
  streakCapped: boolean;
  isLoading: boolean;
  isError: boolean;
}

/**
 * Week pips + logging streak for the week containing `today`. Exported so
 * slice 5 can detect "week complete" without re-deriving anything.
 */
export function useWeekStatus(today: string = todayLocal()): WeekStatus {
  const from = addDays(today, -STREAK_WINDOW_DAYS);
  const weekStart = weekDays(today)[0];

  // Same key + shape as useProgress (["progress", from, to] → days), so the
  // cache stays consistent if the windows ever line up.
  const progress = useQuery({
    queryKey: ["progress", from, today],
    queryFn: () =>
      api<{ days: DayNutrition[] }>(`/api/progress?from=${from}&to=${today}`).then(
        (r) => r.days,
      ),
    staleTime: 0, // past days can change from /log; refetch on every visit
  });
  const todayLog = useDayLog(today);
  const goal = useGoal();

  return useMemo<WeekStatus>(() => {
    const days = (progress.data ?? []).filter((d) => d.date !== today);
    // Today comes from the live day log, not the (possibly older) range query.
    const todayEntries = todayLog.data ?? [];
    if (todayEntries.length > 0) {
      days.push({
        date: today,
        totals: sumProfiles(
          todayEntries.map((e) => scaleProfile(e.food.per100g, e.gramsConsumed)),
        ),
      });
    } else if (!todayLog.data) {
      const fromRange = progress.data?.find((d) => d.date === today);
      if (fromRange) days.push(fromRange);
    }

    const pips = weekPips(days, goal.data?.macroTargets, today);
    const states: PipState[] = pips.map((p) => p.state);
    const streak = loggingStreak(
      days.map((d) => d.date),
      today,
    );
    return {
      today,
      weekStart,
      pips,
      lockedCount: lockedCount(states),
      loggedCount: states.filter((st) => st !== "empty").length,
      allLogged: states.every((st) => st !== "empty"),
      allLocked: states.every((st) => st === "locked"),
      streak,
      streakCapped: streak > STREAK_WINDOW_DAYS,
      isLoading: progress.isLoading || goal.isLoading,
      isError: progress.isError || goal.isError,
    };
  }, [progress.data, progress.isLoading, progress.isError, todayLog.data, goal.data, goal.isLoading, goal.isError, today, weekStart]);
}

const STATE_WORD: Record<PipState, string> = {
  empty: "nothing logged",
  logged: "logged",
  locked: "day locked",
};

function pipLabel(pip: WeekPip): string {
  const [y, m, d] = pip.date.split("-").map(Number);
  const when = new Date(y, m - 1, d).toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
  if (pip.isFuture) return `${when}, upcoming`;
  return `${when}${pip.isToday ? " (today)" : ""}, ${STATE_WORD[pip.state]}`;
}

function weekdayLetter(date: string): string {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("en-US", { weekday: "narrow" });
}

export function WeekStrip({
  today,
  selected,
  onSelect,
  className = "",
}: {
  today?: string;
  /** The day the page is showing; its pip reads as pressed. */
  selected?: string;
  onSelect: (date: string) => void;
  className?: string;
}) {
  const week = useWeekStatus(today);
  const reduced = useReducedMotion();
  // Week complete (slice 5): while the moment plays, the pips glow once in
  // sequence (≤1.6s). Static afterwards and under reduced motion.
  const active = useActiveCelebration();
  const weekMoment = active?.type === "week-complete" && !reduced ? active.id : null;
  const complete = !week.isLoading && week.allLogged;

  return (
    <section aria-labelledby="week-strip-title" className={`glass p-4 ${className}`}>
      <div className="flex items-start justify-between gap-3 px-1">
        <div className="min-w-0">
          <h2 id="week-strip-title" className="text-body font-medium text-text">
            This week
          </h2>
          {complete && <p className="mt-0.5 text-label text-accent">Week complete</p>}
          {week.streak >= 2 && (
            <p className="num mt-0.5 text-label text-text-muted">
              Logging streak ·{" "}
              <span className="text-text">
                {week.streakCapped ? `${STREAK_WINDOW_DAYS}+` : week.streak} days
              </span>
            </p>
          )}
        </div>
        <p className="num pt-0.5 text-label text-text-muted">
          {week.isLoading ? (
            <span className="text-text-faint">…</span>
          ) : (
            <>
              <span className="text-text">{week.lockedCount}</span> of 7 days locked
            </>
          )}
        </p>
      </div>

      <ul className="mt-2 flex justify-between">
        {week.pips.map((pip, i) => (
          <li key={pip.date}>
            <button
              type="button"
              className={s.pipButton}
              disabled={pip.isFuture}
              aria-label={pipLabel(pip)}
              aria-pressed={pip.date === selected}
              onClick={() => onSelect(pip.date)}
            >
              <span
                aria-hidden
                className={`font-mono text-micro uppercase leading-none ${
                  pip.isToday
                    ? "text-text"
                    : pip.isFuture
                      ? "text-text-faint/60"
                      : "text-text-faint"
                }`}
              >
                {weekdayLetter(pip.date)}
              </span>
              <span aria-hidden className={s.pipSlot}>
                {pip.isToday && <span className={s.halo} />}
                {pip.isToday && !reduced && <span className={s.pulse} />}
                {weekMoment !== null && (
                  <span
                    key={weekMoment}
                    className={m.weekGlow}
                    style={{ "--i": i } as CSSProperties}
                  />
                )}
                <span
                  className={s.pip}
                  data-state={week.isLoading && !pip.isFuture ? "empty" : pip.state}
                />
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
