"use client";

import { useEffect, useRef, useState } from "react";
import { Trash2 } from "lucide-react";
import { addDays, todayLocal } from "@/lib/date";
import { scaleProfile } from "@/lib/food/scale";
import type { LogEntryDTO } from "@/lib/log/types";
import { useDeleteEntry, useUpdateEntry } from "./hooks";
import { fmt, NUM_FIELD } from "./format";
import { isFresh } from "./fresh";
import { prefersReducedMotion } from "@/components/motion/useReducedMotion";
import { LogAgainButton } from "./LogAgainButton";
import s from "./log.module.css";

// One logged food. Tap to expand: edit grams (recomputes) or delete. Entries
// from today or yesterday also get a one-tap "Log again" (to today). A row
// that was just added slides in once.

function canLogAgain(day: string): boolean {
  const today = todayLocal();
  return day === today || day === addDays(today, -1);
}

export function EntryRow({
  entry,
  date,
  onLogged,
}: {
  entry: LogEntryDTO;
  date: string;
  /** Called with the entry "Log again" created (e.g. to offer Undo). */
  onLogged?: (created: LogEntryDTO) => void;
}) {
  const [open, setOpen] = useState(false);
  const [grams, setGrams] = useState(String(entry.gramsConsumed));
  // Read once at mount: only rows that mount right after being added animate.
  const [slideIn] = useState(() => isFresh(entry.id));
  const rowRef = useRef<HTMLLIElement>(null);
  const update = useUpdateEntry(date);

  // Bring a just-added row into view (it may land below the fold or under the
  // tab bar); scroll margins keep it clear of the sticky header and toast.
  useEffect(() => {
    if (!slideIn) return;
    rowRef.current?.scrollIntoView({
      block: "nearest",
      behavior: prefersReducedMotion() ? "auto" : "smooth",
    });
  }, [slideIn]);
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
    <li
      ref={rowRef}
      className={`scroll-mb-40 scroll-mt-48 border-t border-line ${slideIn ? s.entryIn : ""}`}
    >
      <div className="flex items-center pr-1.5">
        <button
          type="button"
          onClick={() => {
            setGrams(String(entry.gramsConsumed));
            setOpen((o) => !o);
          }}
          aria-expanded={open}
          className="flex min-h-14 min-w-0 flex-1 items-center justify-between gap-3 py-3 pl-5 pr-2 text-left transition-colors duration-[var(--dur-micro)] active:bg-white/[0.03]"
        >
          <span className="min-w-0">
            <span className="block truncate text-body text-text">{entry.food.name}</span>
            <span className="num mt-0.5 block truncate text-label text-text-muted">
              {fmt(entry.gramsConsumed)} g
              {entry.food.brand && <span className="text-text-faint"> · {entry.food.brand}</span>}
            </span>
          </span>
          <span className="shrink-0 text-right">
            <span className="num block text-body text-text">
              {fmt(scaled.energy_kcal)}
              <span className="ml-1 font-mono text-micro uppercase tracking-[0.08em] text-text-faint">
                kcal
              </span>
            </span>
            <span className="num mt-0.5 block text-label text-text-muted">
              <span className="text-protein">P</span> {fmt(scaled.protein_g)}{" "}
              <span className="text-carbs">C</span> {fmt(scaled.carbs_g)}{" "}
              <span className="text-fat">F</span> {fmt(scaled.fat_g)}
            </span>
          </span>
        </button>
        {canLogAgain(entry.date) && <LogAgainButton entry={entry} onLogged={onLogged} />}
      </div>

      {open && (
        <div className="flex items-center gap-2 px-5 pb-4 pt-1">
          <input
            type="number"
            inputMode="decimal"
            min={1}
            value={grams}
            onChange={(e) => setGrams(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && save()}
            className={`w-24 ${NUM_FIELD}`}
            aria-label={`Grams of ${entry.food.name}`}
          />
          <span className="font-mono text-label uppercase tracking-[0.08em] text-text-muted">g</span>
          <div className="flex-1" />
          <button
            type="button"
            onClick={() => remove.mutate(entry.id)}
            disabled={busy}
            aria-label={`Delete ${entry.food.name}`}
            className="grid h-11 w-11 place-items-center rounded-full text-text-muted transition-colors duration-[var(--dur-micro)] hover:text-text active:bg-white/5 disabled:opacity-50"
          >
            <Trash2 aria-hidden size={18} strokeWidth={1.75} />
          </button>
          <button
            type="button"
            onClick={save}
            disabled={busy || !gramsValid}
            className="min-h-11 rounded-control bg-accent-faint px-5 text-sm font-medium text-accent transition-opacity disabled:opacity-50"
          >
            Save
          </button>
        </div>
      )}
      {(update.isError || remove.isError) && (
        <p className="px-5 pb-3 text-label text-warn">Couldn&apos;t save that change. Try again.</p>
      )}
    </li>
  );
}
