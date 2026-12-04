"use client";

import { RANGES, type RangeId } from "@/components/biometrics/ranges";

// Trends range control: one glass capsule of 44px pill targets. The selected
// range is a lit inner pill (fill + hairline), so state never rests on color
// alone; aria-pressed carries it for assistive tech.

export function RangePills({
  value,
  onChange,
}: {
  value: RangeId;
  onChange: (id: RangeId) => void;
}) {
  return (
    <div
      role="group"
      aria-label="Time range"
      className="glass flex w-full gap-1 p-1 [--glass-radius:9999px]"
    >
      {RANGES.map((r) => {
        const on = r.id === value;
        return (
          <button
            key={r.id}
            type="button"
            onClick={() => onChange(r.id)}
            aria-pressed={on}
            className={`h-11 min-w-11 flex-1 rounded-full font-mono text-label uppercase tracking-[0.08em] transition-[background-color,color,box-shadow] duration-[var(--dur-micro)] ease-out ${
              on
                ? "bg-white/[0.09] text-text shadow-[inset_0_1px_0_rgb(255_255_255_/_0.12),0_0_0_1px_rgb(255_255_255_/_0.06)]"
                : "text-text-muted hover:text-text active:bg-white/[0.04]"
            }`}
          >
            {r.label}
          </button>
        );
      })}
    </div>
  );
}
