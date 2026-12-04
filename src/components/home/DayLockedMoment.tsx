"use client";

import { useReducedMotion } from "@/components/motion/useReducedMotion";
import { Particles } from "./Particles";
import { END, START, angleFor, arcPath, polar } from "./ringGeometry";
import m from "./moments.module.css";

// The Day-locked moment's parts on the hero (DESIGN-v2 §Reward moments item 3).
// HeroRing renders these while the active celebration is "day-locked":
//   - LockSweep (overlay): a light sweep runs the completed arc (700ms), then
//     ~12 sparks burst from the target tick (600ms).
//   - LockWord (center): "DAY LOCKED", mono and tracked, for --dur-moment
//     while the readout steps aside.
// The aura's indigo blend and the static glow ring come from `locked`, which
// is already true. Under reduced motion both render nothing, so the static
// locked state shows at once; CelebrationLayer still announces the message.

/** When the sparks leave the tick: as the sweep's dash arrives at the end. */
const BURST_DELAY_MS = 520;

export interface RingGeometry {
  /** Box size (px), and the dial's center and arc centerline radius. */
  size: number;
  cx: number;
  cy: number;
  r: number;
}

export function LockSweep({
  geometry: { size, cx, cy, r },
  fill,
}: {
  geometry: RingGeometry;
  /** Completed share of the sweep, 0..1 (clamped). */
  fill: number;
}) {
  const reduced = useReducedMotion();
  if (reduced) return null;

  const done = Math.min(Math.max(fill, 0.02), 1);
  const tick = polar(cx, cy, r, END);

  return (
    <>
      <svg
        aria-hidden
        className={m.sweepSvg}
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
      >
        <path
          className={m.sweep}
          d={arcPath(cx, cy, r, START, angleFor(done))}
          fill="none"
          stroke="#f2fffd"
          strokeOpacity={0.9}
          strokeWidth={5}
          strokeLinecap="round"
          pathLength={100}
          strokeDasharray="12 200"
        />
      </svg>
      <Particles
        x={tick.x}
        y={tick.y}
        count={12}
        direction={END}
        spread={180}
        distance={[24, 50]}
        durationMs={600}
        delayMs={BURST_DELAY_MS}
      />
    </>
  );
}

export function LockWord() {
  const reduced = useReducedMotion();
  if (reduced) return null;
  return (
    <span aria-hidden className={m.lockWord}>
      <span className="font-mono text-[15px] font-medium uppercase leading-none tracking-[0.28em] text-text">
        Day locked
      </span>
      <span className={m.lockRule} />
    </span>
  );
}
