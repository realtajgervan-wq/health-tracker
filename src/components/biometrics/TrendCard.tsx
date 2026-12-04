"use client";

// Generic trend card: title, latest value + a neutral summary over the range,
// a line chart, and a set-today input. Used for sleep and body measurements.
// Weight and water have bespoke cards (goal line / cumulative quick-add).
// Summaries are plain numbers in dim text: no direction is colored as better.

import type { ReactNode } from "react";
import type { BiometricValueType } from "@/lib/biometrics/types";
import { METRICS } from "@/lib/biometrics/types";
import { dayLabel } from "@/lib/date";
import { fmt } from "@/components/log/format";
import { CardHeader, ErrorNote, MonoLabel } from "@/components/goals/form";
import { GlassCard } from "@/components/ui/Glass";
import { LineChart } from "./LineChart";
import { LogValueForm } from "./LogValueForm";
import { changeLine, daysBetween, overDays } from "./format";
import { useBiometricSeries } from "./hooks";
import type { RangeId } from "./ranges";

export function TrendCard({
  type,
  range,
  date,
  title,
  icon,
  controls,
  stat = "change",
  hue,
  tone,
}: {
  type: BiometricValueType;
  range: RangeId;
  date: string;
  title: string;
  icon?: ReactNode;
  /** Rendered between the header and the readout (e.g. a metric picker). */
  controls?: ReactNode;
  /** "change": first-to-latest difference. "average": the range's mean
   *  (calmer for night-to-night metrics like sleep). */
  stat?: "change" | "average";
  /** Chart line color (LineChart `hue`). */
  hue?: string;
  /** "neutral" for body data that must never read as a judgment. */
  tone?: "default" | "neutral";
}) {
  const meta = METRICS[type];
  const series = useBiometricSeries(type, range);
  const points = series.data ?? [];
  const latest = points.at(-1) ?? null;
  const titleId = `trend-${type}-title`;

  let summary: string | null;
  if (stat === "average" && points.length > 1) {
    const avg = points.reduce((s, p) => s + p.value, 0) / points.length;
    const span = daysBetween(points[0].date, latest!.date);
    summary = `Average ${fmt(avg, meta.decimals)} ${meta.unit} ${overDays(span + 1)}`;
  } else {
    summary = changeLine(points, meta.unit, meta.decimals);
  }

  return (
    <GlassCard as="section" aria-labelledby={titleId}>
      <CardHeader
        id={titleId}
        title={title}
        icon={icon}
        meta={latest ? dayLabel(latest.date) : undefined}
      />
      {controls && <div className="mt-4">{controls}</div>}

      {!series.isLoading && !series.isError && points.length === 0 ? (
        <p className="mt-4 rounded-control bg-white/[0.03] px-4 py-6 text-center text-body text-text-muted shadow-[inset_0_0_0_1px_rgb(255_255_255/0.05)]">
          Nothing logged in this range yet.
        </p>
      ) : (
        <>
          <p className="mt-4 flex items-baseline gap-2">
            <span className="num text-readout font-light text-text">
              {latest ? fmt(latest.value, meta.decimals) : "—"}
            </span>
            <MonoLabel>{meta.unit}</MonoLabel>
          </p>
          <p className="num mt-1.5 min-h-[1.125rem] text-label text-text-muted">
            {series.isLoading ? "\u00a0" : (summary ?? "One entry in this range")}
          </p>

          <div className="mt-4">
            {series.isError ? (
              <ErrorNote className="justify-center py-8">Couldn&apos;t load. Check the connection and try again.</ErrorNote>
            ) : (
              <LineChart
                points={points}
                unit={meta.unit}
                decimals={meta.decimals}
                hue={hue}
                tone={tone}
                label={meta.label}
              />
            )}
          </div>
        </>
      )}

      <div className="mt-5">
        <LogValueForm
          key={type} // a draft never carries over to another metric
          type={type}
          date={date}
          unit={meta.unit}
          placeholder={`Log ${meta.label.toLowerCase()}`}
        />
      </div>
    </GlassCard>
  );
}
