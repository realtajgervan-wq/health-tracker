"use client";

// Phase 3/4 — daily dashboard (SPEC.md §5): macro rings + micronutrient
// completeness for any day, live from the log. Goals are edited on /goals;
// its mutations invalidate ["goal"], so target changes show up here live.

import Link from "next/link";
import { useState } from "react";
import { addDays, dayLabel, todayLocal } from "@/lib/date";
import { scaleProfile, sumProfiles } from "@/lib/food/scale";
import { scoreDay } from "@/lib/goals/score";
import { useDayLog } from "@/components/log/hooks";
import { useGoal } from "@/components/dashboard/hooks";
import { MacroRings } from "@/components/dashboard/MacroRings";
import { MicroPanel } from "@/components/dashboard/MicroPanel";
import { WeighInPrompt } from "@/components/dashboard/WeighInPrompt";
import { WeeklyWrappedButton } from "@/components/progress/WeeklyWrapped";

export default function DashboardPage() {
  const [date, setDate] = useState(todayLocal);
  const day = useDayLog(date);
  const goal = useGoal();

  const entries = day.data ?? [];
  const totals = sumProfiles(
    entries.map((e) => scaleProfile(e.food.per100g, e.gramsConsumed)),
  );
  const score = goal.data ? scoreDay(totals, goal.data.microTargets) : null;

  return (
    <main className="mx-auto w-full max-w-md flex-1 px-4 pb-28">
      <header className="sticky top-0 z-10 -mx-4 bg-base/95 px-4 pb-3 pt-5 backdrop-blur">
        <div className="mb-3 flex items-baseline justify-between">
          <p className="text-xs uppercase tracking-[0.2em] text-text-faint">Dashboard</p>
          <div className="flex items-baseline gap-4">
            <Link href="/progress" className="text-sm text-text-muted">
              Progress
            </Link>
            <Link href="/biometrics" className="text-sm text-text-muted">
              Body
            </Link>
            <Link href="/goals" className="text-sm text-text-muted">
              Goals
            </Link>
            <Link href={`/log?date=${date}`} className="text-sm text-accent">
              Log →
            </Link>
          </div>
        </div>

        <div className="flex items-center justify-between">
          <button
            onClick={() => setDate((d) => addDays(d, -1))}
            aria-label="Previous day"
            className="grid h-10 w-10 place-items-center rounded-control border border-edge text-text-muted active:bg-surface"
          >
            ‹
          </button>
          <label className="relative text-center">
            <span className="block text-lg font-medium tracking-tight">
              {dayLabel(date)}
            </span>
            <span className="block font-mono text-xs text-text-faint tabular-nums">
              {date}
            </span>
            <input
              type="date"
              value={date}
              onChange={(e) => e.target.value && setDate(e.target.value)}
              aria-label="Pick date"
              className="absolute inset-0 cursor-pointer opacity-0"
            />
          </label>
          <button
            onClick={() => setDate((d) => addDays(d, 1))}
            aria-label="Next day"
            className="grid h-10 w-10 place-items-center rounded-control border border-edge text-text-muted active:bg-surface"
          >
            ›
          </button>
        </div>
      </header>

      {day.isError || goal.isError ? (
        <p className="mt-8 text-center text-sm text-warn">
          Couldn&apos;t load this day. Check the connection and try again.
        </p>
      ) : !score ? (
        <p className="mt-8 text-center text-sm text-text-faint">Loading…</p>
      ) : (
        <div className="mt-4 space-y-4">
          <WeeklyWrappedButton />
          <WeighInPrompt date={date} />

          <section className="rounded-panel border border-edge bg-surface p-5">
            <h2 className="mb-4 text-xs uppercase tracking-[0.2em] text-text-faint">
              Macros
            </h2>
            <MacroRings totals={totals} targets={goal.data!.macroTargets} />
          </section>

          <MicroPanel
            score={score}
            totals={totals}
            hasEntries={entries.length > 0}
            activePresets={goal.data!.activePresets}
          />
        </div>
      )}

      <Link
        href={`/log?date=${date}&add=1`}
        aria-label="Quick add food"
        className="glow-accent fixed bottom-6 right-6 grid h-14 w-14 place-items-center rounded-full bg-accent text-2xl font-medium text-base"
      >
        +
      </Link>
    </main>
  );
}
