"use client";

import { useEffect, useState, type ReactNode } from "react";

// The signature element (DESIGN.md §"the gauge"): a cockpit-style 270° dial.
// Open at the bottom — deliberately NOT a closed Whoop ring — with a thin track,
// a cyan fill that animates 0 → value, and tick marks that each map to a real
// threshold (quarter targets, RDA, a ceiling/UL line). The large tabular readout
// lives in the center via `children`, so callers own the over-target label flip.

const SWEEP = 270; // degrees of arc; 90° gap at the bottom
const START = -135; // start angle (top = 0, clockwise positive)

function polar(cx: number, cy: number, r: number, deg: number) {
  const a = ((deg - 90) * Math.PI) / 180;
  return { x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) };
}

function arc(cx: number, cy: number, r: number, a0: number, a1: number) {
  const s = polar(cx, cy, r, a0);
  const e = polar(cx, cy, r, a1);
  const large = Math.abs(a1 - a0) > 180 ? 1 : 0;
  return `M ${s.x} ${s.y} A ${r} ${r} 0 ${large} 1 ${e.x} ${e.y}`;
}

const STATE_COLOR = {
  normal: "var(--color-accent)",
  warn: "var(--color-warn)",
  alert: "var(--color-alert)",
  good: "var(--color-good)",
} as const;

export type GaugeState = keyof typeof STATE_COLOR;

/** A tick mark on the dial. `at` is a fraction of target (1 = the target line).
 *  Emphasized ticks (the target / ceiling) read brighter and slightly longer. */
export interface GaugeTick {
  at: number;
  emphasized?: boolean;
}

export function Gauge({
  value,
  target,
  size = 180,
  thickness = 10,
  ticks = [],
  state = "normal",
  children,
  ariaLabel,
}: {
  value: number;
  target: number;
  size?: number;
  thickness?: number;
  ticks?: GaugeTick[];
  state?: GaugeState;
  children?: ReactNode;
  ariaLabel?: string;
}) {
  // Start empty, fill in after mount so the arc animates 0 → value on load.
  // Under reduced motion the CSS transition is zeroed, so this snaps instantly.
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  const cx = size / 2;
  const cy = size / 2;
  const r = (size - thickness) / 2 - 3; // room for caps + ticks
  const f = target > 0 ? Math.min(value / target, 1) : 0;
  const shown = mounted ? f : 0;
  const track = arc(cx, cy, r, START, START + SWEEP);
  const color = STATE_COLOR[state];

  return (
    <div className="relative" style={{ width: size, height: size }}>
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        role="img"
        aria-label={ariaLabel}
      >
        <path
          d={track}
          fill="none"
          stroke="var(--color-accent-faint)"
          strokeWidth={thickness}
          strokeLinecap="round"
        />

        {ticks.map((tick, i) => {
          const deg = START + SWEEP * Math.min(Math.max(tick.at, 0), 1);
          const reach = thickness / 2 + (tick.emphasized ? 3 : 1.5);
          const p0 = polar(cx, cy, r - reach, deg);
          const p1 = polar(cx, cy, r + reach, deg);
          return (
            <line
              key={i}
              x1={p0.x}
              y1={p0.y}
              x2={p1.x}
              y2={p1.y}
              stroke={tick.emphasized ? "var(--color-text-muted)" : "var(--color-edge)"}
              strokeWidth={tick.emphasized ? 2 : 1.5}
              strokeLinecap="round"
            />
          );
        })}

        {shown > 0 && (
          <path
            className="gauge-fill"
            d={track}
            fill="none"
            stroke={color}
            strokeWidth={thickness}
            strokeLinecap="round"
            pathLength={100}
            strokeDasharray={`${shown * 100} 100`}
          />
        )}
      </svg>

      <div className="absolute inset-0 grid place-items-center text-center">
        {children}
      </div>
    </div>
  );
}
