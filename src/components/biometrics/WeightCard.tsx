"use client";

// Headline card: the weight trend with its optional goal line, plus a weigh-in
// input and a target-weight editor. The goal line lives on the Goal row, so the
// editor reuses the goals PUT (useUpdateGoal); useGoal supplies the current
// target and the dashboard reads the same query.
//
// Guardrail (DESIGN-v2): weight is NEUTRAL data. The readout and the change
// are plain text colors, the change is a signed number over a span of days,
// and nothing here praises, warns or colors a direction.

import { useState } from "react";
import { ChevronRight, Scale } from "lucide-react";
import { dayLabel } from "@/lib/date";
import { fmt } from "@/components/log/format";
import { kgToLb, lbToKg } from "@/lib/weight";
import { useGoal } from "@/components/dashboard/hooks";
import { useUpdateGoal } from "@/components/goals/hooks";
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
import { LogValueForm } from "./LogValueForm";
import { changeLine } from "./format";
import { useBiometricSeries } from "./hooks";
import type { RangeId } from "./ranges";

export function WeightCard({ range, date }: { range: RangeId; date: string }) {
  const series = useBiometricSeries("weight", range);
  const goal = useGoal();
  // Stored values are kg; convert the whole series + goal line to lb so the
  // headline, change, chart axis and goal label all read in the same unit.
  const points = (series.data ?? []).map((p) => ({ ...p, value: kgToLb(p.value) }));
  const latest = points.at(-1) ?? null;
  const change = changeLine(points, "lb", 1);
  const targetLb = goal.data?.weightTargetKg != null ? kgToLb(goal.data.weightTargetKg) : null;

  return (
    <GlassCard as="section" aria-labelledby="weight-title">
      <CardHeader
        id="weight-title"
        title="Weight"
        icon={<Scale size={18} strokeWidth={ICON_STROKE} />}
        meta={latest ? dayLabel(latest.date) : undefined}
      />

      <p className="mt-4 flex items-baseline gap-2">
        <span className="num text-[2.5rem] font-light leading-none tracking-[-0.02em] text-text">
          {latest ? fmt(latest.value, 1) : "—"}
        </span>
        <MonoLabel>lb</MonoLabel>
      </p>
      <p className="num mt-2 min-h-[1.125rem] text-label text-text-muted">
        {series.isLoading ? " " : (change ?? (latest ? "One weigh-in in this range" : "No weigh-ins in this range"))}
      </p>

      <div className="mt-4">
        {series.isError ? (
          <ErrorNote className="justify-center py-8">Couldn&apos;t load weight. Check the connection and try again.</ErrorNote>
        ) : (
          // tone="neutral": a quiet dim line, a neutral dashed goal line, no
          // judgment coloring (weight guardrail).
          <LineChart points={points} goal={targetLb} unit="lb" decimals={1} tone="neutral" label="Weight" />
        )}
      </div>

      <div className="mt-5 space-y-3">
        <LogValueForm
          type="weight"
          date={date}
          unit="lb"
          placeholder="Today's weight"
          cta="Weigh in"
          toStorage={lbToKg}
        />
        <TargetEditor targetLb={targetLb} />
      </div>
    </GlassCard>
  );
}

function TargetEditor({ targetLb }: { targetLb: number | null }) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState("");
  const update = useUpdateGoal();

  if (!editing) {
    return (
      <button
        type="button"
        onClick={() => {
          setValue(targetLb != null ? String(Math.round(targetLb * 10) / 10) : "");
          setEditing(true);
        }}
        className="flex min-h-11 w-full items-center justify-between gap-3 rounded-control bg-white/[0.03] px-3.5 py-2 text-left shadow-[inset_0_0_0_1px_rgb(255_255_255/0.06)] transition-colors duration-[var(--dur-micro)] hover:bg-white/[0.05]"
      >
        <span className="text-body text-text-muted">Target weight</span>
        <span className="flex items-center gap-1.5 text-text">
          {targetLb != null ? (
            <span className="num text-body">
              {fmt(targetLb, 1)} <MonoLabel>lb</MonoLabel>
            </span>
          ) : (
            <span className="text-body">Set</span>
          )}
          <ChevronRight aria-hidden size={16} strokeWidth={ICON_STROKE} className="text-text-muted" />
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
    <div className="rounded-control bg-white/[0.03] p-3.5 shadow-[inset_0_0_0_1px_rgb(255_255_255/0.06)]">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <label htmlFor="target-weight" className="mb-2 block text-body text-text">
          Target weight
        </label>
        <div className="flex gap-2">
          <span className="relative min-w-0 flex-1">
            <input
              id="target-weight"
              inputMode="decimal"
              autoFocus
              value={value}
              onChange={(e) => setValue(e.target.value)}
              className={`${fieldClass} w-full pr-12`}
            />
            <MonoLabel className="pointer-events-none absolute inset-y-0 right-3.5 grid place-items-center">
              lb
            </MonoLabel>
          </span>
          <button type="submit" disabled={!valid || update.isPending} className={tonalClass}>
            {update.isPending ? "Saving…" : "Save"}
          </button>
        </div>
      </form>
      {update.isError && <ErrorNote className="mt-2">{update.error.message}</ErrorNote>}
      <div className="-mx-2 mt-1 flex justify-between">
        <button
          type="button"
          onClick={() => setEditing(false)}
          className="min-h-11 rounded-control px-2 text-sm text-text-muted hover:text-text"
        >
          Cancel
        </button>
        {targetLb != null && (
          <button
            type="button"
            onClick={clear}
            disabled={update.isPending}
            className="min-h-11 rounded-control px-2 text-sm text-text-muted hover:text-text disabled:opacity-40"
          >
            Clear target
          </button>
        )}
      </div>
    </div>
  );
}
