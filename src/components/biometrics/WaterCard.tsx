"use client";

// Water is cumulative: logged in glasses through the day. Quick-add buttons
// send an `add` op; the server reads the day's running total and stores
// total + increment, so storage stays one clean point per day while the count
// climbs (resolveWriteValue). The displayed total comes straight from that row.

import { useState } from "react";
import { METRICS } from "@/lib/biometrics/types";
import { fmt } from "@/components/log/format";
import { LineChart } from "./LineChart";
import { useBiometricSeries, useLogBiometric, useTodayValue } from "./hooks";
import type { RangeId } from "./ranges";

const INCREMENTS = METRICS.water_ml.increments ?? [250, 500];

export function WaterCard({ range, date }: { range: RangeId; date: string }) {
  const series = useBiometricSeries("water_ml", range);
  const today = useTodayValue("water_ml", date);
  const log = useLogBiometric();
  const [custom, setCustom] = useState("");

  const total = today.data ?? 0;
  const points = series.data ?? [];

  function add(amount: number) {
    if (amount <= 0 || log.isPending) return;
    log.mutate({ date, type: "water_ml", value: amount, op: "add" });
  }

  const customNum = Number(custom);
  const customValid = custom !== "" && Number.isFinite(customNum) && customNum > 0;

  return (
    <section className="rounded-panel border border-edge bg-surface p-5">
      <header className="mb-3">
        <h2 className="font-mono text-label uppercase tracking-[0.18em] text-text-faint">Water</h2>
        <p className="mt-1 flex items-baseline gap-2">
          <span className="font-mono text-2xl font-semibold tabular-nums">{fmt(total)}</span>
          <span className="text-sm text-text-faint">ml today</span>
        </p>
      </header>

      <div className="mb-4 flex gap-2">
        {INCREMENTS.map((amt) => (
          <button
            key={amt}
            onClick={() => add(amt)}
            disabled={log.isPending}
            className="h-11 flex-1 rounded-control border border-edge bg-base text-sm tabular-nums text-accent transition-opacity active:bg-surface disabled:opacity-40"
          >
            +{amt}
          </button>
        ))}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!customValid) return;
            add(customNum);
            setCustom("");
          }}
          className="flex flex-1 gap-1"
        >
          <input
            inputMode="numeric"
            value={custom}
            onChange={(e) => setCustom(e.target.value)}
            placeholder="ml"
            aria-label="Custom water amount in ml"
            className="h-11 w-full min-w-0 rounded-control border border-edge bg-base px-2 text-sm tabular-nums outline-none focus:border-accent-dim"
          />
          <button
            type="submit"
            disabled={!customValid || log.isPending}
            className="h-11 rounded-control bg-accent px-3 text-sm font-medium text-base disabled:opacity-30"
          >
            +
          </button>
        </form>
      </div>

      {series.isError ? (
        <p className="py-8 text-center text-sm text-alert">Couldn&apos;t load.</p>
      ) : (
        <LineChart points={points} unit="ml" decimals={0} />
      )}
    </section>
  );
}
