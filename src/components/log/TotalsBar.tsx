"use client";

import type { NutrientProfile } from "@/lib/food/types";
import { fmt } from "./format";

// Running daily macro totals (kcal, protein, carbs, fat) — the §8
// instrument-panel strip at the top of the day view.
export function TotalsBar({ totals }: { totals: NutrientProfile }) {
  const cells = [
    { label: "kcal", value: fmt(totals.energy_kcal), accent: true },
    { label: "protein", value: `${fmt(totals.protein_g, 1)} g` },
    { label: "carbs", value: `${fmt(totals.carbs_g, 1)} g` },
    { label: "fat", value: `${fmt(totals.fat_g, 1)} g` },
  ];

  return (
    <dl className="grid grid-cols-4 gap-2">
      {cells.map(({ label, value, accent }) => (
        <div
          key={label}
          className="rounded-control border border-edge bg-surface py-2.5 text-center"
        >
          <dd
            className={`font-mono text-base font-semibold tabular-nums ${
              accent ? "text-accent" : "text-text"
            }`}
          >
            {value}
          </dd>
          <dt className="mt-0.5 font-mono text-micro uppercase tracking-[0.1em] text-text-muted">
            {label}
          </dt>
        </div>
      ))}
    </dl>
  );
}
