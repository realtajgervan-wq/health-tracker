"use client";

// Body measurements share one card with a chip selector — keeps six metrics
// from sprawling into six full-height charts. The selected metric drives a
// standard TrendCard (chart + set-today input).

import { useState } from "react";
import {
  METRICS,
  VALUE_TYPES,
  type BiometricValueType,
} from "@/lib/biometrics/types";
import { TrendCard } from "./TrendCard";
import type { RangeId } from "./ranges";

const MEASUREMENT_TYPES = VALUE_TYPES.filter((t) => METRICS[t].measurement);

export function MeasurementsCard({ range, date }: { range: RangeId; date: string }) {
  const [selected, setSelected] = useState<BiometricValueType>("waist_cm");

  const chips = (
    <div className="flex flex-wrap justify-end gap-1">
      {MEASUREMENT_TYPES.map((t) => (
        <button
          key={t}
          onClick={() => setSelected(t)}
          aria-pressed={t === selected}
          className={`rounded-control px-2 py-1 text-xs transition-colors ${
            t === selected
              ? "bg-accent-faint text-accent"
              : "text-text-faint active:bg-base"
          }`}
        >
          {METRICS[t].label}
        </button>
      ))}
    </div>
  );

  return (
    <TrendCard
      key={selected}
      type={selected}
      range={range}
      date={date}
      title={METRICS[selected].label}
      headerRight={chips}
    />
  );
}
