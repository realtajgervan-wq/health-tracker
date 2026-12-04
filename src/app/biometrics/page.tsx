"use client";

// Body (the "Body" tab; route kept as /biometrics). Weight leads (trend + goal
// line), then water, sleep, body measurements and photos. One glass range
// pill drives every chart. Logging targets today; the charts read history.
// DESIGN-v2 guardrail: weight is neutral data, never praised or colored.

import { useState } from "react";
import { Moon } from "lucide-react";
import { todayLocal } from "@/lib/date";
import { PageHeader } from "@/components/ui/PageHeader";
import { ICON_STROKE } from "@/components/goals/form";
import { WeightCard } from "@/components/biometrics/WeightCard";
import { WaterCard } from "@/components/biometrics/WaterCard";
import { TrendCard } from "@/components/biometrics/TrendCard";
import { MeasurementsCard } from "@/components/biometrics/MeasurementsCard";
import { PhotosCard } from "@/components/biometrics/PhotosCard";
import { RangeSelector } from "@/components/biometrics/RangeSelector";
import type { RangeId } from "@/components/biometrics/ranges";

export default function BiometricsPage() {
  const [range, setRange] = useState<RangeId>("3M");
  const [date] = useState(todayLocal);

  return (
    <main className="mx-auto w-full max-w-md flex-1 px-4 pb-10">
      <PageHeader label="Body">
        <RangeSelector value={range} onChange={setRange} />
      </PageHeader>

      <div className="mt-3 space-y-4">
        <WeightCard range={range} date={date} />
        <WaterCard range={range} date={date} />
        <TrendCard
          type="sleep_h"
          range={range}
          date={date}
          title="Sleep"
          icon={<Moon size={18} strokeWidth={ICON_STROKE} />}
          stat="average"
          hue="var(--color-protein)"
        />
        <MeasurementsCard range={range} date={date} />
        <PhotosCard range={range} date={date} />
      </div>
    </main>
  );
}
