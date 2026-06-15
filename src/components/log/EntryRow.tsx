"use client";

import { useState } from "react";
import { scaleProfile } from "@/lib/food/scale";
import type { LogEntryDTO } from "@/lib/log/types";
import { useDeleteEntry, useUpdateEntry } from "./hooks";
import { fmt } from "./format";

// One logged food. Tap to expand: edit grams (recomputes) or delete.
export function EntryRow({ entry, date }: { entry: LogEntryDTO; date: string }) {
  const [open, setOpen] = useState(false);
  const [grams, setGrams] = useState(String(entry.gramsConsumed));
  const update = useUpdateEntry(date);
  const remove = useDeleteEntry(date);

  const scaled = scaleProfile(entry.food.per100g, entry.gramsConsumed);
  const parsedGrams = Number(grams);
  const gramsValid = Number.isFinite(parsedGrams) && parsedGrams > 0;
  const busy = update.isPending || remove.isPending;

  function save() {
    if (!gramsValid || parsedGrams === entry.gramsConsumed) {
      setOpen(false);
      return;
    }
    update.mutate(
      { id: entry.id, gramsConsumed: parsedGrams },
      { onSuccess: () => setOpen(false) },
    );
  }

  return (
    <div className="border-b border-edge">
      <button
        onClick={() => {
          setGrams(String(entry.gramsConsumed));
          setOpen((o) => !o);
        }}
        className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left active:bg-surface-raised"
      >
        <div className="min-w-0">
          <p className="truncate text-sm">{entry.food.name}</p>
          <p className="mt-0.5 font-mono text-xs tabular-nums text-text-faint">
            {fmt(entry.gramsConsumed)} g
            {entry.food.brand && ` · ${entry.food.brand}`}
          </p>
        </div>
        <div className="shrink-0 text-right">
          <p className="text-sm font-medium tabular-nums text-accent">
            {fmt(scaled.energy_kcal)}
          </p>
          <p className="mt-0.5 font-mono text-[11px] tabular-nums text-text-muted">
            P {fmt(scaled.protein_g, 1)} · C {fmt(scaled.carbs_g, 1)} · F{" "}
            {fmt(scaled.fat_g, 1)}
          </p>
        </div>
      </button>

      {open && (
        <div className="flex items-center gap-2 border-t border-edge bg-surface-raised px-4 py-3">
          <input
            type="number"
            inputMode="decimal"
            min={1}
            value={grams}
            onChange={(e) => setGrams(e.target.value)}
            className="w-24 rounded-control border border-edge bg-base px-3 py-2 text-sm tabular-nums outline-none focus:border-accent-dim"
            aria-label="Grams"
          />
          <span className="text-xs text-text-muted">g</span>
          <div className="flex-1" />
          <button
            onClick={() => remove.mutate(entry.id)}
            disabled={busy}
            className="rounded-control px-3 py-2 text-sm text-alert disabled:opacity-50"
          >
            Delete
          </button>
          <button
            onClick={save}
            disabled={busy || !gramsValid}
            className="rounded-control bg-accent-faint px-4 py-2 text-sm font-medium text-accent disabled:opacity-50"
          >
            Save
          </button>
        </div>
      )}
    </div>
  );
}
