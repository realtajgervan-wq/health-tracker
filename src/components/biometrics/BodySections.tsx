"use client";

// Body's sections, set on the scenery photo like Today (no cards):
//   - WeightHero: the latest weigh-in as one large calm number, the neutral
//     trend line under it (goal line dashed), the change in plain words.
//   - MetricRow: name, latest value and a quiet meta; tap to open its chart
//     in place. Logging happens in the shared LogSheet.
//   - WaterRow: today's glasses as pips, with a one-tap +250 ml.
//
// Guardrail (DESIGN-v2): body data is neutral. White and grey only, signed
// numbers over a span of days, nothing praised or warned.

import { useState } from "react";
import { ChevronRight, Plus } from "lucide-react";
import { METRICS, type BiometricValueType } from "@/lib/biometrics/types";
import { dayLabel } from "@/lib/date";
import { kgToLb } from "@/lib/weight";
import { fmt } from "@/components/log/format";
import { ErrorNote, ICON_STROKE } from "@/components/goals/form";
import { useCountUp } from "@/components/ui/useCountUp";
import { useGoal } from "@/components/dashboard/hooks";
import s from "@/components/ui/screen.module.css";
import { LineChart } from "./LineChart";
import { changeLine, daysBetween, overDays } from "./format";
import { useBiometricSeries, useLogBiometric, useTodayValue } from "./hooks";
import type { RangeId } from "./ranges";

const COUNT_MS = 1100;

/** One quiet round "+" used beside section titles and rows. */
export function AddButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className={`${s.press} grid h-11 w-11 shrink-0 place-items-center rounded-full`}
    >
      <span className="grid h-8 w-8 place-items-center rounded-full bg-white/[0.12] text-white">
        <Plus aria-hidden size={16} strokeWidth={2} />
      </span>
    </button>
  );
}

export function WeightHero({ range, onLog }: { range: RangeId; onLog: () => void }) {
  const series = useBiometricSeries("weight", range);
  const goal = useGoal();
  const points = (series.data ?? []).map((p) => ({ ...p, value: kgToLb(p.value) }));
  const latest = points.at(-1) ?? null;
  const shown = useCountUp(latest?.value ?? 0, COUNT_MS);
  const change = changeLine(points, "lb", 1);
  const targetLb = goal.data?.weightTargetKg != null ? kgToLb(goal.data.weightTargetKg) : null;

  return (
    <section aria-labelledby="weight-title" className="mt-10">
      <h2 id="weight-title" className="sr-only">
        Weight
      </h2>
      <div className="text-center">
        <p className={`num ${s.bigNumber}`}>
          {latest ? fmt(Math.abs(shown - latest.value) < 1e-6 ? latest.value : shown, 1) : "—"}
          <span className="ml-2 text-[20px] font-light tracking-normal text-white/60">lb</span>
        </p>
        <p className={`${s.bigLabel} mt-3`}>
          {series.isLoading
            ? " "
            : latest
              ? `Weight · ${dayLabel(latest.date)}`
              : "No weigh-ins in this range yet"}
        </p>
        <button
          type="button"
          onClick={onLog}
          className={`${s.press} mt-6 inline-flex min-h-11 items-center gap-2 rounded-full bg-white/[0.14] px-5 text-[15px] font-medium text-white shadow-[0_10px_30px_-12px_rgb(0_0_0/0.6)] hover:bg-white/[0.2]`}
        >
          <Plus aria-hidden size={16} strokeWidth={2} />
          Weigh in
        </button>
      </div>

      <div className="mt-10">
        {series.isError ? (
          <ErrorNote className="justify-center py-8">Couldn&apos;t load weight. Check the connection and try again.</ErrorNote>
        ) : (
          <LineChart points={points} goal={targetLb} unit="lb" decimals={1} tone="neutral" label="Weight" height={140} />
        )}
        <p className="num mt-3 text-[13px] text-white/50">
          {change ?? (latest ? "One weigh-in in this range" : " ")}
          {targetLb != null && <span className="text-white/35"> · target {fmt(targetLb, 1)} lb</span>}
        </p>
      </div>
    </section>
  );
}

