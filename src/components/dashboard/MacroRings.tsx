"use client";

import type { NutrientProfile } from "@/lib/food/types";
import type { MacroTargets } from "@/lib/goals/types";
import { Gauge } from "@/components/ui/Gauge";
import { useCountUp } from "@/components/ui/useCountUp";
import { fmt } from "@/components/log/format";

// The three macros as small instances of the signature gauge — protein, carbs,
// fat, each its own % of target with the target line as an emphasized tick. They
// sit on hairlines under the hero, not in boxes-in-a-box. Over target reads warn
// (a macro overshoot is mild, not an alert); the fill clamps, the figure tells.

export function MacroGauges({
  totals,
  targets,
}: {
  totals: NutrientProfile;
  targets: MacroTargets;
}) {
  // Over on protein is fine (often the point), so it doesn't warn. Carbs/fat
  // overshoot reads a mild warn.
  const macros = [
    { label: "protein", value: totals.protein_g ?? 0, goal: targets.protein_g, warnOver: false },
    { label: "carbs", value: totals.carbs_g ?? 0, goal: targets.carbs_g, warnOver: true },
    { label: "fat", value: totals.fat_g ?? 0, goal: targets.fat_g, warnOver: true },
  ];

  return (
    <div className="grid grid-cols-3 divide-x divide-edge">
      {macros.map((m) => (
        <MacroGauge key={m.label} {...m} />
      ))}
    </div>
  );
}

function MacroGauge({
  label,
  value,
  goal,
  warnOver,
}: {
  label: string;
  value: number;
  goal: number;
  warnOver: boolean;
}) {
  const ratio = goal > 0 ? value / goal : 0;
  const over = ratio > 1 && warnOver;
  const pct = Math.round(useCountUp(Math.round(ratio * 100)));

  return (
    <div className="flex flex-col items-center px-1">
      <Gauge
        value={value}
        target={goal}
        size={94}
        thickness={7}
        ticks={[{ at: 1, emphasized: true }]}
        state={over ? "warn" : "normal"}
        ariaLabel={`${label} ${Math.round(ratio * 100)}% of target`}
      >
        <span
          className={`font-mono text-h2 font-semibold tabular-nums ${
            over ? "text-warn" : "text-accent"
          }`}
        >
          {pct}
          <span className="text-micro text-text-faint">%</span>
        </span>
      </Gauge>
      <p className="mt-2 font-mono text-micro uppercase tracking-[0.14em] text-text-muted">
        {label}
      </p>
      <p className="font-mono text-micro tabular-nums text-text-faint">
        {fmt(value)} / {fmt(goal)} g
      </p>
    </div>
  );
}
