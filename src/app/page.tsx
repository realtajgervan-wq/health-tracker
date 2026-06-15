"use client";

// Phase 3/4 — daily dashboard (SPEC.md §5), polished to the DESIGN.md instrument
// language: a cockpit calorie gauge as the hero, macros as small gauges on
// hairlines, micronutrient completeness as a readout. Goals are edited on
// /goals; its mutations invalidate ["goal"], so target changes show up here live.

import Link from "next/link";
import { useState, type CSSProperties } from "react";
import { addDays, dayLabel, todayLocal } from "@/lib/date";
import { scaleProfile, sumProfiles } from "@/lib/food/scale";
import { scoreDay } from "@/lib/goals/score";
import { useDayLog } from "@/components/log/hooks";
import { useGoal } from "@/components/dashboard/hooks";
import { CalorieGauge } from "@/components/dashboard/HeroGauge";
import { MacroGauges } from "@/components/dashboard/MacroRings";
import { MicroPanel } from "@/components/dashboard/MicroPanel";
import { WeighInPrompt } from "@/components/dashboard/WeighInPrompt";
import { WeeklyWrappedButton } from "@/components/progress/WeeklyWrapped";

const NAV = [
  { href: "/progress", label: "Progress" },
  { href: "/biometrics", label: "Body" },
  { href: "/goals", label: "Goals" },
];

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
      <header className="sticky top-0 z-10 -mx-4 border-b border-edge bg-base/90 px-4 pb-3 pt-5 backdrop-blur">
        <div className="mb-3 flex items-center justify-between">
          <p className="font-mono text-label uppercase tracking-[0.22em] text-text-faint">
            Dashboard
          </p>
          <nav className="flex items-center gap-4 text-sm">
            {NAV.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="text-text-muted transition-colors hover:text-text"
              >
                {item.label}
              </Link>
            ))}
            <Link href={`/log?date=${date}`} className="text-accent">
              Log →
            </Link>
          </nav>
        </div>

        <div className="flex items-center justify-between">
          <button
            onClick={() => setDate((d) => addDays(d, -1))}
            aria-label="Previous day"
            className="grid h-11 w-11 place-items-center rounded-control border border-edge text-text-muted transition-colors active:bg-surface-raised"
          >
            ‹
          </button>
          <label className="relative text-center">
            <span className="block text-h2 font-medium tracking-tight">
              {dayLabel(date)}
            </span>
            <span className="block font-mono text-micro tabular-nums text-text-faint">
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
            className="grid h-11 w-11 place-items-center rounded-control border border-edge text-text-muted transition-colors active:bg-surface-raised"
          >
            ›
          </button>
        </div>
      </header>

      {day.isError || goal.isError ? (
        <p className="mt-8 text-center text-sm text-alert">
          Couldn&apos;t load this day. Check the connection and try again.
        </p>
      ) : !score ? (
        <p className="mt-8 text-center text-sm text-text-faint">Loading…</p>
      ) : (
        <div className="mt-4 space-y-4">
          <section
            className="boot-reveal rounded-panel border border-edge bg-surface px-4 pb-5 pt-5"
            style={{ "--i": 0 } as CSSProperties}
          >
            <div className="flex items-baseline justify-between">
              <h2 className="font-mono text-label uppercase tracking-[0.18em] text-text-faint">
                Energy
              </h2>
              <Link
                href={`/log?date=${date}`}
                className="font-mono text-micro uppercase tracking-[0.14em] text-text-muted transition-colors hover:text-text"
              >
                Diary →
              </Link>
            </div>

            <div className="flex justify-center pt-3">
              <CalorieGauge
                consumed={totals.energy_kcal ?? 0}
                target={goal.data!.macroTargets.kcal}
              />
            </div>

            <div className="mt-4 border-t border-edge pt-5">
              <MacroGauges totals={totals} targets={goal.data!.macroTargets} />
            </div>
          </section>

          <div className="boot-reveal" style={{ "--i": 1 } as CSSProperties}>
            <MicroPanel
              score={score}
              totals={totals}
              hasEntries={entries.length > 0}
              activePresets={goal.data!.activePresets}
            />
          </div>

          <div className="boot-reveal" style={{ "--i": 2 } as CSSProperties}>
            <WeeklyWrappedButton />
          </div>
          <WeighInPrompt date={date} />
        </div>
      )}

      <Link
        href={`/log?date=${date}&add=1`}
        aria-label="Quick add food"
        className="glow-accent fixed bottom-6 right-6 grid h-14 w-14 place-items-center rounded-full bg-accent text-2xl font-medium text-base transition-transform active:scale-95"
      >
        +
      </Link>
    </main>
  );
}
