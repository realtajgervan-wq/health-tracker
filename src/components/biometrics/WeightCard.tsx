"use client";

// Headline card: the weight trend with its optional goal line, plus a weigh-in
// input and a target-weight editor. The goal line lives on the Goal row, so the
// editor reuses the goals PUT (useUpdateGoal); useGoal supplies the current
// target and the dashboard reads the same query.

import { useState } from "react";
import { fmt } from "@/components/log/format";
import { kgToLb, lbToKg } from "@/lib/weight";
import { useGoal } from "@/components/dashboard/hooks";
import { useUpdateGoal } from "@/components/goals/hooks";
import { LineChart } from "./LineChart";
import { LogValueForm } from "./LogValueForm";
import { useBiometricSeries } from "./hooks";
import type { RangeId } from "./ranges";

export function WeightCard({ range, date }: { range: RangeId; date: string }) {
  const series = useBiometricSeries("weight", range);
  const goal = useGoal();
  // Stored values are kg; convert the whole series + goal line to lb so the
  // headline, delta, chart axis and goal label all read in the same unit.
  const points = (series.data ?? []).map((p) => ({ ...p, value: kgToLb(p.value) }));
  const latest = points.at(-1) ?? null;
  const delta = points.length > 1 ? latest!.value - points[0].value : null;
  const targetLb = goal.data?.weightTargetKg != null ? kgToLb(goal.data.weightTargetKg) : null;

  return (
    <section className="rounded-panel border border-edge bg-surface p-5">
      <header className="mb-3">
        <h2 className="font-mono text-label uppercase tracking-[0.18em] text-text-faint">
          Weight
        </h2>
        <p className="mt-1 flex items-baseline gap-2">
          <span className="font-mono text-4xl font-semibold tabular-nums text-accent">
            {latest ? fmt(latest.value, 1) : "—"}
          </span>
          <span className="text-sm text-text-faint">lb</span>
          {delta != null && delta !== 0 && (
            <span
              className={`text-xs tabular-nums ${delta < 0 ? "text-accent" : "text-text-muted"}`}
            >
              {delta > 0 ? "+" : ""}
              {fmt(delta, 1)} over range
            </span>
          )}
        </p>
      </header>

      {series.isError ? (
        <p className="py-8 text-center text-sm text-alert">Couldn&apos;t load.</p>
      ) : (
        <LineChart points={points} goal={targetLb} unit="lb" decimals={1} />
      )}

      <div className="mt-4 space-y-3">
        <LogValueForm type="weight" date={date} unit="lb" placeholder="Today's weight" cta="Weigh in" toStorage={lbToKg} />
        <TargetEditor targetLb={targetLb} />
      </div>
    </section>
  );
}

function TargetEditor({ targetLb }: { targetLb: number | null }) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState("");
  const update = useUpdateGoal();

  if (!editing) {
    return (
      <button
        onClick={() => {
          setValue(targetLb != null ? String(Math.round(targetLb * 10) / 10) : "");
          setEditing(true);
        }}
        className="flex w-full items-center justify-between rounded-control border border-edge px-3 py-2 text-sm active:bg-base"
      >
        <span className="text-text-muted">Target weight</span>
        <span className="tabular-nums text-text">
          {targetLb != null ? `${fmt(targetLb, 1)} lb` : "Set →"}
        </span>
      </button>
    );
  }

  const num = Number(value);
  const valid = value !== "" && Number.isFinite(num) && num > 0;

  function save() {
    if (!valid || update.isPending) return;
    // Entered in lb; the goal line is stored canonically in kg.
    update.mutate(
      { weightTargetKg: lbToKg(num) },
      { onSuccess: () => setEditing(false) },
    );
  }

  function clear() {
    update.mutate(
      { weightTargetKg: null },
      { onSuccess: () => setEditing(false) },
    );
  }

  return (
    <div className="rounded-control border border-edge p-3">
      <label className="mb-2 block text-xs text-text-muted">Target weight (lb)</label>
      <div className="flex gap-2">
        <input
          inputMode="decimal"
          autoFocus
          value={value}
          onChange={(e) => setValue(e.target.value)}
          className="h-10 flex-1 rounded-control border border-edge bg-base px-3 text-sm tabular-nums outline-none focus:border-accent-dim"
        />
        <button
          onClick={save}
          disabled={!valid || update.isPending}
          className="h-10 rounded-control bg-accent px-4 text-sm font-medium text-base disabled:opacity-30"
        >
          Save
        </button>
      </div>
      <div className="mt-2 flex justify-between text-xs">
        <button onClick={() => setEditing(false)} className="text-text-faint">
          Cancel
        </button>
        {targetLb != null && (
          <button onClick={clear} className="text-text-muted">
            Clear goal
          </button>
        )}
      </div>
    </div>
  );
}
