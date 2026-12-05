"use client";

// The plan's calorie ring, split by where the calories come from: protein,
// carbs and fat as three arcs along the same 270° sweep as Today's dial.
// The segments grow in from zero and glide when the numbers change; the
// calories count up in the middle. Before there's a plan it's just the
// track, waiting. Static under reduced motion.

import { useEffect, useState } from "react";
import type { MacroTargets } from "@/lib/goals/types";
import { fmt } from "@/components/log/format";
import { useCountUp } from "@/components/ui/useCountUp";
import { arcPath, END, START } from "@/components/home/ringGeometry";
import o from "./onboarding.module.css";

export const MACRO_COLOR = {
  protein: "var(--color-protein)",
  carbs: "var(--color-carbs)",
  fat: "var(--color-fat)",
} as const;

const GAP = 1.4; // % of the sweep between segments

export function macroShares(t: MacroTargets) {
  const p = t.protein_g * 4;
  const c = t.carbs_g * 4;
  const f = t.fat_g * 9;
  const total = p + c + f || 1;
  return { protein: p / total, carbs: c / total, fat: f / total };
}

export function PlanRing({
  targets,
  size = 240,
  stroke = 5,
  label = "kcal a day",
  compact = false,
}: {
  targets: MacroTargets | null;
  size?: number;
  stroke?: number;
  label?: string;
  compact?: boolean;
}) {
  const [grown, setGrown] = useState(false);
  useEffect(() => {
    const id = requestAnimationFrame(() => setGrown(true));
    return () => cancelAnimationFrame(id);
  }, []);
  const kcal = useCountUp(targets?.kcal ?? 0, 900);
  const c = size / 2;
  const r = c - stroke - 2;
  const track = arcPath(c, c, r, START, END);
  const shares = targets ? macroShares(targets) : null;
  let at = 0;
  const segs = shares
    ? (["protein", "carbs", "fat"] as const).map((m) => {
        const len = Math.max(0, shares[m] * 100 - GAP);
        const seg = { m, len, start: at };
        at += shares[m] * 100;
        return seg;
      })
    : [];

  return (
    <div className="relative grid place-items-center" style={{ width: size, height: size }}>
      <svg viewBox={`0 0 ${size} ${size}`} width={size} height={size} aria-hidden className="absolute inset-0">
        <path d={track} pathLength={100} fill="none" stroke="rgb(255 255 255 / 0.16)" strokeWidth={stroke} strokeLinecap="round" />
        {segs.map((s) => (
          <path
            key={s.m}
            d={track}
            pathLength={100}
            fill="none"
            stroke={MACRO_COLOR[s.m]}
            strokeWidth={stroke}
            strokeLinecap="round"
            className={o.ringSeg}
            style={{
              strokeDasharray: `${grown ? s.len : 0} 200`,
              strokeDashoffset: -s.start,
            }}
          />
        ))}
      </svg>
      <div className="relative text-center">
        <p
          className={`num font-extralight leading-none tracking-[-0.03em] text-white ${compact ? "text-[14px] font-normal tracking-[-0.01em]" : "text-[56px]"}`}
        >
          {targets ? fmt(Math.round(kcal)) : "—"}
        </p>
        {!compact && <p className="mt-1.5 text-[13px] text-white/60">{label}</p>}
      </div>
    </div>
  );
}

/** The legend under the ring: grams that count up, a colour dot each. */
export function MacroLegend({ targets, className = "" }: { targets: MacroTargets; className?: string }) {
  return (
    <ul className={`grid grid-cols-3 gap-4 ${className}`} aria-label="Daily macros">
      {(
        [
          ["protein", "Protein", targets.protein_g],
          ["carbs", "Carbs", targets.carbs_g],
          ["fat", "Fat", targets.fat_g],
        ] as const
      ).map(([m, name, g]) => (
        <li key={m}>
          <LegendItem color={MACRO_COLOR[m]} name={name} grams={g} />
        </li>
      ))}
    </ul>
  );
}

function LegendItem({ color, name, grams }: { color: string; name: string; grams: number }) {
  const v = useCountUp(grams, 900);
  return (
    <>
      <p className="flex items-center gap-1.5 text-[13px] text-white/60">
        <span aria-hidden className="inline-block h-2 w-2 rounded-full" style={{ background: color }} />
        {name}
      </p>
      <p className="num mt-0.5 text-[24px] font-light text-white">
        {fmt(Math.round(v))}
        <span className="text-[14px] text-white/55"> g</span>
      </p>
    </>
  );
}
