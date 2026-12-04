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
import { Button } from "@/components/ui/Button";
import { GlassCard } from "@/components/ui/Glass";
import { useUpdateGoal } from "./hooks";
import { CardHeader, CardNote, ErrorNote, MonoLabel, Segmented, fieldClass } from "./form";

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
    <GlassCard as="section" aria-labelledby="coach-title">
      <CardHeader id="coach-title" title="Coaching goal" />
      <CardNote className="mt-1.5">
        Sets the weekly macro suggestion in your Wrapped. General guidance, not
        medical advice.
      </CardNote>

      <Segmented
        label="Coaching goal"
        value={mode}
        options={MODES.map((m) => [m.id, m.label] as const)}
        onChange={setMode}
        className="mt-4"
      />
      <p className="mt-2.5 text-body text-text-muted">
        {MODES.find((m) => m.id === mode)?.blurb}
      </p>

      {meta && (
        <label className="mt-4 flex items-center justify-between gap-3 border-t border-white/[0.06] pt-4">
          <span className="text-body text-text">Target rate</span>
          <span className="flex items-center gap-2">
            <input
              type="number"
              inputMode="decimal"
              min={0}
              step={0.05}
              value={rate}
              onChange={(e) => setRate(e.target.value)}
              placeholder={String(meta.placeholder)}
              className={`${fieldClass} w-24 text-right`}
              aria-label={`Target rate in ${meta.unit}`}
            />
            <MonoLabel className="w-14">{meta.unit}</MonoLabel>
          </span>
        </label>
      )}

      {updateGoal.isError && (
        <ErrorNote className="mt-4">{updateGoal.error.message}</ErrorNote>
      )}
      <Button
        onClick={submit}
        disabled={!rateValid || !dirty || updateGoal.isPending}
        variant={dirty ? "primary" : "secondary"}
        className="mt-5 w-full"
      >
        {updateGoal.isPending
          ? "Saving…"
          : dirty
            ? "Save coaching goal"
            : "Coaching goal saved"}
      </Button>
    </GlassCard>
  );
}
