"use client";

import { useId, type ReactNode } from "react";
import { DAY_LOCK } from "@/lib/rewards/criteria";
import { fmt } from "@/components/log/format";
import { ARC_MS, READOUT_MS, useCountUp } from "@/components/ui/useCountUp";
import {
  END,
  START,
  angleFor,
  arcPath,
  dash,
  mixHex,
  overshootFraction,
  segments,
  tick,
} from "./ringGeometry";
import { LockSweep, LockWord, type RingGeometry } from "./DayLockedMoment";
import { DeltaChip, type DeltaChipData } from "./DeltaChip";
import s from "./home.module.css";
import m from "./moments.module.css";

// The calorie hero (DESIGN-v2 §Home screen graphics, item 3; PLAN §2
// Techniques). A 270° dial open at the bottom, built as layers:
//   groove track → faux bloom (3 wide low-alpha strokes) → gradient arc →
//   comet → ticks → overshoot arc → frosted disc + readout.
// The angular gradient is three 90° linearGradient segments under one
// round-capped <mask>; the mask's dasharray is the fill. No SVG filters.
// The full sweep is the calorie target.

const SIZE = 280;
const T = 16; // arc thickness
const C = SIZE / 2;
const R = 116; // arc centerline radius
const DISC = 2 * (R - T / 2 - 12); // frosted disc diameter
const MOUTH_TOP = C + R * 0.8 + 4; // "558 to go" row
/** The delta chip rises in the disc's lower band, under "of 2,400": the
 *  number that changed sits right above it, and the mouth-to-pills gap is too
 *  tight to hold a chip without touching "to go" or the pills. */
const CHIP_TOP = C + 64;
const GEOMETRY: RingGeometry = { size: SIZE, cx: C, cy: C, r: R };

const DEEP = "#0e8c86"; // deep teal at the start of the sweep
const BRIGHT = "#5ffbf1"; // bright aqua at the end

/** Faux bloom: wider low-alpha copies of the arc, widest and faintest first.
 *  PLAN's three strokes (1.6× .20 / 2.4× .10 / 3.4× .05) are split into eight
 *  finer steps (k 1.35 → 3.8, alpha .07 → .015) with the same reach and a
 *  similar summed alpha, because fewer steps read as visible bands at 3x. */
const BLOOM = Array.from({ length: 8 }, (_, i) => ({
  k: Math.round((3.8 - i * 0.35) * 100) / 100,
  a: Math.round((0.015 + i * ((0.07 - 0.015) / 7)) * 1000) / 1000,
}));
const PAINT_W = T * 3.8 + 4;

const TRACK = arcPath(C, C, R, START, END);
// Paint extends past both ends so the mask's round caps have color under them.
const SEGS = segments(C, C, R, 3, { overlap: 0.6, capOverhang: 14 });
const SEG_PATHS = SEGS.map((g) => arcPath(C, C, R, g.a0, g.a1));
// Ease the ramp so most of the sweep sits in the luminous upper half.
const stop = (t: number) => mixHex(DEEP, BRIGHT, Math.pow(t, 0.8));

const R_OUT = R + T / 2; // outer edge of the arc
// Ticks are engraved notches: a dark cut across the band (painted over the
// fill) plus a light mark just outside it. The target notch is the finish
// line at the end cap; the Day-locked floor is a quieter, unlabeled notch.
const R_IN = R - T / 2; // inner edge of the arc
const NOTCH_TARGET = tick(C, C, 1, R_IN + 2, R_OUT);
const MARK_TARGET = tick(C, C, 1, R_OUT + 1, R_OUT + 6);
const NOTCH_FLOOR = tick(C, C, DAY_LOCK.kcalMinPct, R_IN + 2, R_OUT);
const MARK_FLOOR = tick(C, C, DAY_LOCK.kcalMinPct, R_OUT + 1, R_OUT + 3.5);
const R_OVER = R_OUT + 7; // overshoot arc rides just outside the main arc
const R_LOCK = R_OUT + 17; // locked glow ring
const OVER_PATH = arcPath(C, C, R_OVER, START, END);

export interface HeroRingProps {
  /** Calories consumed today. */
  consumed: number;
  /** Calorie target: the full sweep. */
  target: number;
  /** Day locked: a thin soft glow ring around the hero (slice 5 sets this). */
  locked?: boolean;
  /** Replaces the center readout (e.g. a "DAY LOCKED" moment in slice 5). */
  center?: ReactNode;
  /** A pointer-events:none layer over the whole ring (particles, sweeps). */
  overlay?: ReactNode;
  /** The Day-locked moment is playing: its id (restarts the parts), else null.
   *  Sweep along the arc, sparks from the target tick, and "DAY LOCKED" in
   *  the center while the readout steps aside. Static under reduced motion. */
  lockMoment?: number | null;
  /** Quiet log feedback ("+32 g protein") rising under the readout. */
  chip?: DeltaChipData | null;
  className?: string;
}