export function MetricRow({
  type,
  range,
  stat = "change",
  onLog,
}: {
  type: BiometricValueType;
  range: RangeId;
  /** "average" for night-to-night metrics (sleep); "change" otherwise. */
  stat?: "change" | "average";
  onLog: () => void;
}) {
  const meta = METRICS[type];
  const series = useBiometricSeries(type, range);
  const [open, setOpen] = useState(false);
  const points = series.data ?? [];
  const latest = points.at(-1) ?? null;
  const panelId = `metric-${type}`;

  let summary: string | null = null;
  if (stat === "average" && points.length > 1) {
    const avg = points.reduce((sum, p) => sum + p.value, 0) / points.length;
    summary = `Average ${fmt(avg, meta.decimals)} ${meta.unit} ${overDays(daysBetween(points[0].date, latest!.date) + 1)}`;
  } else {
    summary = changeLine(points, meta.unit, meta.decimals);
  }

  return (
    <div>
      <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          aria-controls={panelId}
          className={`${s.press} ${s.row} -ml-2 flex min-h-16 min-w-0 flex-1 items-center gap-3 px-2 py-2 text-left`}
        >
          <span className="min-w-0 flex-1">
            <span className="block text-[16px] text-white">{meta.label}</span>
            <span className="num block truncate text-[13px] text-white/50">
              {series.isLoading ? " " : latest ? (summary ?? dayLabel(latest.date)) : "Nothing logged in this range"}
            </span>
          </span>
          <span className="num shrink-0 text-[20px] font-light text-white">
            {latest ? fmt(latest.value, meta.decimals) : "—"}
            <span className="ml-1 text-[13px] text-white/50">{meta.unit}</span>
          </span>
          <ChevronRight
            aria-hidden
            size={16}
            strokeWidth={ICON_STROKE}
            className={`${s.chevron} shrink-0 text-white/40`}
            data-open={open}
          />
        </button>
        <AddButton label={`Log ${meta.label.toLowerCase()}`} onClick={onLog} />
      </div>
      <div id={panelId} className={s.reveal} data-open={open} inert={!open}>
        <div>
          <div className="pt-2 pb-4">
            {series.isError ? (
              <ErrorNote className="justify-center py-6">Couldn&apos;t load. Check the connection and try again.</ErrorNote>
            ) : points.length > 0 ? (
              <LineChart points={points} unit={meta.unit} decimals={meta.decimals} tone="neutral" label={meta.label} height={120} />
            ) : (
              <p className="py-4 text-center text-[13px] text-white/45">Log one to start the line.</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

/** A glass of water for the pips. */
const GLASS_ML = 250;
const PIPS = 8;

export function WaterRow({ date, range, onLog }: { date: string; range: RangeId; onLog: () => void }) {
  const today = useTodayValue("water_ml", date);
  const series = useBiometricSeries("water_ml", range);
  const log = useLogBiometric();
  const total = today.data ?? 0;
  const glasses = Math.floor(total / GLASS_ML);
  const past = (series.data ?? []).filter((p) => p.date !== date && p.value > 0);
  const avg = past.length > 0 ? past.reduce((sum, p) => sum + p.value, 0) / past.length : null;

  return (
    <div className="flex items-center gap-1">
      <button
        type="button"
        onClick={onLog}
        className={`${s.press} ${s.row} -ml-2 flex min-h-16 min-w-0 flex-1 items-center gap-3 px-2 py-2 text-left`}
        aria-label={`Water: ${fmt(total)} ml today. Log water`}
      >
        <span className="min-w-0 flex-1">
          <span className="block text-[16px] text-white">Water</span>
          <span aria-hidden className="mt-1.5 flex gap-1.5">
            {Array.from({ length: PIPS }, (_, i) => (
              <span
                key={i}
                className={`h-2 w-2 rounded-full transition-colors duration-300 motion-reduce:transition-none ${
                  i < glasses ? "bg-white/85" : "bg-white/[0.16]"
                }`}
              />
            ))}
          </span>
        </span>
        <span className="num shrink-0 text-right">
          <span className="block text-[20px] font-light leading-tight text-white">
            {fmt(total)}
            <span className="ml-1 text-[13px] text-white/50">ml</span>
          </span>
          {avg != null && (
            <span className="block text-[12px] text-white/40">avg {fmt(Math.round(avg / 10) * 10)}</span>
          )}
        </span>
      </button>
      <AddButton
        label={`Add ${GLASS_ML} ml of water`}
        onClick={() => {
          if (!log.isPending) log.mutate({ date, type: "water_ml", value: GLASS_ML, op: "add" });
        }}
      />
    </div>
  );
}
