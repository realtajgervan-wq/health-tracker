"use client";

import { addDays, dayLabel } from "@/lib/date";

// Shared day stepper on a glass pill: ‹ prev · label + ISO date · next ›, with
// the whole label acting as a hidden native date picker. 44px round targets,
// tabular date. Used by the dashboard and the log.

export function DayNav({
  date,
  onChange,
}: {
  date: string;
  onChange: (date: string) => void;
}) {
  const arrow =
    "grid h-11 w-11 shrink-0 place-items-center rounded-full text-lg text-text-muted transition-[color,background-color] duration-[var(--dur-micro)] hover:text-text active:bg-white/5";

  return (
    <div className="glass flex items-center justify-between p-1 [--glass-radius:9999px]">
      <button
        type="button"
        onClick={() => onChange(addDays(date, -1))}
        aria-label="Previous day"
        className={arrow}
      >
        ‹
      </button>
      <label className="relative flex min-h-11 flex-1 flex-col items-center justify-center rounded-full text-center has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-accent">
        <span className="block text-body font-medium leading-tight tracking-tight text-text">
          {dayLabel(date)}
        </span>
        <span className="block font-mono text-micro leading-tight tracking-[0.08em] text-text-faint">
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
        type="button"
        onClick={() => onChange(addDays(date, 1))}
        aria-label="Next day"
        className={arrow}
      >
        ›
      </button>
    </div>
  );
}
