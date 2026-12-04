"use client";

import { useEffect, useState, type CSSProperties } from "react";
import { useReducedMotion } from "@/components/motion/useReducedMotion";
import m from "./moments.module.css";

// A one-shot spark burst (DESIGN-v2 §Reward moments item 3): ~12 small
// particles fly out from (x, y) and fade, then the whole burst unmounts.
// Transform + opacity only; each particle's angle and reach come in as CSS
// custom properties. Angles are deterministic (no Math.random in render), so
// the burst looks the same every time. Renders nothing under reduced motion.

export interface ParticlesProps {
  /** Origin, in px, inside the positioned parent. */
  x: number;
  y: number;
  count?: number;
  /** Center direction of the burst in degrees (0 = up, clockwise). */
  direction?: number;
  /** Total angular spread around `direction`, in degrees (360 = all around). */
  spread?: number;
  /** Min/max travel in px. */
  distance?: readonly [number, number];
  durationMs?: number;
  delayMs?: number;
  colors?: readonly string[];
}

/** Stable pseudo-random 0..1 from an index (classic shader hash). */
function hash(i: number, k: number): number {
  const v = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453;
  return v - Math.floor(v);
}

const DEFAULT_COLORS = ["var(--color-accent)", "var(--color-protein)", "#ffffff"] as const;

export function Particles({
  x,
  y,
  count = 12,
  direction = 0,
  spread = 360,
  distance = [22, 40],
  durationMs = 600,
  delayMs = 0,
  colors = DEFAULT_COLORS,
}: ParticlesProps) {
  const reduced = useReducedMotion();
  const [done, setDone] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => setDone(true), delayMs + durationMs + 80);
    return () => clearTimeout(t);
  }, [delayMs, durationMs]);

  if (reduced || done) return null;

  const full = spread >= 360;
  const step = full ? 360 / count : spread / Math.max(count - 1, 1);
  const first = full ? direction : direction - spread / 2;

  return (
    <div aria-hidden className={m.particles}>
      {Array.from({ length: count }, (_, i) => {
        const jitter = (hash(i, 1) - 0.5) * step * 0.6;
        const style = {
          left: x,
          top: y,
          "--a": `${first + step * i + jitter}deg`,
          "--d": `${distance[0] + (distance[1] - distance[0]) * hash(i, 2)}px`,
          "--s": `${i % 3 === 0 ? 6 : i % 3 === 1 ? 5 : 4}px`,
          "--c": colors[i % colors.length],
          "--dur": `${durationMs}ms`,
          "--delay": `${delayMs + Math.round(hash(i, 3) * 60)}ms`,
        } as CSSProperties;
        return <span key={i} className={m.particle} style={style} />;
      })}
    </div>
  );
}
