"use client";

// Projection toward the goal weight: a soft band from the slower to the
// faster path, the expected path drawn in white on top, a dot for now and
// one for the goal. Gains curve (they slow as training age grows), so this
// is never a straight line. Labelled as an estimate the coach refines.

import type { CSSProperties } from "react";
import type { ProjectionPoint } from "@/lib/goals/plan";
import { dateAfterWeeks } from "@/lib/goals/planCopy";
import { fmt } from "@/components/log/format";
import p from "./plan.module.css";

const W = 320;
const H = 132;
const PAD = { top: 14, right: 12, bottom: 12, left: 12 };

export function ProjectionChart({
  points,
  goalKg,
  weeksToGoal,
  range,
  toDisplay,
  unit,
  compact = false,
}: {
  points: ProjectionPoint[];
  goalKg: number | null;
  weeksToGoal: number | null;
  range: { fast: number | null; slow: number | null } | null;
  toDisplay: (kg: number) => number;
  unit: string;
  compact?: boolean;
}) {
  if (points.length < 2) return null;
  const all = points.flatMap((pt) => [pt.kg, pt.slowKg, pt.fastKg]);
  const lo = Math.min(...all);
  const hi = Math.max(...all);
  const span = hi - lo || 1;
  const last = points.at(-1)!.week || 1;
  const h = compact ? 96 : H;
  const x = (w: number) => PAD.left + (w / last) * (W - PAD.left - PAD.right);
  const y = (kg: number) => PAD.top + (1 - (kg - lo) / span) * (h - PAD.top - PAD.bottom);
  const line = (key: "kg" | "slowKg" | "fastKg") =>
    points.map((pt, i) => `${i ? "L" : "M"}${x(pt.week).toFixed(1)},${y(pt[key]).toFixed(1)}`).join(" ");
  const band =
    points.map((pt, i) => `${i ? "L" : "M"}${x(pt.week).toFixed(1)},${y(pt.fastKg).toFixed(1)}`).join(" ") +
    " " +
    [...points]
      .reverse()
      .map((pt) => `L${x(pt.week).toFixed(1)},${y(pt.slowKg).toFixed(1)}`)
      .join(" ") +
    " Z";
  const len = Math.hypot(W, h) * 1.3;
  const start = points[0];
  const end = points.at(-1)!;
  const endKg = goalKg ?? end.kg;
  const when = weeksToGoal != null ? dateAfterWeeks(weeksToGoal) : dateAfterWeeks(end.week);
  const between =
    range && range.fast != null
      ? `${dateAfterWeeks(range.fast)} to ${range.slow != null ? dateAfterWeeks(range.slow) : "later"}`
      : null;

  return (
    <figure className="m-0">
      <svg
        viewBox={`0 0 ${W} ${h}`}
        className={`${p.chart} block w-full overflow-visible`}
        role="img"
        aria-label={`Estimate: from ${fmt(toDisplay(start.kg), 1)} to ${fmt(toDisplay(endKg), 1)} ${unit} around ${when}${between ? `, somewhere between ${between}` : ""}.`}
      >
        {goalKg != null && (
          <line
            x1={PAD.left}
            x2={W - PAD.right}
            y1={y(goalKg)}
            y2={y(goalKg)}
            stroke="rgb(255 255 255 / 0.22)"
            strokeDasharray="3 5"
            strokeWidth={1}
          />
        )}
        <path d={band} fill="rgb(154 219 228 / 0.16)" className={p.band} />
        <path d={line("slowKg")} fill="none" stroke="rgb(255 255 255 / 0.28)" strokeWidth={1} strokeDasharray="2 4" className={p.band} />
        <path d={line("fastKg")} fill="none" stroke="rgb(255 255 255 / 0.28)" strokeWidth={1} strokeDasharray="2 4" className={p.band} />
        <path
          d={line("kg")}
          fill="none"
          stroke="#fff"
          strokeWidth={2.25}
          strokeLinecap="round"
          strokeLinejoin="round"
          data-draw
          style={{ "--len": len } as CSSProperties}
        />
        <circle cx={x(start.week)} cy={y(start.kg)} r={4.5} fill="#fff" />
        <circle
          cx={x(weeksToGoal != null ? Math.min(weeksToGoal, last) : end.week)}
          cy={y(goalKg ?? end.kg)}
          r={5.5}
          fill="#9adbe4"
          stroke="#fff"
          strokeWidth={1.5}
          className={p.goalDot}
        />
      </svg>
      <figcaption className="mt-2 flex justify-between gap-3 text-[13px] text-white/60">
        <span>
          Now · <span className="num text-white/85">{fmt(toDisplay(start.kg), 1)}</span>
        </span>
        <span className="text-right">
          <span className="num text-white/85">
            {fmt(toDisplay(endKg), 1)} {unit}
          </span>{" "}
          · ~{when}
        </span>
      </figcaption>
    </figure>
  );
}
