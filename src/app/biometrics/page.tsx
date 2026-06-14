"use client";

// Phase 5 — biometrics & trends (SPEC.md §5). Weight is the headline (trend +
// goal line); sleep, water and body measurements follow. One range selector
// drives every chart. Logging targets today; the charts read history.

import Link from "next/link";
import { useState } from "react";
import { todayLocal } from "@/lib/date";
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
      <header className="sticky top-0 z-10 -mx-4 bg-base/95 px-4 pb-3 pt-5 backdrop-blur">
        <div className="mb-3 flex items-baseline justify-between">
          <p className="text-xs uppercase tracking-[0.2em] text-text-faint">
            Biometrics
          </p>
          <Link href="/" className="text-sm text-accent">
            Dashboard →
          </Link>
        </div>
        <div className="flex justify-end">
          <RangeSelector value={range} onChange={setRange} />
        </div>
      </header>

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
