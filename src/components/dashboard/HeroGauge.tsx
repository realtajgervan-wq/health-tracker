"use client";

import { Gauge, type GaugeState } from "@/components/ui/Gauge";
import { useCountUp } from "@/components/ui/useCountUp";
import { fmt } from "@/components/log/format";

// The dashboard hero: the day's energy as a cockpit dial. The center readout is
// the actionable number — calories LEFT while under target, and it flips to an
// OVER reading the moment intake crosses the line, in step with the fill color
// stepping cyan → warn → alert. The arc never overfills; the label carries the
// over state so "remaining" never lies.

export function CalorieGauge({
  consumed,
  target,
}: {
  consumed: number;
  target: number;
}) {
  const pct = target > 0 ? consumed / target : 0;
  const over = pct >= 1;
  const big = over ? consumed - target : Math.max(target - consumed, 0);
  const shown = Math.round(useCountUp(Math.round(big)));

  // Filling toward target reads as success (cyan all the way to the line). Only
  // going OVER steps up: warn for a modest overshoot, alert for a larger one.
  const state: GaugeState = pct > 1.1 ? "alert" : over ? "warn" : "normal";
  const numColor =
    state === "alert"
      ? "text-alert"
      : state === "warn"
        ? "text-warn"
        : "text-accent";

  // Quarter marks read as a fuel scale; the emphasized tick is the target line.
  const ticks = [
    { at: 0.25 },
    { at: 0.5 },
    { at: 0.75 },
    { at: 1, emphasized: true },
  ];

  return (
    <div className="flex flex-col items-center">
      <Gauge
        value={consumed}
        target={target}
        size={224}
        thickness={12}
        ticks={ticks}
        state={state}
        ariaLabel={`Energy: ${fmt(consumed)} of ${fmt(target)} kcal, ${fmt(big)} ${
          over ? "over" : "remaining"
        }`}
      >
        <div className="flex flex-col items-center">
          <span
            className={`font-mono text-readout-xl font-semibold tabular-nums ${numColor}`}
          >
            {fmt(shown)}
          </span>
          <span className="mt-1 font-mono text-label uppercase tracking-[0.18em] text-text-muted">
            kcal {over ? "over" : "left"}
          </span>
        </div>
      </Gauge>
      <p className="mt-2 font-mono text-micro tabular-nums text-text-faint">
        {fmt(consumed)} / {fmt(target)} kcal
      </p>
    </div>
  );
}
