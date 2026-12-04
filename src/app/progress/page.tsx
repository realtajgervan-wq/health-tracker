"use client";

// Trends (SPEC §13 Part A; DESIGN-v2 §Charts): over-time charts for weight
// (smoothed), sleep, macro completion % and micro completeness %, driven by one
// range control and all reading the shared aggregation layer. The Weekly
// Wrapped story opens from here too.
//
// Weight stays neutral data: a quiet line with an accent dot, no judgment
// coloring and a plain signed change.

import { useState, type CSSProperties } from "react";
import { fmt } from "@/components/log/format";
import { kgToLb } from "@/lib/weight";
import { PageHeader } from "@/components/ui/PageHeader";
import { ProfileButton } from "@/components/nav/ProfileButton";
import { GlassCard } from "@/components/ui/Glass";
import { LineChart, type ChartBand } from "@/components/biometrics/LineChart";
import { baselineBand } from "@/components/charts/geometry";
import { rangeWindow, spanText, type RangeId } from "@/components/biometrics/ranges";
import { useGoal } from "@/components/dashboard/hooks";
import { useProgress } from "@/components/progress/hooks";
import { RangePills } from "@/components/progress/RangePills";
import { WeeklyWrappedButton } from "@/components/progress/WeeklyWrapped";
import type { SeriesPoint } from "@/lib/progress/types";

/** "6 Sep", with the year only when it isn't this year's. */
/** Signed value with a real minus sign (U+2212), "+" for gains. */
function signed(v: number, decimals: number): string {
  const body = fmt(Math.abs(v), decimals);
  return v > 0 ? `+${body}` : v < 0 ? `\u2212${body}` : body;
}

function mean(values: number[]): number | null {
  if (values.length === 0) return null;
  return values.reduce((s, v) => s + v, 0) / values.length;
}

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

  // Averages leave out today's partial point: a half-logged day would drag
  // the number down until it's finished.
  const settledValues = (series: { date: string; value: number }[]) =>
    series.filter((p) => p.date !== to).map((p) => p.value);
  const macroAvg = mean(settledValues(agg?.macroCompletionSeries ?? []));
  const microSeries = agg?.microCompletenessSeries ?? [];
  const microAvg = mean(settledValues(microSeries));
  const microBand = baselineBand(microSeries.map((p) => p.value));
  const firstLogged =
    [agg?.weight.smoothed[0]?.date, agg?.macroCompletionSeries[0]?.date, microSeries[0]?.date]
      .filter((d): d is string => !!d)
      .sort()[0] ?? null;

  return (
    <main className="mx-auto w-full max-w-md flex-1 px-4 pb-6">
      <PageHeader
        label="Trends"
        meta={spanText(range === "all" ? firstLogged : from, to)}
        right={<ProfileButton className="-mr-1.5" />}
      >
        <RangePills value={range} onChange={setRange} />
      </PageHeader>

      <div className="mt-5 space-y-5">
        <div className="boot-reveal">
          <WeeklyWrappedButton />
        </div>

        {isError ? (
          <GlassCard padding="lg">
            <p className="text-center text-sm text-alert">
              Couldn&apos;t load progress. Check the connection and try again.
            </p>
          </GlassCard>
        ) : isLoading || !agg ? (
          <>
            {["Weight", "Sleep", "Macro completion", "Micro completeness"].map((t) => (
              <GlassCard key={t} as="section" padding="lg" aria-busy="true">
                <h2 className="text-body font-medium text-text">{t}</h2>
                <div className="mt-3 h-8 w-24 rounded-full bg-white/[0.04]" />
                <div className="mt-5 h-[156px] rounded-[12px] bg-white/[0.02]" />
              </GlassCard>
            ))}
            <p className="sr-only" aria-live="polite">
              Loading trends
            </p>
          </>
        ) : (
          <>
            <ChartCard
              i={1}
              title="Weight"
              note="Smoothed trend, latest"
              readout={weightLb.at(-1)?.value ?? null}
              unit="lb"
              decimals={1}
              caption={
                weightNetLb != null ? `${signed(weightNetLb, 1)} lb over range` : null
              }
              points={weightLb}
              goal={targetLb}
              tone="neutral"
            />
            <ChartCard
              i={2}
              title="Sleep"
              note="Average"
              readout={agg.sleepAvg}
              unit="h"
              decimals={1}
              points={agg.sleep}
              hue="var(--color-protein)"
              band={{ lo: 7, hi: 9, label: "Target 7–9 h" }}
            />
            <ChartCard
              i={3}
              title="Macro completion"
              note="Average per logged day"
              readout={macroAvg}
              unit="%"
              decimals={0}
              points={agg.macroCompletionSeries}
              partialLast={agg.macroCompletionSeries.at(-1)?.date === to}
              band={{ lo: 90, hi: 100, label: "On target, 90–100%" }}
            />
            <ChartCard
              i={4}
              title="Micro completeness"
              note="Average per logged day"
              readout={microAvg}
              unit="%"
              decimals={0}
              points={microSeries}
              partialLast={microSeries.at(-1)?.date === to}
              hue="var(--color-carbs)"
              band={microBand ? { ...microBand, label: "Your usual range" } : null}
            />
          </>
        )}
      </div>
    </main>
  );
}

function ChartCard({
  i,
  title,
  note,
  readout,
  unit,
  decimals,
  caption,
  points,
  goal,
  hue,
  tone,
  band,
  partialLast,
}: {
  i: number;
  title: string;
  note: string;
  readout: number | null;
  unit: string;
  decimals: number;
  caption?: string | null;
  points: SeriesPoint[];
  goal?: number | null;
  hue?: string;
  tone?: "default" | "neutral";
  band?: ChartBand | null;
  partialLast?: boolean;
}) {
  return (
    <GlassCard
      as="section"
      padding="lg"
      aria-label={title}
      className="boot-reveal"
      style={{ "--i": i } as CSSProperties}
    >
      <header className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <h2 className="text-body font-medium text-text">{title}</h2>
          <p className="mt-2 flex items-baseline gap-1.5">
            <span className="num text-readout font-light text-text">
              {readout != null ? fmt(readout, decimals) : "—"}
            </span>
            {readout != null && (
              <span className="font-mono text-label uppercase tracking-[0.08em] text-text-muted">
                {unit}
              </span>
            )}
          </p>
          <p className="mt-1 text-label text-text-faint">{note}</p>
        </div>
        {caption && (
          <p className="num shrink-0 pt-1 text-right text-label text-text-muted">{caption}</p>
        )}
      </header>
      <div className="mt-3">
        <LineChart
          points={points}
          goal={goal}
          unit={unit}
          decimals={decimals}
          hue={hue}
          tone={tone}
          band={band}
          label={title}
          partialLast={partialLast}
        />
      </div>
    </GlassCard>
  );
}
