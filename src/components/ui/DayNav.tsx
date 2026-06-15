"use client";

import { addDays, dayLabel } from "@/lib/date";

// Shared day stepper: ‹ prev · label + ISO date · next ›, with the whole label
// acting as a hidden date picker. 44px touch targets, tabular mono date. Used by
// the dashboard and the log.

export function DayNav({
  date,
  onChange,
}: {
  date: string;
  onChange: (date: string) => void;
}) {
  const arrow =
    "grid h-11 w-11 place-items-center rounded-control border border-edge text-text-muted transition-colors hover:text-text active:bg-surface-raised";

  return (
    <div className="flex items-center justify-between">
      <button
        onClick={() => onChange(addDays(date, -1))}
        aria-label="Previous day"
        className={arrow}
      >
        ‹
      </button>
      <label className="relative text-center">
        <span className="block text-h2 font-medium tracking-tight">
          {dayLabel(date)}
        </span>
        <span className="block font-mono text-micro tabular-nums text-text-faint">
          {date}
        </span>
        <input
          type="date"
          value={date}
          onChange={(e) => e.target.value && onChange(e.target.value)}
          aria-label="Pick date"
          className="absolute inset-0 cursor-pointer opacity-0"
        />
      </label>
      <button
        onClick={() => onChange(addDays(date, 1))}
        aria-label="Next day"
        className={arrow}
      >
        ›
      </button>
    </div>
  );
}
