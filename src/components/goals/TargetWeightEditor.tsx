"use client";

// Target weight (the goal line on Body's chart and the end of the weight
// journey on Goals). Lives in Settings › Goal. Entered in lb, stored in kg on
// the Goal row through the goals PUT (useUpdateGoal). Neutral: a number you
// chose, never judged.

import { useState } from "react";
import { ChevronRight } from "lucide-react";
import { fmt } from "@/components/log/format";
import { lbToKg } from "@/lib/weight";
import { useUpdateGoal } from "./hooks";
import { ErrorNote, FieldLabel, ICON_STROKE, fieldClass, tonalClass } from "./form";
import s from "@/components/ui/screen.module.css";

export function TargetWeightEditor({ targetLb }: { targetLb: number | null }) {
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
        className={`${s.press} ${s.row} -mx-2 flex min-h-12 w-[calc(100%+1rem)] items-center justify-between gap-3 px-2 text-left`}
      >
        <span className="text-[16px] text-white">Target weight</span>
        <span className="flex items-center gap-1.5 text-white/70">
          {targetLb != null ? (
            <span className="num text-body">
              {fmt(targetLb, 1)} <FieldLabel>lb</FieldLabel>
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
    <div className="py-1">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <label htmlFor="target-weight" className="mb-2 block text-[16px] text-white">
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
            <FieldLabel className="pointer-events-none absolute inset-y-0 right-3.5 grid place-items-center">
              lb
            </FieldLabel>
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
