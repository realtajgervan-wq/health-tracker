"use client";

// Progress area (SPEC §13 Part A): over-time line charts — weight (smoothed),
// sleep, macro completion %, micro completeness % — driven by one range
// selector, all reading the shared aggregation layer. The Weekly Wrapped recap
// opens from here too (its natural home).

import Link from "next/link";
import { useState } from "react";
import { fmt } from "@/components/log/format";
import { kgToLb } from "@/lib/weight";
import { LineChart } from "@/components/biometrics/LineChart";
import { RangeSelector } from "@/components/biometrics/RangeSelector";
import { rangeWindow, type RangeId } from "@/components/biometrics/ranges";
import { useGoal } from "@/components/dashboard/hooks";
import { useProgress } from "@/components/progress/hooks";
import { WeeklyWrappedButton } from "@/components/progress/WeeklyWrapped";
import type { SeriesPoint } from "@/lib/progress/types";

export default function ProgressPage() {
  const [range, setRange] = useState<RangeId>("3M");
  const { from, to } = rangeWindow(range);
  const { agg, isLoading, isError } = useProgress(from, to);
  const goal = useGoal();

  const targetLb =
    goal.data?.weightTargetKg != null ? kgToLb(goal.data.weightTargetKg) : null;
  const weightLb = (agg?.weight.smoothed ?? []).map((p) => ({
    date: p.date,
    value: kgToLb(p.value),
  }));
  const weightNetLb =
    agg?.weight.netChange != null ? kgToLb(agg.weight.netChange) : null;

  return (
    <main className="mx-auto w-full max-w-md flex-1 px-4 pb-16">
      <header className="sticky top-0 z-10 -mx-4 bg-base/95 px-4 pb-3 pt-5 backdrop-blur">
        <div className="mb-3 flex items-baseline justify-between">
          <p className="text-xs uppercase tracking-[0.2em] text-text-faint">
            Progress
          </p>
          <Link href="/" className="text-sm text-accent">
            Dashboard →
          </Link>
        </div>
        <div className="flex justify-end">
          <RangeSelector value={range} onChange={setRange} />
        </div>
      </header>

      <div className="mt-4 space-y-4">
        <WeeklyWrappedButton />

        {isError ? (
          <p className="mt-8 text-center text-sm text-warn">
            Couldn&apos;t load progress. Check the connection and try again.
          </p>
        ) : isLoading || !agg ? (
          <p className="mt-8 text-center text-sm text-text-faint">Loading…</p>
        ) : (
          <>
            <ChartCard
              title="Weight (smoothed)"
              points={weightLb}
              goal={targetLb}
              unit="lb"
              decimals={1}
              caption={
                weightNetLb != null
                  ? `${weightNetLb > 0 ? "+" : ""}${fmt(weightNetLb, 1)} lb over range`
                  : null
              }
            />
            <ChartCard
              title="Sleep"
              points={agg.sleep}
              unit="h"
              decimals={1}
              caption={agg.sleepAvg != null ? `avg ${fmt(agg.sleepAvg, 1)} h` : null}
            />
            <ChartCard
              title="Macro completion"
              points={agg.macroCompletionSeries}
              unit="%"
              decimals={0}
            />
            <ChartCard
              title="Micro completeness"
              points={agg.microCompletenessSeries}
              unit="%"
              decimals={0}
            />
          </>
        )}
      </div>
    </main>
  );
}

function ChartCard({
  title,
  points,
  goal,
  unit,
  decimals,
  caption,
}: {
  title: string;
  points: SeriesPoint[];
  goal?: number | null;
  unit: string;
  decimals: number;
  caption?: string | null;
}) {
  return (
    <section className="rounded-panel border border-edge bg-surface p-5">
      <header className="mb-3 flex items-baseline justify-between">
        <h2 className="text-xs uppercase tracking-[0.2em] text-text-faint">
          {title}
        </h2>
        {caption && (
          <span className="text-xs tabular-nums text-text-muted">{caption}</span>
        )}
      </header>
      <LineChart points={points} goal={goal} unit={unit} decimals={decimals} />
    </section>
  );
}
