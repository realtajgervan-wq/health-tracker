"use client";

// Generic trend card: title, latest value + change over the range, a line
// chart, and a set-today input. Used for sleep and body measurements. Weight
// and water have bespoke cards (goal line / cumulative quick-add).

import type { BiometricValueType } from "@/lib/biometrics/types";
import { METRICS } from "@/lib/biometrics/types";
import { fmt } from "@/components/log/format";
import { LineChart } from "./LineChart";
import { LogValueForm } from "./LogValueForm";
import { useBiometricSeries } from "./hooks";
import type { RangeId } from "./ranges";

export function TrendCard({
  type,
  range,
  date,
  title,
  headerRight,
}: {
  type: BiometricValueType;
  range: RangeId;
  date: string;
  title: string;
  headerRight?: React.ReactNode;
}) {
  const meta = METRICS[type];
  const series = useBiometricSeries(type, range);
  const points = series.data ?? [];
  const latest = points.at(-1) ?? null;
  const delta = points.length > 1 ? latest!.value - points[0].value : null;

  return (
    <section className="rounded-panel border border-edge bg-surface p-5">
      <header className="mb-3 flex items-start justify-between">
        <div>
          <h2 className="font-mono text-label uppercase tracking-[0.18em] text-text-faint">
            {title}
          </h2>
          <p className="mt-1 flex items-baseline gap-2">
            <span className="font-mono text-2xl font-semibold tabular-nums">
              {latest ? fmt(latest.value, meta.decimals) : "—"}
            </span>
            <span className="text-sm text-text-faint">{meta.unit}</span>
            {delta != null && delta !== 0 && (
              <span
                className={`text-xs tabular-nums ${delta < 0 ? "text-accent" : "text-text-muted"}`}
              >
                {delta > 0 ? "+" : ""}
                {fmt(delta, meta.decimals)}
              </span>
            )}
          </p>
        </div>
        {headerRight}
      </header>

      {series.isError ? (
        <p className="py-8 text-center text-sm text-alert">Couldn&apos;t load.</p>
      ) : (
        <LineChart points={points} unit={meta.unit} decimals={meta.decimals} />
      )}

      <div className="mt-4">
        <LogValueForm type={type} date={date} unit={meta.unit} placeholder={`Log ${title.toLowerCase()}`} />
      </div>
    </section>
  );
}