export function HeroRing({
  consumed,
  target,
  locked = false,
  center,
  overlay,
  lockMoment = null,
  chip = null,
  className = "",
}: HeroRingProps) {
  const pct = target > 0 ? Math.max(consumed, 0) / target : 0;
  const over = pct > DAY_LOCK.kcalMaxPct;
  const inWindow = pct >= DAY_LOCK.kcalMinPct && !over;
  const left = Math.max(Math.round(target - consumed), 0);
  const overBy = Math.max(Math.round(consumed - target), 0);

  const status = over
    ? `over by ${fmt(overBy)} kcal`
    : inWindow
      ? "on target"
      : `${fmt(left)} to go`;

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

      <div className={`glass-blur ${s.disc}`} style={{ width: DISC, height: DISC }}>
        {center ?? (
          // The readout stays mounted through the moment (a remount would
          // restart its count-up from 0); it only steps aside, by opacity.
          <div className={m.readoutSlot} data-moment={lockMoment !== null}>
            <Readout consumed={consumed} target={target} />
          </div>
        )}
        {lockMoment !== null && <LockWord key={lockMoment} />}
      </div>

      <div className={s.mouth} style={{ top: MOUTH_TOP }}>
        <Mouth over={over} inWindow={inWindow} left={left} overBy={overBy} />
      </div>

      {(overlay || lockMoment !== null || chip) && (
        <div className={s.overlay}>
          {lockMoment !== null && <LockSweep key={lockMoment} geometry={GEOMETRY} fill={pct} />}
          {/* The lock word owns that spot during the moment. */}
          {lockMoment === null && <DeltaChip chip={chip} top={CHIP_TOP} />}
          {overlay}
        </div>
      )}
    </div>
  );
}

