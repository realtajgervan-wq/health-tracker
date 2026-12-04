"use client";

// Body (the "Body" tab; route kept as /biometrics), rebuilt in Today's style:
// type on the scenery photo, no stacked cards. Weight leads as one calm
// number with its neutral trend line; then the day's water, sleep and
// measurements as quiet rows that open their charts in place; then photos.
// All logging goes through one bottom sheet (LogSheet), so the screen reads
// as a view rather than a form. One range control drives every chart.
// DESIGN-v2 guardrail: body data is neutral, never praised or coloured.

import { useState } from "react";
import { todayLocal } from "@/lib/date";
import type { BiometricValueType } from "@/lib/biometrics/types";
import { PageHeader } from "@/components/ui/PageHeader";
import { ProfileButton } from "@/components/nav/ProfileButton";
import { RangePills } from "@/components/progress/RangePills";
import { MetricRow, WaterRow, WeightHero } from "@/components/biometrics/BodySections";
import { LogSheet } from "@/components/biometrics/LogSheet";
import { PhotosCard } from "@/components/biometrics/PhotosCard";
import { rangeWindow, spanText, type RangeId } from "@/components/biometrics/ranges";
import s from "@/components/ui/screen.module.css";

// Surfaced measurements; the rest stay in METRICS, unsurfaced.
const MEASUREMENTS: BiometricValueType[] = ["arm_cm", "chest_cm"];

export default function BiometricsPage() {
  const [range, setRange] = useState<RangeId>("3M");
  const [date] = useState(todayLocal);
  const [logging, setLogging] = useState<BiometricValueType | null>(null);
  const { from, to } = rangeWindow(range);

  return (
    <main className="mx-auto w-full max-w-md flex-1 px-5 pb-10">
      <PageHeader
        label="Body"
        meta={range === "all" ? "Everything you've logged" : spanText(from, to)}
        right={<ProfileButton className="-mr-1.5" />}
      >
        <RangePills value={range} onChange={setRange} />
      </PageHeader>

      <WeightHero range={range} onLog={() => setLogging("weight")} />

      <section aria-labelledby="daily-title" className="mt-14">
        <h2 id="daily-title" className={s.sectionTitle}>
          Day to day
        </h2>
        <div className={`mt-2 ${s.divided}`}>
          <WaterRow date={date} range={range} onLog={() => setLogging("water_ml")} />
          <MetricRow type="sleep_h" range={range} stat="average" onLog={() => setLogging("sleep_h")} />
        </div>
      </section>

      <section aria-labelledby="measure-title" className="mt-12">
        <h2 id="measure-title" className={s.sectionTitle}>
          Measurements
        </h2>
        <div className={`mt-2 ${s.divided}`}>
          {MEASUREMENTS.map((t) => (
            <MetricRow key={t} type={t} range={range} onLog={() => setLogging(t)} />
          ))}
        </div>
      </section>

      <div className={`${s.flat} mt-12`}>
        <PhotosCard range={range} date={date} />
      </div>

      <LogSheet type={logging} date={date} onClose={() => setLogging(null)} />
    </main>
  );
}
