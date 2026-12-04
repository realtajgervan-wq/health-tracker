"use client";

// Water is cumulative: logged in glasses through the day. Quick-add buttons
// send an `add` op; the server reads the day's running total and stores
// total + increment, so storage stays one clean point per day while the count
// climbs (resolveWriteValue). The displayed total comes straight from that row.
//
// There is no water target in the data, so the soft sky bar measures today
// against the user's own average over the selected range (a personal
// baseline tick), never against an invented goal.

import { useState } from "react";
import { Droplet, Plus } from "lucide-react";
import { METRICS } from "@/lib/biometrics/types";
import { fmt } from "@/components/log/format";
import {
  CardHeader,
  ErrorNote,
  ICON_STROKE,
  MonoLabel,
  fieldClass,
  tonalClass,
} from "@/components/goals/form";
import { GlassCard } from "@/components/ui/Glass";
import { LineChart } from "./LineChart";
import { useBiometricSeries, useLogBiometric, useTodayValue } from "./hooks";
import type { RangeId } from "./ranges";

const INCREMENTS = METRICS.water_ml.increments ?? [250, 500];

const quickAddClass =
  "inline-flex min-h-11 flex-1 items-center justify-center gap-1 rounded-control bg-carbs/[0.08] text-sm font-medium text-carbs shadow-[inset_0_0_0_1px_rgb(110_184_255/0.22)] transition-[transform,background-color,opacity] duration-[var(--dur-micro)] ease-out hover:bg-carbs/[0.12] active:scale-[0.98] disabled:opacity-40 disabled:active:scale-100";

export function WaterCard({ range, date }: { range: RangeId; date: string }) {
  const series = useBiometricSeries("water_ml", range);
  const today = useTodayValue("water_ml", date);
  const log = useLogBiometric();
  const [custom, setCustom] = useState("");

  const total = today.data ?? 0;
  const points = series.data ?? [];

  // Personal baseline: the mean of past logged days in the range.
  const past = points.filter((p) => p.date !== date && p.value > 0);
  const avg = past.length > 0 ? past.reduce((s, p) => s + p.value, 0) / past.length : null;
  const scale = avg != null ? Math.max(avg * 1.25, total) : null;

  function add(amount: number, onSuccess?: () => void) {
    if (amount <= 0 || log.isPending) return;
    log.mutate({ date, type: "water_ml", value: amount, op: "add" }, { onSuccess });
  }

  const customNum = Number(custom);
  const customValid = custom !== "" && Number.isFinite(customNum) && customNum > 0;

  return (
    <GlassCard as="section" aria-labelledby="water-title">
      <CardHeader
        id="water-title"
        title="Water"
        icon={<Droplet size={18} strokeWidth={ICON_STROKE} />}
        meta="Today"
      />

      <p className="mt-4 flex items-baseline gap-2">
        <span className="num text-readout font-light text-text">{fmt(total)}</span>
        <MonoLabel>ml</MonoLabel>
      </p>

      {avg != null && scale != null && (
        <div className="mt-3">
          <div
            className="relative h-2 rounded-full bg-white/[0.06] shadow-[inset_0_1px_1px_rgb(0_0_0/0.3)]"
            role="img"
            aria-label={`${fmt(total)} ml today; your average is ${fmt(avg)} ml`}
          >
            {total > 0 && (
              <div
                className="absolute inset-y-0 left-0 rounded-full shadow-[0_0_12px_-2px_rgb(110_184_255/0.6)]"
                style={{
                  width: `${Math.min(total / scale, 1) * 100}%`,
                  background: "linear-gradient(90deg, rgb(110 184 255 / 0.55), var(--color-carbs) 70%, var(--color-accent))",
                }}
              />
            )}
            <span
              aria-hidden
              className="absolute -top-1 h-4 w-px bg-text/50"
              style={{ left: `${(avg / scale) * 100}%` }}
            />
          </div>
          <p className="num mt-2 text-label text-text-muted">
            Your average {fmt(Math.round(avg / 10) * 10)} ml a day
          </p>
        </div>
      )}

      <div className="mt-5 flex gap-2">
        {INCREMENTS.map((amt) => (
          <button
            key={amt}
            type="button"
            onClick={() => add(amt)}
            disabled={log.isPending}
            className={quickAddClass}
            aria-label={`Add ${amt} ml`}
          >
            <span className="num">+{fmt(amt)}</span>
            <MonoLabel className="text-carbs/80">ml</MonoLabel>
          </button>
        ))}
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!customValid) return;
          // Clear only once it's saved, so a failed request keeps the amount.
          add(customNum, () => setCustom(""));
        }}
        className="mt-2 flex gap-2"
      >
        <label className="relative min-w-0 flex-1">
          <input
            inputMode="numeric"
            value={custom}
            onChange={(e) => setCustom(e.target.value)}
            placeholder="Other amount"
            aria-label="Custom water amount in ml"
            className={`${fieldClass} w-full pr-12`}
          />
          <MonoLabel className="pointer-events-none absolute inset-y-0 right-3.5 grid place-items-center">
            ml
          </MonoLabel>
        </label>
        <button type="submit" disabled={!customValid || log.isPending} className={tonalClass}>
          <Plus aria-hidden size={16} strokeWidth={ICON_STROKE} />
          Add
        </button>
      </form>
      {log.isError && (
        <ErrorNote className="mt-2">Couldn&apos;t add that. Check the connection and try again.</ErrorNote>
      )}

      <div className="mt-5">
        {series.isError ? (
          <ErrorNote className="justify-center py-8">Couldn&apos;t load water history. Check the connection and try again.</ErrorNote>
        ) : (
          <LineChart points={points} unit="ml" decimals={0} hue="var(--color-carbs)" label="Water" />
        )}
      </div>
    </GlassCard>
  );
}
