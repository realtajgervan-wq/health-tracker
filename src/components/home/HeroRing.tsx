"use client";

import { useId } from "react";
import { DAY_LOCK } from "@/lib/rewards/criteria";
import { fmt } from "@/components/log/format";
import { useCountUp } from "@/components/ui/useCountUp";
import {
  END,
  START,
  angleFor,
  arcPath,
  dash,
  overshootFraction,
  polar,
} from "./ringGeometry";
import { LockSweep, type RingGeometry } from "./DayLockedMoment";
import { DeltaChip, type DeltaChipData } from "./DeltaChip";
import s from "./today.module.css";

// The calorie hero (design-refs/ANALYSIS.md §5, obs. 18): a thin arc, large
// and calm, with one number in it. A 3px track, the completed
// part in near-white over a white-at-26% remainder (ref ~30%), one accent
// dot at its head; no bloom, no gradient, no
// disc. The full 270° sweep is the calorie target. The ring fills with an
// ease on load and the number counts up (both snap under reduced motion).
//
// Shown once: the consumed number, with "of 2,400 kcal" under it. What's left
// is said in words by the headline below, not as a third number.

const SIZE = 304;
const C = SIZE / 2;
const R = 138; // arc centerline radius
const T = 3; // arc thickness
const GEOMETRY: RingGeometry = { size: SIZE, cx: C, cy: C, r: R };
const TRACK = arcPath(C, C, R, START, END);
/** Calm fill: slower than a control, so it reads as a reveal. */
const FILL_MS = 1100;
/** The delta chip rises under "of 2,400 kcal". */
const CHIP_TOP = C + 62;
/** Scale dots just outside the arc at 0, 25, 50, 75 and 100%. */
const DOTS = [0, 0.25, 0.5, 0.75, 1].map((f) => polar(C, C, R + 12, angleFor(f)));
const OVER_PATH = arcPath(C, C, R + 9, START, END);

export interface HeroRingProps {
  /** Calories consumed today. */
  consumed: number;
  /** Calorie target: the full sweep. */
  target: number;
  /** Day locked: the arc and its head take the accent. */
  locked?: boolean;
  /** The Day-locked moment is playing: its id (restarts the parts), else null.
   *  A light sweep along the arc, then sparks from the target end. Static
   *  under reduced motion (CelebrationLayer still announces it). */
  lockMoment?: number | null;
  /** Quiet log feedback ("+38 g protein") rising under the readout. */
  chip?: DeltaChipData | null;
  className?: string;
}

export function HeroRing({
  consumed,
  target,
  locked = false,
  lockMoment = null,
  chip = null,
  className = "",
}: HeroRingProps) {
  const pct = target > 0 ? Math.max(consumed, 0) / target : 0;
  const over = pct > DAY_LOCK.kcalMaxPct;
  const inWindow = pct >= DAY_LOCK.kcalMinPct && !over;
  const left = Math.max(Math.round(target - consumed), 0);
  const overBy = Math.max(Math.round(consumed - target), 0);
  const status = over ? `${fmt(overBy)} over` : inWindow ? "on target" : `${fmt(left)} to go`;

  return (
    <div
      role="img"
      aria-label={`Calories: ${fmt(Math.round(consumed))} of ${fmt(target)} kcal, ${status}.${
        locked ? " Day locked." : ""
      }`}
      className={`${s.ring} ${className}`}
      style={{ width: SIZE, height: SIZE }}
    >
      <Dial pct={pct} over={over} locked={locked} />

      {/* The number stays put through the Day-locked moment: the headline
          right below already says "Day locked", so the ring doesn't repeat it. */}
      <div className={s.readout}>
        <Readout consumed={consumed} target={target} />
      </div>

      {(lockMoment !== null || chip) && (
        <div className="pointer-events-none absolute inset-0">
          {lockMoment !== null && <LockSweep key={lockMoment} geometry={GEOMETRY} fill={pct} />}
          {/* No chip during the moment: one thing at a time. */}
          {lockMoment === null && <DeltaChip chip={chip} top={CHIP_TOP} />}
        </div>
      )}
    </div>
  );
}

/** The SVG dial. Owns the arc's tween so only it re-renders per frame. */
function Dial({ pct, over, locked }: { pct: number; over: boolean; locked: boolean }) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const shown = useCountUp(pct, FILL_MS);
  const fill = Math.min(shown, 1);
  const lit = fill > 0.002;
  const overFrac = over ? overshootFraction(shown) : 0;
  const arc = locked ? "var(--color-accent)" : "rgb(255 255 255 / 0.92)";

  return (
    <svg width={SIZE} height={SIZE} viewBox={`0 0 ${SIZE} ${SIZE}`} aria-hidden>
      <defs>
        <radialGradient id={`halo-${uid}`}>
          <stop offset="0" stopColor="var(--color-accent)" stopOpacity="0.45" />
          <stop offset="1" stopColor="var(--color-accent)" stopOpacity="0" />
        </radialGradient>
      </defs>

      {DOTS.map((d, i) => (
        <circle key={i} cx={d.x} cy={d.y} r={1.25} fill="rgb(255 255 255 / 0.34)" />
      ))}

      <path d={TRACK} fill="none" stroke="rgb(255 255 255 / 0.26)" strokeWidth={T} strokeLinecap="round" />

      {lit && (
        <path
          d={TRACK}
          fill="none"
          stroke={arc}
          strokeWidth={T}
          strokeLinecap="round"
          pathLength={100}
          strokeDasharray={dash(fill)}
          style={{ transition: "stroke 700ms var(--ease-out)" }}
        />
      )}

      {/* Past the Day-locked ceiling: a quiet second lap just outside, stated
          as a fact (no warning colour). */}
      {overFrac > 0 && (
        <path
          d={OVER_PATH}
          fill="none"
          stroke="rgb(255 255 255 / 0.45)"
          strokeWidth={1.5}
          strokeLinecap="round"
          pathLength={100}
          strokeDasharray={dash(overFrac)}
        />
      )}

      {/* Head: one accent dot with a soft halo, rotated about the center. */}
      {lit && (
        <g className={s.head} style={{ transform: `rotate(${angleFor(fill)}deg)` }}>
          <circle cx={C} cy={C - R} r={13} fill={`url(#halo-${uid})`} />
          <circle cx={C} cy={C - R} r={5} fill="var(--color-accent)" />
          <circle cx={C} cy={C - R} r={2} fill="#ffffff" />
        </g>
      )}
    </svg>
  );
}

/** Center readout: consumed kcal counting up, and the target once. */
function Readout({ consumed, target }: { consumed: number; target: number }) {
  const shown = Math.round(useCountUp(Math.max(consumed, 0), FILL_MS));
  return (
    <>
      <span className={`num ${s.bigNumber}`}>{fmt(shown)}</span>
      <span className={`num ${s.bigLabel}`}>of {fmt(target)} kcal</span>
    </>
  );
}
