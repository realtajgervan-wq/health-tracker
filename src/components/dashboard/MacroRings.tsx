"use client";

import type { NutrientProfile } from "@/lib/food/types";
import type { MacroTargets } from "@/lib/goals/types";
import { fmt } from "@/components/log/format";

// Thin concentric macro rings vs goals (§8): kcal outermost, then protein,
// carbs, fat. One hue — rings are distinguished by opacity steps; the glow
// sits on the accent arcs only. An empty day renders tracks with no arcs.

const RING_OPACITY = [1, 0.72, 0.5, 0.34];

export function MacroRings({
  totals,
  targets,
}: {
  totals: NutrientProfile;
  targets: MacroTargets;
}) {
  const rings = [
    { label: "kcal", value: totals.energy_kcal, goal: targets.kcal, unit: "", r: 96 },
    { label: "protein", value: totals.protein_g, goal: targets.protein_g, unit: "g", r: 82 },
    { label: "carbs", value: totals.carbs_g, goal: targets.carbs_g, unit: "g", r: 68 },
    { label: "fat", value: totals.fat_g, goal: targets.fat_g, unit: "g", r: 54 },
  ];

  return (
    <div>
      <div className="relative mx-auto w-fit">
        <svg width="220" height="220" viewBox="0 0 220 220" role="img" aria-label="Macros vs goals">
          {rings.map(({ label, r }) => (
            <circle
              key={`track-${label}`}
              cx="110"
              cy="110"
              r={r}
              fill="none"
              stroke="var(--color-accent-faint)"
              strokeOpacity="0.55"
              strokeWidth="7"
            />
          ))}
          <g style={{ filter: "drop-shadow(0 0 5px rgba(46, 230, 255, 0.35))" }}>
            {rings.map(({ label, value, goal, r }, i) => {
              const pct = Math.min((value ?? 0) / goal, 1);
              if (pct <= 0) return null;
              return (
                <circle
                  key={`arc-${label}`}
                  cx="110"
                  cy="110"
                  r={r}
                  fill="none"
                  pathLength={100}
                  stroke="var(--color-accent)"
                  strokeOpacity={RING_OPACITY[i]}
                  strokeWidth="7"
                  strokeLinecap="round"
                  strokeDasharray={`${pct * 100} 100`}
                  transform="rotate(-90 110 110)"
                  className="transition-[stroke-dasharray] duration-300 ease-out"
                />
              );
            })}
          </g>
        </svg>
        <div className="absolute inset-0 grid place-items-center">
          <div className="text-center">
            <p className="text-3xl font-medium tabular-nums text-accent">
              {fmt(totals.energy_kcal)}
            </p>
            <p className="mt-0.5 text-xs tabular-nums text-text-faint">
              / {fmt(targets.kcal)} kcal
            </p>
          </div>
        </div>
      </div>

      <dl className="mt-4 grid grid-cols-2 gap-2">
        {rings.map(({ label, value, goal, unit }, i) => (
          <div
            key={label}
            className="flex items-baseline justify-between rounded-control border border-edge bg-surface px-3 py-2.5"
          >
            <dt className="flex items-center gap-2 text-xs text-text-muted">
              <span
                aria-hidden
                className="h-2 w-2 rounded-full bg-accent"
                style={{ opacity: RING_OPACITY[i] }}
              />
              {label}
            </dt>
            <dd className="text-sm tabular-nums">
              {fmt(value, 0)}
              <span className="text-text-faint">
                {" "}/ {fmt(goal)}{unit && ` ${unit}`}
              </span>
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
