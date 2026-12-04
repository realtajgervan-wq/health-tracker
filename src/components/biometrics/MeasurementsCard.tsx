"use client";

// Body measurements share one card with a metric picker — keeps six metrics
// from sprawling into six full-height charts. The selected metric drives a
// standard TrendCard (chart + set-today input).

import { useState } from "react";
import { Ruler } from "lucide-react";
import { METRICS, type BiometricValueType } from "@/lib/biometrics/types";
import { ICON_STROKE, Segmented } from "@/components/goals/form";
import { TrendCard } from "./TrendCard";
import type { RangeId } from "./ranges";

// Surface only Arm + Chest for now; the other measurement types stay in the
// schema/METRICS, just unsurfaced. Widen this list to bring them back.
const MEASUREMENT_TYPES: BiometricValueType[] = ["arm_cm", "chest_cm"];

export function MeasurementsCard({ range, date }: { range: RangeId; date: string }) {
  const [selected, setSelected] = useState<BiometricValueType>("arm_cm");

  return (
    <TrendCard
      type={selected}
      range={range}
      date={date}
      title="Measurements"
      tone="neutral"
      icon={<Ruler size={18} strokeWidth={ICON_STROKE} />}
      controls={
        <Segmented
          label="Measurement"
          mode="pressed"
          value={selected}
          options={MEASUREMENT_TYPES.map((t) => [t, METRICS[t].label] as const)}
          onChange={setSelected}
        />
      }
    />
  );
}
