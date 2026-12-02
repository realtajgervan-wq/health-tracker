"use client";

import { useEffect } from "react";
import { Check } from "lucide-react";
import type { LogEntryDTO } from "@/lib/log/types";
import { dayLabel } from "@/lib/date";
import { useDeleteEntry } from "./hooks";
import { MEAL_WORD } from "./feedback";
import s from "./log.module.css";

// Quiet confirmation for one-tap adds (Recent chips, search adds, Log again)
// with an Undo that deletes the entry just created. Sits above the tab bar,
// auto-dismisses, never blocks the page.

const SHOW_MS = 5000;

export interface LoggedToast {
  /** Unique per toast (restarts the timer). */
  id: number;
  entry: LogEntryDTO;
}

export function UndoToast({
  toast,
  viewedDate,
  onDone,
}: {
  toast: LoggedToast;
  /** The day on screen. When the entry landed on another day (Log again from
   *  yesterday adds to today), the copy names that day. */
  viewedDate: string;
  onDone: () => void;
}) {
  const { entry } = toast;
  const remove = useDeleteEntry(entry.date);

  useEffect(() => {
    const t = setTimeout(onDone, SHOW_MS);
    return () => clearTimeout(t);
  }, [toast.id, onDone]);

  const when = dayLabel(entry.date);
  const meal = MEAL_WORD[entry.meal];
  const where =
    entry.date === viewedDate
      ? meal
      : when === "Today"
        ? `today's ${meal}`
        : when === "Yesterday"
          ? `yesterday's ${meal}`
          : `${meal}, ${when}`;

  return (
    <div role="status" aria-live="polite" className={`glass ${s.toast}`}>
      <Check aria-hidden size={18} strokeWidth={1.75} className="shrink-0 text-accent" />
      <p className="flex min-w-0 flex-1 text-sm">
        <span className="truncate text-text">Added {entry.food.name}</span>
        <span className="shrink-0 whitespace-pre text-text-muted"> to {where}</span>
      </p>
      <button
        type="button"
        onClick={() => remove.mutate(entry.id, { onSuccess: onDone })}
        disabled={remove.isPending}
        className="min-h-11 shrink-0 rounded-full px-4 text-sm font-medium text-accent transition-colors duration-[var(--dur-micro)] hover:text-accent-press active:bg-white/5 disabled:opacity-50"
      >
        {remove.isPending ? "Undoing…" : remove.isError ? "Retry undo" : "Undo"}
      </button>
    </div>
  );
}
