"use client";

import { RANGES, type RangeId } from "./ranges";

export function RangeSelector({
  value,
  onChange,
}: {
  value: RangeId;
  onChange: (id: RangeId) => void;
}) {
  return (
    <div className="flex gap-1" role="group" aria-label="Time range">
      {RANGES.map((r) => (
        <button
          key={r.id}
          onClick={() => onChange(r.id)}
          aria-pressed={r.id === value}
          className={`rounded-control px-2.5 py-1 font-mono text-xs tabular-nums transition-colors ${
            r.id === value
              ? "bg-accent-faint text-accent"
              : "text-text-faint hover:text-text-muted active:bg-surface"
          }`}
        >
          {r.label}
        </button>
      ))}
    </div>
  );
}
