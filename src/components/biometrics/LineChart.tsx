"use client";

// Trend chart (DESIGN-v2 §Charts): a smooth monotone curve with a gradient
// area fill, a faint glow (a wider low-alpha stroke under the line, no SVG
// filter), an optional soft target band / personal-baseline range and dotted
// gridlines. Scrubbing: a value bubble, hairline and dot follow the finger or
// mouse along the x-axis; when focused, the arrow keys step through points.
//
// Dependency-free SVG. The drawing is sized in real pixels (the container is
// measured), so strokes and labels stay crisp at any width. Points are placed
// by date, so gaps between logged days read as gaps.
//
// Props are backward compatible: points / goal / unit / decimals behave as
// before; everything else is optional.

import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { fmt } from "@/components/log/format";
import {
  dayNumber,
  labelGutter,
  monotoneAreaPath,
  monotonePath,
  monotonePathSplit,
  nearestIndex,
  niceTicks,
  type XY,
} from "@/components/charts/geometry";

export interface ChartPoint {
  date: string;
  value: number;
}

/** A soft horizontal range: a target band or a personal baseline. */
export interface ChartBand {
  lo: number;
  hi: number;
  /** Short label drawn inside the band, e.g. "7-9 h" or "Your range". */
  label?: string;
}

const DEFAULT_W = 320;
// Top room is for the scrub bubble. The right gutter (sized per chart from the
// longest gridline value) keeps those values clear of the line and its dot.
const PAD = { t: 26, b: 24, l: 4 };

function shortDate(day: string): string {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });
}

function withUnit(value: number, decimals: number, unit: string): string {
  const v = fmt(value, decimals);
  return unit === "%" ? `${v}%` : `${v} ${unit}`;
}

