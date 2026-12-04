"use client";

import { useEffect, useState } from "react";
import { Check, Repeat2 } from "lucide-react";
import { addDays, todayLocal } from "@/lib/date";
import type { LogEntryDTO } from "@/lib/log/types";
import { nowLocal } from "@/lib/log/time";
import { useAddEntry } from "./hooks";
import s from "./log.module.css";

// One-tap "Log again" (DESIGN-v2 §Faster logging): adds the same food, same
// grams, to TODAY at the current time. Standalone: it owns its mutation, so it can sit in
// any list (the /log day view, the Today timeline). Quiet success: the icon
// turns to a check for a moment and screen readers hear "Logged again"; the
// quiet feedback channel and log tick fire from useAddEntry.

const STROKE = 1.75;

/** "Log again" is offered for today's and yesterday's entries only. */
export function canLogAgain(day: string): boolean {
  const today = todayLocal();
  return day === today || day === addDays(today, -1);
}
const DONE_MS = 1600;

export function LogAgainButton({
  entry,
  onLogged,
  className = "",
}: {
  entry: LogEntryDTO;
  /** Optional: called with the NEW entry (e.g. to offer Undo). */
  onLogged?: (created: LogEntryDTO) => void;
  className?: string;
}) {
  const add = useAddEntry();
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (!done) return;
    const t = setTimeout(() => setDone(false), DONE_MS);
    return () => clearTimeout(t);
  }, [done]);

  function logAgain() {
    if (add.isPending) return;
    add.mutate(
      { foodId: entry.food.id, gramsConsumed: entry.gramsConsumed, loggedAt: nowLocal() },
      {
        onSuccess: (created) => {
          setDone(true);
          onLogged?.(created);
        },
      },
    );
  }

  const Icon = done ? Check : Repeat2;
  return (
    <button
      type="button"
      onClick={logAgain}
      disabled={add.isPending}
      aria-label={`Log ${entry.food.name} again`}
      title={add.isError ? "Couldn't log again. Tap to retry." : "Log again"}
      data-done={done || undefined}
      data-pending={add.isPending || undefined}
      className={`${s.again} ${className}`}
    >
      <Icon aria-hidden size={18} strokeWidth={STROKE} />
      <span className="sr-only" aria-live="polite">
        {done ? "Logged again" : ""}
      </span>
    </button>
  );
}
