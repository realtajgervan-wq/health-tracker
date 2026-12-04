"use client";

import { useEffect } from "react";
import { Check } from "lucide-react";
import type { LogEntryDTO } from "@/lib/log/types";
import { dayLabel } from "@/lib/date";
import { formatClock } from "@/lib/log/time";
import { useDeleteEntry } from "./hooks";
import s from "./log.module.css";

// Quiet confirmation above the tab bar, auto-dismissing, never blocking the
// page. For a new entry (Recent chips, search adds, quick add, Log again) it
// says when it landed and offers Undo, which deletes the entry just created.
// For moves and copies it's a plain note.

const SHOW_MS = 5000;

export type Toast =
  | { id: number; kind: "logged"; entry: LogEntryDTO }
  | { id: number; kind: "note"; text: string };

/** "at 8:15 am", or "yesterday at 8:15 am" when it's not the viewed day. */
export function whereWords(loggedAt: string, date: string, viewedDate: string): string {
  const at = `at ${formatClock(loggedAt)}`;
  if (date === viewedDate) return at;
  const when = dayLabel(date);
  return /^(Today|Yesterday|Tomorrow)$/.test(when) ? `${when.toLowerCase()} ${at}` : `${when} ${at}`;
}

export function UndoToast({
  toast,
  viewedDate,
  onDone,
}: {
  toast: Toast;
  /** The day on screen: the copy names the day only when it's another one. */
  viewedDate: string;
  onDone: () => void;
}) {
  useEffect(() => {
    const t = setTimeout(onDone, SHOW_MS);
    return () => clearTimeout(t);
  }, [toast.id, onDone]);

  return (
    <div role="status" aria-live="polite" className={`glass ${s.toast}`}>
      <Check aria-hidden size={18} strokeWidth={1.75} className="shrink-0 text-accent" />
      {toast.kind === "note" ? (
        <p className="min-h-11 flex-1 content-center pr-3 text-sm text-text">{toast.text}</p>
      ) : (
        <Logged entry={toast.entry} viewedDate={viewedDate} onDone={onDone} />
      )}
    </div>
  );
}

function Logged({
  entry,
  viewedDate,
  onDone,
}: {
  entry: LogEntryDTO;
  viewedDate: string;
  onDone: () => void;
}) {
  const remove = useDeleteEntry(entry.date);
  return (
    <>
      <p className="flex min-w-0 flex-1 text-sm">
        <span className="truncate text-text">Added {entry.food.name}</span>
        <span className="shrink-0 whitespace-pre text-text-muted">
          {" "}
          {whereWords(entry.loggedAt, entry.date, viewedDate)}
        </span>
      </p>
      <button
        type="button"
        onClick={() => remove.mutate(entry.id, { onSuccess: onDone })}
        disabled={remove.isPending}
        className="min-h-11 shrink-0 rounded-full px-4 text-sm font-medium text-accent transition-colors duration-[var(--dur-micro)] hover:text-accent-press active:bg-white/5 disabled:opacity-50"
      >
        {remove.isPending ? "Undoing…" : remove.isError ? "Retry undo" : "Undo"}
      </button>
    </>
  );
}
