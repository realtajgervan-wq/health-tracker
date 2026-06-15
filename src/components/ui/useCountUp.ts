"use client";

import { useEffect, useRef, useState } from "react";

// Count a number up to its value on first paint and tween on change (DESIGN.md
// motion §). This single touch does most of the "smart" work, so it lives in
// one reusable hook. No animation library is in the stack, so it's hand-rolled
// on requestAnimationFrame and honors prefers-reduced-motion (snaps instantly).

const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3);

export function useCountUp(target: number, durationMs = 700): number {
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
