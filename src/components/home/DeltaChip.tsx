"use client";

import type { CSSProperties } from "react";
import type { DeltaMetric } from "@/lib/home/delta";
import m from "./moments.module.css";

// The quiet log-feedback chip (DESIGN-v2 §Reward moments item 1): "+32 g
// protein" in the macro's hue (calories in accent) rises ~12px and fades over
// ~1.2s in the hero disc's lower band, under the readout. Not queued, no sound, never blocks taps.
// Keyed by id so each new chip restarts the animation.

// One accent on Today: every chip uses it.
const HUE: Record<DeltaMetric, string> = {
  kcal: "var(--color-accent)",
  protein: "var(--color-accent)",
  carbs: "var(--color-accent)",
  fat: "var(--color-accent)",
};

export interface DeltaChipData {
  id: number;
  metric: DeltaMetric;
  label: string;
}

export function DeltaChip({
  chip,
  top,
}: {
  chip: DeltaChipData | null;
  /** Vertical position (px) inside the positioned parent. */
  top: number;
}) {
  if (!chip) return null;
  return (
    <div aria-hidden className={m.chipSlot} style={{ top }}>
      <span
        key={chip.id}
        className={`num text-label font-medium ${m.chip}`}
        style={{ "--hue": HUE[chip.metric] } as CSSProperties}
      >
        {chip.label}
      </span>
    </div>
  );
}