export function LineChart({
  points,
  goal,
  unit,
  decimals = 0,
  hue = "var(--color-accent)",
  tone = "default",
  band = null,
  label,
  height = 156,
  partialLast = false,
}: {
  points: ChartPoint[];
  goal?: number | null;
  unit: string;
  decimals?: number;
  /** Line + fill color (any CSS color or var()). Defaults to the accent. */
  hue?: string;
  /**
   * "neutral": a quiet --text-dim line with only an accent dot on the latest
   * point, neutral regardless of direction. Use it for weight.
   */
  tone?: "default" | "neutral";
  band?: ChartBand | null;
  /** Series name for the accessible summary ("Sleep"). */
  label?: string;
  /** Drawing height in px. */
  height?: number;
  /**
   * The last point is still in progress (e.g. today's intake so far): its
   * segment is dashed and its dot hollow, so a partial day doesn't read as a
   * drop.
   */
  partialLast?: boolean;
}) {
  const uid = useId().replace(/:/g, "");
  const boxRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(DEFAULT_W);
  const [active, setActive] = useState<number | null>(null);

  useEffect(() => {
    const el = boxRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(([entry]) => {
      const w = Math.round(entry.contentRect.width);
      if (w > 0) setWidth(w);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const neutral = tone === "neutral";
  const lineColor = neutral ? "var(--color-text-dim)" : hue;
  const fillColor = neutral ? "var(--color-text)" : hue;
  const H = height;
  const W = width;

  const geo = useMemo(() => {
    if (points.length === 0) return null;
    const values = points.map((p) => p.value);
    const extra = [goal, band?.lo, band?.hi].filter((v): v is number => v != null);
    const lo = Math.min(...values, ...extra);
    const hi = Math.max(...values, ...extra);
    const span = hi - lo || Math.max(Math.abs(hi) * 0.1, 1);
    const minY = lo - span * 0.15;
    const maxY = hi + span * 0.12;

    const tickVals = niceTicks(minY, maxY, 3);
    const tickLabel = (v: number) => fmt(v, decimals > 0 && v % 1 !== 0 ? decimals : 0);
    const padR = labelGutter(tickVals.map(tickLabel));
    const innerW = W - PAD.l - padR;
    const innerH = H - PAD.t - PAD.b;
    const days = points.map((p) => dayNumber(p.date));
    const d0 = days[0];
    const dSpan = days[days.length - 1] - d0;
    const x = (i: number) =>
      dSpan > 0 ? PAD.l + ((days[i] - d0) / dSpan) * innerW : PAD.l + innerW / 2;
    const y = (v: number) => PAD.t + (1 - (v - minY) / (maxY - minY)) * innerH;

    const xy: XY[] = points.map((p, i) => ({ x: x(i), y: y(p.value) }));
    const baseY = PAD.t + innerH;
    const split = partialLast && xy.length > 1 ? monotonePathSplit(xy) : null;
    return {
      xy,
      xs: xy.map((p) => p.x),
      y,
      baseY,
      padR,
      line: split ? split.head : monotonePath(xy),
      tail: split ? split.tail : "",
      area: monotoneAreaPath(xy, baseY),
      ticks: tickVals.map((v) => ({ v, label: tickLabel(v) })),
    };
  }, [points, goal, band, W, H, decimals, partialLast]);

  if (points.length === 0 || !geo) {
    return (
      <div className="grid h-[132px] place-items-center text-sm text-text-faint">
        No data yet
      </div>
    );
  }

  const last = points[points.length - 1];
  const lastXY = geo.xy[geo.xy.length - 1];
  const goalY = goal != null ? geo.y(goal) : null;
  const shown = active != null && active < points.length ? active : null;

  const values = points.map((p) => p.value);
  const summary =
    `${label ?? "Trend"}: ${points.length} ${points.length === 1 ? "point" : "points"}` +
    (points.length > 1 ? ` from ${shortDate(points[0].date)} to ${shortDate(last.date)}` : "") +
    `, latest ${withUnit(last.value, decimals, unit)}` +
    (points.length > 1
      ? `, low ${withUnit(Math.min(...values), decimals, unit)}, high ${withUnit(Math.max(...values), decimals, unit)}`
      : "") +
    (goal != null ? `, goal ${withUnit(goal, decimals, unit)}` : "") +
    ". Use the arrow keys to read each value.";

  function pick(e: PointerEvent<HTMLDivElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * W;
    setActive(nearestIndex(geo!.xs, px));
  }

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    const n = points.length;
    const cur = shown ?? n - 1;
    let next: number | null = null;
    if (e.key === "ArrowLeft") next = shown == null ? n - 1 : Math.max(0, cur - 1);
    else if (e.key === "ArrowRight") next = shown == null ? n - 1 : Math.min(n - 1, cur + 1);
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = n - 1;
    else if (e.key === "Escape" && shown != null) {
      setActive(null);
      e.preventDefault();
      return;
    }
    if (next != null) {
      setActive(next);
      e.preventDefault();
    }
  }

  // Gridlines that would collide with the goal label are dropped.
  const ticks = geo.ticks.filter(
    (t) => goalY == null || Math.abs(geo.y(t.v) - goalY) > 12,
  );
  const R = W - geo.padR; // right edge of the plot
  const partial = partialLast && geo.tail !== "";
  const dateText = (i: number) =>
    partial && i === points.length - 1 ? "Today so far" : shortDate(points[i].date);

  const sx = shown != null ? geo.xy[shown].x : 0;
  const sy = shown != null ? geo.xy[shown].y : 0;
  const bubbleLeft = Math.min(Math.max(sx, 56), W - 56);

  return (
    <figure className="relative m-0">
      <div
        ref={boxRef}
        tabIndex={0}
        role="group"
        aria-roledescription="chart"
        aria-label={summary}
        onKeyDown={onKeyDown}
        onBlur={() => setActive(null)}
        onPointerDown={(e) => {
          if (e.pointerType !== "mouse") e.currentTarget.setPointerCapture(e.pointerId);
          pick(e);
        }}
        onPointerMove={pick}
        onPointerUp={(e) => {
          if (e.pointerType !== "mouse") setActive(null);
        }}
        onPointerLeave={(e) => {
          if (e.pointerType === "mouse") setActive(null);
        }}
        onPointerCancel={() => setActive(null)}
        className="relative scroll-mb-[120px] scroll-mt-[180px] cursor-crosshair touch-pan-y select-none rounded-[12px]"
        style={{ height: H }}
      >
        <svg
          aria-hidden
          width={W}
          height={H}
          viewBox={`0 0 ${W} ${H}`}
          className="absolute inset-0 block h-full w-full overflow-visible"
        >
          <defs>
            <linearGradient id={`fill-${uid}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" style={{ stopColor: fillColor }} stopOpacity={neutral ? 0.07 : 0.26} />
              <stop offset="100%" style={{ stopColor: fillColor }} stopOpacity="0" />
            </linearGradient>
          </defs>

          {/* Dotted gridlines + their values, quiet, at the right edge. */}
          {ticks.map((t) => (
            <g key={t.v}>
              <line
                x1={PAD.l}
                x2={R}
                y1={geo.y(t.v)}
                y2={geo.y(t.v)}
                stroke="rgb(255 255 255 / 0.09)"
                strokeWidth="1"
                strokeDasharray="1 5"
                strokeLinecap="round"
              />
              <text
                x={W - 2}
                y={geo.y(t.v)}
                dy="0.35em"
                textAnchor="end"
                className="fill-text-faint font-mono"
                fontSize="10"
              >
                {t.label}
              </text>
            </g>
          ))}

          {/* Soft target band / personal baseline. */}
          {band && (
            <g>
              <rect
                x={PAD.l}
                y={geo.y(band.hi)}
                width={R - PAD.l}
                height={Math.max(2, geo.y(band.lo) - geo.y(band.hi))}
                rx="6"
                style={{ fill: neutral ? "var(--color-text)" : hue }}
                fillOpacity={neutral ? 0.04 : 0.08}
              />
            </g>
          )}

          {goalY != null && (
            <g>
              <line
                x1={PAD.l}
                x2={R}
                y1={goalY}
                y2={goalY}
                stroke={neutral ? "var(--color-text-dim)" : "var(--color-accent-dim)"}
                strokeOpacity={neutral ? 0.5 : 0.8}
                strokeWidth="1"
                strokeDasharray="4 4"
              />
              <text
                x={PAD.l + 2}
                y={goalY - 5}
                className={`font-mono ${neutral ? "fill-text-muted" : "fill-accent-dim"}`}
                fontSize="10"
              >
                goal {fmt(goal!, decimals)}
              </text>
            </g>
          )}

          {geo.area && <path d={geo.area} fill={`url(#fill-${uid})`} />}

          {/* Glow: a wide, faint copy of the line beneath it. */}
          {geo.xy.length > 1 && (
            <>
              <path
                d={geo.line}
                fill="none"
                style={{ stroke: lineColor }}
                strokeOpacity={neutral ? 0.06 : 0.12}
                strokeWidth="8"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path
                d={geo.line}
                fill="none"
                style={{ stroke: lineColor }}
                strokeOpacity={neutral ? 0.1 : 0.22}
                strokeWidth="4"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path
                d={geo.line}
                fill="none"
                style={{ stroke: lineColor }}
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              {partial && (
                <path
                  d={geo.tail}
                  fill="none"
                  style={{ stroke: lineColor }}
                  strokeOpacity="0.7"
                  strokeWidth="2"
                  strokeDasharray="2 5"
                  strokeLinecap="round"
                />
              )}
            </>
          )}

          {/* Latest point. Neutral charts (weight) use plain text colour: teal
              means "on track" elsewhere, and weight is never judged. */}
          <circle
            cx={lastXY.x}
            cy={lastXY.y}
            r="7"
            style={{ fill: neutral ? "var(--color-text)" : hue }}
            fillOpacity="0.18"
          />
          {partial ? (
            <circle
              cx={lastXY.x}
              cy={lastXY.y}
              r="3.5"
              fill="var(--color-bg)"
              style={{ stroke: hue }}
              strokeWidth="1.5"
            />
          ) : (
            <circle
              cx={lastXY.x}
              cy={lastXY.y}
              r="3.5"
              style={{ fill: neutral ? "var(--color-text)" : hue }}
            />
          )}

          {shown != null && (
            <g>
              <line
                x1={sx}
                x2={sx}
                y1={PAD.t - 4}
                y2={geo.baseY}
                stroke="rgb(255 255 255 / 0.35)"
                strokeWidth="1"
              />
              <circle cx={sx} cy={sy} r="9" style={{ fill: lineColor }} fillOpacity="0.16" />
              <circle
                cx={sx}
                cy={sy}
                r="4.5"
                fill="var(--color-bg)"
                style={{ stroke: neutral ? "var(--color-text)" : hue }}
                strokeWidth="2"
              />
            </g>
          )}

          <text x={PAD.l} y={H - 6} className="fill-text-faint font-mono" fontSize="10">
            {shortDate(points[0].date)}
          </text>
          {points.length > 1 && (
            <text
              x={R}
              y={H - 6}
              textAnchor="end"
              className="fill-text-faint font-mono"
              fontSize="10"
            >
              {shortDate(last.date)}
            </text>
          )}
        </svg>

        {shown != null && (
          <div
            aria-hidden
            className="pointer-events-none absolute top-0 flex -translate-x-1/2 items-baseline gap-2 whitespace-nowrap rounded-full border border-line bg-[rgb(26_33_51_/_0.94)] px-3 py-1 shadow-[0_8px_24px_-12px_rgb(0_0_0_/_0.6)]"
            style={{ left: bubbleLeft }}
          >
            <span className="num text-body font-medium text-text">
              {fmt(points[shown].value, decimals)}
              <span className="ml-0.5 font-mono text-micro uppercase tracking-[0.08em] text-text-muted">
                {unit === "%" ? "%" : ` ${unit}`}
              </span>
            </span>
            <span className="font-mono text-micro text-text-faint">{dateText(shown)}</span>
          </div>
        )}
      </div>
      {band?.label && (
        <figcaption className="mt-2 flex items-center gap-2 text-label text-text-muted">
          <span
            aria-hidden
            className="h-2.5 w-4 rounded-[3px]"
            style={{
              background: neutral ? "var(--color-text)" : hue,
              opacity: neutral ? 0.12 : 0.28,
            }}
          />
          {band.label}
        </figcaption>
      )}
      <p className="sr-only" aria-live="polite">
        {shown != null
          ? `${dateText(shown)}: ${withUnit(points[shown].value, decimals, unit)}`
          : ""}
      </p>
    </figure>
  );
}
