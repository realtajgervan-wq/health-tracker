// Dependency-free SVG trend line (§8: thin accent stroke, restrained glow,
// tabular numbers). Optional horizontal goal line. Scales to its container via
// a fixed viewBox; uniform scaling keeps the 1.5px stroke crisp on mobile.

import { fmt } from "@/components/log/format";

const W = 320;
const H = 132;
const PAD = { t: 14, r: 14, b: 20, l: 14 };

export interface ChartPoint {
  date: string;
  value: number;
}

function shortDate(day: string): string {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });
}

export function LineChart({
  points,
  goal,
  unit,
  decimals = 0,
}: {
  points: ChartPoint[];
  goal?: number | null;
  unit: string;
  decimals?: number;
}) {
  if (points.length === 0) {
    return (
      <div className="grid h-[132px] place-items-center text-sm text-text-faint">
        No data yet
      </div>
    );
  }

  // Y domain spans the data and the goal line, padded so neither sits on an
  // edge. A flat series (single point / no spread) gets a synthetic ±1 band.
  const values = points.map((p) => p.value);
  const lo = Math.min(...values, goal ?? Infinity);
  const hi = Math.max(...values, goal ?? -Infinity);
  const span = hi - lo || Math.max(Math.abs(hi) * 0.1, 1);
  const minY = lo - span * 0.15;
  const maxY = hi + span * 0.15;

  const innerW = W - PAD.l - PAD.r;
  const innerH = H - PAD.t - PAD.b;
  const x = (i: number) =>
    PAD.l + (points.length === 1 ? innerW / 2 : (i / (points.length - 1)) * innerW);
  const y = (v: number) => PAD.t + (1 - (v - minY) / (maxY - minY)) * innerH;

  const line = points.map((p, i) => `${x(i)},${y(p.value)}`).join(" ");
  const area = `${PAD.l},${y(minY)} ${line} ${x(points.length - 1)},${y(minY)}`;
  const last = points[points.length - 1];
  const goalY = goal != null ? y(goal) : null;

  return (
    <figure className="m-0">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="w-full"
        role="img"
        aria-label={`Trend, latest ${fmt(last.value, decimals)} ${unit}`}
      >
        <defs>
          <linearGradient id="trend-fill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--color-accent)" stopOpacity="0.18" />
            <stop offset="100%" stopColor="var(--color-accent)" stopOpacity="0" />
          </linearGradient>
        </defs>

        {goalY != null && (
          <g>
            <line
              x1={PAD.l}
              x2={W - PAD.r}
              y1={goalY}
              y2={goalY}
              stroke="var(--color-accent-dim)"
              strokeWidth="1"
              strokeDasharray="3 3"
            />
            <text
              x={W - PAD.r}
              y={goalY - 4}
              textAnchor="end"
              className="fill-accent-dim font-mono tabular-nums"
              fontSize="9"
            >
              goal {fmt(goal!, decimals)}
            </text>
          </g>
        )}

        <polygon points={area} fill="url(#trend-fill)" />
        <polyline
          points={line}
          fill="none"
          stroke="var(--color-accent)"
          strokeWidth="1.5"
          strokeLinejoin="round"
          strokeLinecap="round"
          style={{ filter: "drop-shadow(0 0 4px rgba(45, 230, 214, 0.35))" }}
        />
        <circle cx={x(points.length - 1)} cy={y(last.value)} r="3" fill="var(--color-accent)" />

        <text x={PAD.l} y={H - 6} className="fill-text-faint font-mono" fontSize="9">
          {shortDate(points[0].date)}
        </text>
        {points.length > 1 && (
          <text
            x={W - PAD.r}
            y={H - 6}
            textAnchor="end"
            className="fill-text-faint font-mono"
            fontSize="9"
          >
            {shortDate(last.date)}
          </text>
        )}
      </svg>
    </figure>
  );
}
