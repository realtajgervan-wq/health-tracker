"use client";

// Goal mode + target rate editor (SPEC §13 Part B). Sets the intent the adaptive
// macro coach reads in the Weekly Wrapped: cut / maintain / lean_bulk plus a rate
// (cut → %/week of bodyweight; lean_bulk → lb/week). The coach treats the rate as
// a request — it clamps anything aggressive to a healthy range and warns — so the
// only validation here is "a positive number". Saving never changes macro targets;
// it just records the goal the weekly suggestion is computed against.

import { useState } from "react";
import {
  DEFAULT_BULK_PCT_PER_WEEK,
  DEFAULT_CUT_PCT_PER_WEEK,
} from "@/lib/progress/coach";
import type { GoalMode } from "@/lib/goals/types";
import { useUpdateGoal } from "./hooks";

const MODES: Array<{ id: GoalMode; label: string; blurb: string }> = [
  { id: "cut", label: "Cut", blurb: "Lose fat at a steady rate" },
  { id: "maintain", label: "Maintain", blurb: "Hold your weight, recalibrated" },
  { id: "lean_bulk", label: "Lean bulk", blurb: "Gain slowly, stay lean" },
];

/** Each mode's rate unit + sensible default; maintain takes no rate. Both
 *  training modes use %bodyweight/week (cut and bulk are symmetric). */
function rateMeta(mode: GoalMode): { unit: string; placeholder: number } | null {
  if (mode === "cut") return { unit: "%/week", placeholder: DEFAULT_CUT_PCT_PER_WEEK };
  if (mode === "lean_bulk") return { unit: "%/week", placeholder: DEFAULT_BULK_PCT_PER_WEEK };
  return null;
}

const inputClass =
  "w-24 rounded-control border border-edge bg-surface px-2 py-1.5 text-right text-sm tabular-nums outline-none placeholder:text-text-faint focus:border-accent-dim";

export function GoalModeCard({
  mode: initialMode,
  targetRate,
}: {
  mode: GoalMode;
  targetRate: number | null;
}) {
  const [mode, setMode] = useState<GoalMode>(initialMode);
  const [rate, setRate] = useState(targetRate != null ? String(targetRate) : "");
  const updateGoal = useUpdateGoal();

  const meta = rateMeta(mode);
  const rateNum = rate === "" ? null : Number(rate);
  const rateValid =
    !meta || (rate === "" || (Number.isFinite(rateNum) && (rateNum as number) > 0));

  const dirty =
    mode !== initialMode ||
    (meta ? rateNum !== targetRate : false) ||
    (!meta && targetRate !== null);

  function submit() {
    if (!rateValid || updateGoal.isPending) return;
    // maintain carries no rate; otherwise fall back to the mode default.
    const nextRate = !meta ? null : rateNum ?? meta.placeholder;
    updateGoal.mutate({ mode, targetRate: nextRate });
  }

  return (
    <section className="rounded-panel border border-edge bg-surface p-5">
      <h2 className="font-mono text-label uppercase tracking-[0.18em] text-text-faint">
        Coaching goal
      </h2>
      <p className="mt-1 text-[11px] leading-relaxed text-text-faint">
        Sets the weekly macro suggestion in your Wrapped. General guidance, not
        medical advice.
      </p>

      <div className="mt-4 grid grid-cols-3 gap-2">
        {MODES.map((m) => (
          <button
            key={m.id}
            onClick={() => setMode(m.id)}
            className={`rounded-control border px-2 py-2.5 text-center active:scale-[0.98] ${
              mode === m.id
                ? "border-accent-dim bg-accent-faint text-accent"
                : "border-edge text-text-muted"
            }`}
          >
            <span className="block text-sm font-medium">{m.label}</span>
          </button>
        ))}
      </div>
      <p className="mt-2 text-xs text-text-muted">
        {MODES.find((m) => m.id === mode)?.blurb}
      </p>

      {meta && (
        <label className="mt-4 flex items-center justify-between gap-3">
          <span className="text-xs text-text-muted">Target rate</span>
          <span className="flex items-center gap-1.5">
            <input
              type="number"
              inputMode="decimal"
              min={0}
              step={0.05}
              value={rate}
              onChange={(e) => setRate(e.target.value)}
              placeholder={String(meta.placeholder)}
              className={inputClass}
              aria-label={`Target rate in ${meta.unit}`}
            />
            <span className="w-14 text-[11px] text-text-faint">{meta.unit}</span>
          </span>
        </label>
      )}

      {updateGoal.isError && (
        <p className="mt-3 text-xs text-alert">{updateGoal.error.message}</p>
      )}
      <button
        onClick={submit}
        disabled={!rateValid || !dirty || updateGoal.isPending}
        className="mt-4 w-full rounded-control bg-accent-faint py-3 text-sm font-medium text-accent transition-transform active:scale-[0.98] disabled:opacity-50 disabled:active:scale-100"
      >
        {updateGoal.isPending
          ? "Saving…"
          : dirty
            ? "Save coaching goal"
            : "Coaching goal saved"}
      </button>
    </section>
  );
}
