"use client";

import { useEffect, useRef, useState } from "react";

// Count a number up to its value on first paint and tween on change
// (DESIGN-v2 motion tokens). Hand-rolled on requestAnimationFrame (no
// animation library) and honors prefers-reduced-motion by snapping instantly.
// Numbers use the readout duration by default; arcs and gauges pass ARC_MS.

/** Mirrors --dur-readout: number count-ups. */
export const READOUT_MS = 400;
/** Mirrors --dur-arc: ring and gauge fills. */
export const ARC_MS = 700;

const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3);

export function useCountUp(target: number, durationMs: number = READOUT_MS): number {
  const [value, setValue] = useState(0);
  const valueRef = useRef(0); // latest shown value — so interrupts resume from here
  const rafRef = useRef(0);

  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const from = valueRef.current;
    const to = target;

    if (reduce || durationMs <= 0 || from === to) {
      valueRef.current = to;
      setValue(to);
      return;
    }

    const start = performance.now();
    const step = (now: number) => {
      const t = Math.min((now - start) / durationMs, 1);
      const v = from + (to - from) * easeOutCubic(t);
      valueRef.current = v;
      setValue(v);
      if (t < 1) rafRef.current = requestAnimationFrame(step);
    };
    rafRef.current = requestAnimationFrame(step);

    return () => cancelAnimationFrame(rafRef.current);
  }, [target, durationMs]);

  return value;
}
