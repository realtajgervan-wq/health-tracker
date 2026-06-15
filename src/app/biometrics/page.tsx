"use client";

// Phase 5 — biometrics & trends (SPEC.md §5). Weight is the headline (trend +
// goal line); sleep, water and body measurements follow. One range selector
// drives every chart. Logging targets today; the charts read history.

import { useState } from "react";
import { todayLocal } from "@/lib/date";
import { PageHeader, DashboardLink } from "@/components/ui/PageHeader";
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
    <main className="mx-auto w-full max-w-md flex-1 px-4 pb-16">
      <PageHeader label="Biometrics" right={<DashboardLink />}>
        <div className="flex justify-end">
          <RangeSelector value={range} onChange={setRange} />
        </div>
      </PageHeader>

      <div className="mt-4 space-y-4">
        <WeightCard range={range} date={date} />
        <WaterCard range={range} date={date} />
        <TrendCard type="sleep_h" range={range} date={date} title="Sleep" />
        <MeasurementsCard range={range} date={date} />
        <PhotosCard range={range} date={date} />
      </div>
    </main>
  );
}
