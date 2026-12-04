"use client";

// Weekly projection toward the goal weight: one white line that draws in,
// a dot for now and one for the goal, with "Now" and the estimated date
// underneath. Neutral, an estimate, never a promise.

import type { CSSProperties } from "react";
import type { ProjectionPoint } from "@/lib/goals/plan";
import { fmt } from "@/components/log/format";
import p from "./plan.module.css";

const W = 320;
const H = 120;
const PAD = { top: 14, right: 12, bottom: 10, left: 12 };

function dateAfterWeeks(weeks: number): string {
  const d = new Date();
  d.setDate(d.getDate() + Math.round(weeks * 7));
  return d.toLocaleDateString("en-GB", { month: "short", year: "numeric" });
}

export function ProjectionChart({
  points,
  weeksToGoal,
  toDisplay,
  unit,
}: {
  points: ProjectionPoint[];
  weeksToGoal: number;
  toDisplay: (kg: number) => number;
  unit: string;
}) {
  if (points.length < 2) return null;
  const ys = points.map((pt) => pt.kg);
  const lo = Math.min(...ys);
  const hi = Math.max(...ys);
  const span = hi - lo || 1;
  const last = points.at(-1)!.week || 1;
  const x = (w: number) => PAD.left + (w / last) * (W - PAD.left - PAD.right);
  const y = (kg: number) => PAD.top + (1 - (kg - lo) / span) * (H - PAD.top - PAD.bottom);
  const d = points.map((pt, i) => `${i ? "L" : "M"}${x(pt.week).toFixed(1)},${y(pt.kg).toFixed(1)}`).join(" ");
  const len = Math.hypot(W, H) * 1.2;
  const start = points[0];
  const end = points.at(-1)!;

  return (
    <figure className="m-0">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className={`${p.chart} block w-full overflow-visible`}
        role="img"
        aria-label={`Estimated: from ${fmt(toDisplay(start.kg), 1)} to ${fmt(toDisplay(end.kg), 1)} ${unit} by about ${dateAfterWeeks(weeksToGoal)}`}
      >
        <line
          x1={PAD.left}
          x2={W - PAD.right}
          y1={y(end.kg)}
          y2={y(end.kg)}
          stroke="rgb(255 255 255 / 0.22)"
          strokeDasharray="3 5"
          strokeWidth={1}
        />
        <path
          d={d}
          fill="none"
          stroke="#fff"
          strokeWidth={2.25}
          strokeLinecap="round"
          strokeLinejoin="round"
          data-draw
          style={{ "--len": len } as CSSProperties}
        />
        <circle cx={x(start.week)} cy={y(start.kg)} r={4.5} fill="#fff" />
        <circle cx={x(end.week)} cy={y(end.kg)} r={5.5} fill="#9adbe4" stroke="#fff" strokeWidth={1.5} />
      </svg>
      <figcaption className="mt-2 flex justify-between text-[13px] text-white/60">
        <span>
          Now · <span className="num text-white/85">{fmt(toDisplay(start.kg), 1)}</span>
        </span>
        <span>
          <span className="num text-white/85">{fmt(toDisplay(end.kg), 1)} {unit}</span> · ~{dateAfterWeeks(weeksToGoal)}
        </span>
      </figcaption>
    </figure>
  );
}
