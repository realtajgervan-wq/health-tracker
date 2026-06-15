"use client";

import type { NutrientProfile } from "@/lib/food/types";
import type { MacroTargets } from "@/lib/goals/types";
import { fmt } from "@/components/log/format";

// Macros vs goals (§8): a slim calories bar (total vs goal) above three
// separate rings — protein, carbs, fat — each its own % of its target. One
// accent hue, thin strokes, restrained glow, tabular numbers. Uses the day's
// totals/targets directly; no new computation.

const GLOW = "drop-shadow(0 0 5px rgba(46, 230, 255, 0.35))";

export function MacroRings({
  totals,
  targets,
}: {
  totals: NutrientProfile;
  targets: MacroTargets;
}) {
  const rings: Array<{ label: string; value: number; goal: number }> = [
    { label: "protein", value: totals.protein_g ?? 0, goal: targets.protein_g },
    { label: "carbs", value: totals.carbs_g ?? 0, goal: targets.carbs_g },
    { label: "fat", value: totals.fat_g ?? 0, goal: targets.fat_g },
  ];

  return (
    <div>
      <CaloriesBar value={totals.energy_kcal ?? 0} goal={targets.kcal} />

      <div className="mt-5 grid grid-cols-3 gap-3">
        {rings.map((ring) => (
          <MacroRing key={ring.label} {...ring} />
        ))}
      </div>
    </div>
  );
}

function CaloriesBar({ value, goal }: { value: number; goal: number }) {
  const pct = goal > 0 ? Math.min(value / goal, 1) : 0;
  return (
    <div>
      <div className="mb-1.5 flex items-baseline justify-between">
        <span className="text-xs uppercase tracking-[0.15em] text-text-muted">
          Calories
        </span>
        <span className="text-sm tabular-nums">
          {fmt(value)}
          <span className="text-text-faint"> / {fmt(goal)} kcal</span>
        </span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-accent-faint/55">
        <div
          className="h-full rounded-full bg-accent transition-[width] duration-300 ease-out"
          style={{ width: `${pct * 100}%`, filter: GLOW }}
        />
      </div>
    </div>
  );
}

function MacroRing({
  label,
  value,
  goal,
}: {
  label: string;
  value: number;
  goal: number;
}) {
  const ratio = goal > 0 ? value / goal : 0;
  const pct = Math.min(ratio, 1);

  return (
    <div className="flex flex-col items-center">
      <div className="relative">
        <svg width="76" height="76" viewBox="0 0 76 76" role="img" aria-label={`${label} ${Math.round(ratio * 100)}% of goal`}>
          <circle
            cx="38"
            cy="38"
            r="32"
            fill="none"
            stroke="var(--color-accent-faint)"
            strokeOpacity="0.55"
            strokeWidth="6"
          />
          {pct > 0 && (
            <circle
              cx="38"
              cy="38"
              r="32"
              fill="none"
              pathLength={100}
              stroke="var(--color-accent)"
              strokeWidth="6"
              strokeLinecap="round"
              strokeDasharray={`${pct * 100} 100`}
              transform="rotate(-90 38 38)"
              style={{ filter: GLOW }}
              className="transition-[stroke-dasharray] duration-300 ease-out"
            />
          )}
        </svg>
        <div className="absolute inset-0 grid place-items-center">
          <span className="text-sm font-medium tabular-nums text-accent">
            {Math.round(ratio * 100)}%
          </span>
        </div>
      </div>
      <p className="mt-2 text-xs text-text-muted">{label}</p>
      <p className="text-[11px] tabular-nums text-text-faint">
        {fmt(value, 0)} / {fmt(goal)} g
      </p>
    </div>
  );
}
