"use client";

import { useId } from "react";
import type { Macro } from "@/lib/rewards/criteria";
import { fmt } from "@/components/log/format";
import { ARC_MS, useCountUp } from "@/components/ui/useCountUp";
import { START, END, arcPath, dash, mixHex, polar } from "./ringGeometry";
import s from "./home.module.css";

// The macro row (DESIGN-v2 §Home screen graphics, item 4): three fake-glass
// capsules, protein first. Each holds a mini 270° dial in its own hue (the
// hero's shape at small scale, a single hue-tinted gradient on a plain
// dasharray), the grams inside it, a mono label and a calm status line.
// Overshoot on carbs or fat is stated as a fact, never colored as a problem.

const HUE: Record<Macro, { name: string; cssVar: string; hex: string }> = {
  protein: { name: "Protein", cssVar: "var(--color-protein)", hex: "#8e9bff" },
  carbs: { name: "Carbs", cssVar: "var(--color-carbs)", hex: "#6eb8ff" },
  fat: { name: "Fat", cssVar: "var(--color-fat)", hex: "#d9a1ff" },
};

const ORDER: readonly Macro[] = ["protein", "carbs", "fat"];
/** Carbs/fat within this share of target still read "Met"; beyond it, "N g over". */
const MET_BAND = 1.1;

export interface MacroValue {
  value: number;
  target: number;
}

export interface MacroPillsProps {
  macros: Record<Macro, MacroValue>;
  /** Slice 5: per-macro one-time glow pulse (opacity only on a pre-rendered layer). */
  pulse?: Partial<Record<Macro, boolean>>;
  className?: string;
}

export function MacroPills({ macros, pulse, className = "" }: MacroPillsProps) {
  return (
    <ul className={`grid grid-cols-3 gap-2.5 ${className}`}>
      {ORDER.map((m) => (
        <li key={m}>
          <MacroPill macro={m} {...macros[m]} pulse={pulse?.[m] ?? false} />
        </li>
      ))}
    </ul>
  );
}

const D = 64; // mini dial box
const MT = 5; // mini arc thickness
const MC = D / 2;
const MR = MC - MT / 2 - 1;
const MINI_TRACK = arcPath(MC, MC, MR, START, END);
const G_FROM = polar(MC, MC, MR, START);
const G_TO = polar(MC, MC, MR, END);

export function MacroPill({
  macro,
  value,
  target,
  pulse = false,
}: MacroValue & { macro: Macro; pulse?: boolean }) {
  const hue = HUE[macro];
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const gid = `mp-${uid}`;

  const ratio = target > 0 ? Math.max(value, 0) / target : 0;
  const arc = Math.min(useCountUp(ratio, ARC_MS), 1);
  const grams = Math.round(useCountUp(Math.max(value, 0)));

  const met = ratio >= 1;
  const overBy = Math.round(value - target);
  const showOver = macro !== "protein" && ratio > MET_BAND;
  const toGo = Math.max(Math.ceil(target - value), 0);

  const status = showOver ? `${fmt(overBy)} g over` : met ? "Met" : `${fmt(toGo)} g to go`;

  return (
    <div
      className={`glass ${s.pill} flex flex-col items-center px-2 pb-4 pt-3`}
      // One summary for assistive tech; role="img" makes the visible spans
      // presentational so nothing is read twice.
      role="img"
      aria-label={`${hue.name}: ${fmt(Math.round(value))} of ${fmt(target)} g, ${status}`}
    >
      <div className="relative" style={{ width: D, height: D }}>
        <span
          aria-hidden
          className={s.pillGlow}
          data-pulse={pulse}
          style={{
            inset: -14,
            borderRadius: 9999,
            background: `radial-gradient(closest-side, color-mix(in srgb, ${hue.cssVar} 45%, transparent), transparent)`,
          }}
        />
        <svg
          width={D}
          height={D}
          viewBox={`0 0 ${D} ${D}`}
          aria-hidden
          className="relative overflow-visible"
        >
          <defs>
            <linearGradient
              id={gid}
              gradientUnits="userSpaceOnUse"
              x1={G_FROM.x}
              y1={G_FROM.y}
              x2={G_TO.x}
              y2={G_TO.y}
            >
              <stop offset="0" stopColor={mixHex(hue.hex, "#090c12", 0.45)} />
              <stop offset="0.55" stopColor={hue.hex} />
              <stop offset="1" stopColor={mixHex(hue.hex, "#ffffff", 0.35)} />
            </linearGradient>
          </defs>
          <path d={MINI_TRACK} fill="none" stroke="rgb(3 5 9 / 0.7)" strokeWidth={MT} strokeLinecap="round" />
          <path d={MINI_TRACK} fill="none" stroke="rgb(255 255 255 / 0.06)" strokeWidth={MT} strokeLinecap="round" />
          {arc > 0.004 && (
            <>
              <path
                d={MINI_TRACK}
                fill="none"
                stroke={hue.cssVar}
                strokeOpacity={0.16}
                strokeWidth={MT * 2.4}
                strokeLinecap="round"
                pathLength={100}
                strokeDasharray={dash(arc)}
              />
              <path
                d={MINI_TRACK}
                fill="none"
                stroke={`url(#${gid})`}
                strokeWidth={MT}
                strokeLinecap="round"
                pathLength={100}
                strokeDasharray={dash(arc)}
              />
            </>
          )}
        </svg>
        <span className="num absolute inset-0 grid place-items-center text-h2 font-light text-text">
          {fmt(grams)}
        </span>
        {/* The unit sits in the dial's open bottom, like the hero's mouth. */}
        <span
          aria-hidden
          className="absolute inset-x-0 bottom-0 text-center font-mono text-[10px] uppercase leading-none tracking-[0.12em] text-text-faint"
        >
          g
        </span>
      </div>

      <span
        className="mt-2.5 font-mono text-micro uppercase tracking-[0.12em]"
        style={{ color: hue.cssVar }}
      >
        {hue.name}
      </span>
      <span className="num mt-1 whitespace-nowrap text-label text-text-muted">
        {met && !showOver ? (
          <span className="text-text">
            Met <span aria-hidden>✓</span>
          </span>
        ) : (
          status
        )}
      </span>
    </div>
  );
}
