"use client";

// Headline card: the weight trend with its optional goal line, plus a weigh-in
// input and a target-weight editor. The goal line lives on the Goal row, so the
// editor reuses the goals PUT (useUpdateGoal); useGoal supplies the current
// target and the dashboard reads the same query.

import { useState } from "react";
import { fmt } from "@/components/log/format";
import { useGoal } from "@/components/dashboard/hooks";
import { useUpdateGoal } from "@/components/goals/hooks";
import { LineChart } from "./LineChart";
import { LogValueForm } from "./LogValueForm";
import { useBiometricSeries } from "./hooks";
import type { RangeId } from "./ranges";

export function WeightCard({ range, date }: { range: RangeId; date: string }) {
  const series = useBiometricSeries("weight", range);
  const goal = useGoal();
  const points = series.data ?? [];
  const latest = points.at(-1) ?? null;
  const delta = points.length > 1 ? latest!.value - points[0].value : null;
  const target = goal.data?.weightTargetKg ?? null;

  return (
    <section className="rounded-panel border border-edge bg-surface p-5">
      <header className="mb-3">
        <h2 className="text-xs uppercase tracking-[0.2em] text-text-faint">
          Weight
        </h2>
        <p className="mt-1 flex items-baseline gap-2">
          <span className="text-4xl font-medium tabular-nums text-accent">
            {latest ? fmt(latest.value, 1) : "—"}
          </span>
          <span className="text-sm text-text-faint">kg</span>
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
        <p className="py-8 text-center text-sm text-warn">Couldn&apos;t load.</p>
      ) : (
        <LineChart points={points} goal={target} unit="kg" decimals={1} />
      )}

      <div className="mt-4 space-y-3">
        <LogValueForm type="weight" date={date} unit="kg" placeholder="Today's weight" cta="Weigh in" />
        <TargetEditor target={target} />
      </div>
    </section>
  );
}

function TargetEditor({ target }: { target: number | null }) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState("");
  const update = useUpdateGoal();

  if (!editing) {
    return (
      <button
        onClick={() => {
          setValue(target != null ? String(target) : "");
          setEditing(true);
        }}
        className="flex w-full items-center justify-between rounded-control border border-edge px-3 py-2 text-sm active:bg-base"
      >
        <span className="text-text-muted">Target weight</span>
        <span className="tabular-nums text-text">
          {target != null ? `${fmt(target, 1)} kg` : "Set →"}
        </span>
      </button>
    );
  }

  const num = Number(value);
  const valid = value !== "" && Number.isFinite(num) && num > 0;

  function save() {
    if (!valid || update.isPending) return;
    update.mutate(
      { weightTargetKg: num },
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
      <label className="mb-2 block text-xs text-text-muted">Target weight (kg)</label>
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
        {target != null && (
          <button onClick={clear} className="text-text-muted">
            Clear goal
          </button>
        )}
      </div>
    </div>
  );
}