/** The SVG dial. Owns the arc's count-up so only it re-renders per frame. */
function Dial({ pct, over, locked }: { pct: number; over: boolean; locked: boolean }) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const id = (name: string) => `hr-${uid}-${name}`;

  // 0 → value on first paint, tweened on change, snapped under reduced motion.
  const shown = useCountUp(pct, ARC_MS);
  const fill = Math.min(shown, 1);
  const fillDash = dash(fill);
  const lit = fill > 0.002;
  const overFrac = over ? overshootFraction(shown) : 0;

  return (
    <svg width={SIZE} height={SIZE} viewBox={`0 0 ${SIZE} ${SIZE}`} aria-hidden>
      <defs>
        {SEGS.map((g, i) => (
          <linearGradient
            key={i}
            id={id(`seg${i}`)}
            gradientUnits="userSpaceOnUse"
            x1={g.from.x}
            y1={g.from.y}
            x2={g.to.x}
            y2={g.to.y}
          >
            <stop offset="0" stopColor={stop(g.t0)} />
            <stop offset="1" stopColor={stop(g.t1)} />
          </linearGradient>
        ))}

        {/* The angular-gradient paint, wide enough for the widest bloom. */}
        <g id={id("paint")}>
          {SEG_PATHS.map((d, i) => (
            <path key={i} d={d} fill="none" stroke={`url(#${id(`seg${i}`)})`} strokeWidth={PAINT_W} />
          ))}
        </g>

        {/* One round-capped mask per stroke width, all on the same progress. */}
        {/* m0 = the arc itself; m1..m8 = the bloom widths. */}
        {[1, ...BLOOM.map((b) => b.k)].map((k, i) => (
          <mask
            key={i}
            id={id(`m${i}`)}
            maskUnits="userSpaceOnUse"
            x={-SIZE}
            y={-SIZE}
            width={SIZE * 3}
            height={SIZE * 3}
          >
            <path
              d={TRACK}
              fill="none"
              stroke="#fff"
              strokeWidth={T * k}
              strokeLinecap="round"
              pathLength={100}
              strokeDasharray={fillDash}
            />
          </mask>
        ))}

        <radialGradient id={id("comet")}>
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="0.28" stopColor="#e9fffd" />
          <stop offset="0.55" stopColor={BRIGHT} stopOpacity="0.75" />
          <stop offset="1" stopColor={BRIGHT} stopOpacity="0" />
        </radialGradient>
        <radialGradient id={id("halo")}>
          <stop offset="0" stopColor={BRIGHT} stopOpacity="0.35" />
          <stop offset="1" stopColor={BRIGHT} stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* Locked: a thin soft glow ring around the whole hero. */}
      <g className={s.fade} style={{ opacity: locked ? 1 : 0 }}>
        <circle cx={C} cy={C} r={R_LOCK} fill="none" stroke="var(--color-indigo)" strokeOpacity={0.08} strokeWidth={9} />
        <circle cx={C} cy={C} r={R_LOCK} fill="none" stroke="var(--color-protein)" strokeOpacity={0.32} strokeWidth={1} />
      </g>

      {/* Groove: a lit outer rim, the dark channel, a faint lift inside it. */}
      <path d={TRACK} fill="none" stroke="rgb(255 255 255 / 0.07)" strokeWidth={T + 2} strokeLinecap="round" />
      <path d={TRACK} fill="none" stroke="rgb(3 5 9 / 0.85)" strokeWidth={T} strokeLinecap="round" />
      <path d={TRACK} fill="none" stroke="rgb(255 255 255 / 0.045)" strokeWidth={T - 6} strokeLinecap="round" />
      <path
        d={arcPath(C, C, R - T / 2 + 1, START, END)}
        fill="none"
        stroke="rgb(0 0 0 / 0.5)"
        strokeWidth={1.5}
      />

      {lit && (
        <>
          {/* Faux bloom: no filter, just wider low-alpha copies. */}
          {BLOOM.map((b, i) => (
            <use key={i} href={`#${id("paint")}`} mask={`url(#${id(`m${i + 1}`)})`} opacity={b.a} />
          ))}
          <use href={`#${id("paint")}`} mask={`url(#${id("m0")})`} />
          {/* A whisper of white along the arc's top edge: light on the glass. */}
          <path
            d={arcPath(C, C, R + T / 2 - 2.5, START, END)}
            fill="none"
            stroke="rgb(255 255 255 / 0.22)"
            strokeWidth={1}
            mask={`url(#${id("m0")})`}
          />
        </>
      )}

      {/* Ticks: the target line (end of the sweep) and the Day-locked floor. */}
      <line {...NOTCH_FLOOR} stroke="rgb(3 5 9 / 0.35)" strokeWidth={1.5} />
      <line {...MARK_FLOOR} stroke="rgb(255 255 255 / 0.3)" strokeWidth={1.5} strokeLinecap="round" />
      <line {...NOTCH_TARGET} stroke="rgb(3 5 9 / 0.55)" strokeWidth={2} />
      <line {...MARK_TARGET} stroke="var(--color-text-muted)" strokeWidth={2} strokeLinecap="round" />

      {/* Overshoot past the ceiling: a thin amber lap outside the arc. */}
      {overFrac > 0 && (
        <g>
          <path
            d={OVER_PATH}
            fill="none"
            stroke="var(--color-warn)"
            strokeOpacity={0.14}
            strokeWidth={8}
            strokeLinecap="round"
            pathLength={100}
            strokeDasharray={dash(overFrac)}
          />
          <path
            d={OVER_PATH}
            fill="none"
            stroke="var(--color-warn)"
            strokeWidth={2.5}
            strokeLinecap="round"
            pathLength={100}
            strokeDasharray={dash(overFrac)}
          />
        </g>
      )}

      {/* Comet: rotated about the center (a transform, not a path recompute). */}
      {lit && (
        <g className={s.comet} style={{ transform: `rotate(${angleFor(fill)}deg)` }}>
          <circle cx={C} cy={C - R} r={T * 2} fill={`url(#${id("halo")})`} />
          <circle cx={C} cy={C - R} r={T * 0.95} fill={`url(#${id("comet")})`} />
          <circle cx={C} cy={C - R} r={2.4} fill="#ffffff" />
        </g>
      )}
    </svg>
  );
}

/** Center readout: consumed kcal counting up (its own count-up, its own render). */
function Readout({ consumed, target }: { consumed: number; target: number }) {
  const shown = Math.round(useCountUp(Math.max(consumed, 0), READOUT_MS));
  return (
    <>
      <span className="num text-hero font-light text-text">{fmt(shown)}</span>
      <span className="mt-2 font-mono text-micro uppercase tracking-[0.16em] text-text-muted">
        kcal
      </span>
      <span className="num mt-1 text-label text-text-faint">of {fmt(target)}</span>
    </>
  );
}

function Mouth({
  over,
  inWindow,
  left,
  overBy,
}: {
  over: boolean;
  inWindow: boolean;
  left: number;
  overBy: number;
}) {
  if (over) {
    return (
      <span className="num text-body text-warn">
        Over by {fmt(overBy)} kcal
      </span>
    );
  }
  if (inWindow) {
    return <span className="text-body font-medium text-accent">On target</span>;
  }
  return (
    <span className="num text-body text-text-muted">
      <span className="font-medium text-text">{fmt(left)}</span> to go
    </span>
  );
}
