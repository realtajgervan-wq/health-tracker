"use client";

// Small building blocks shared by the Weekly Wrapped slides.

import type { CSSProperties, ReactNode } from "react";
import { fmt } from "@/components/log/format";
import { useCountUp } from "@/components/ui/useCountUp";
import s from "./story.module.css";

/** Story count-ups run a little longer than feed readouts: one per slide. */
export const STORY_COUNT_MS = 900;

/** A number that counts up from zero when its slide appears. */
export function CountUp({
  value,
  decimals = 0,
  signed = false,
}: {
  value: number;
  decimals?: number;
  /** Prefix "+" for positive values. */
  signed?: boolean;
}) {
  const v = useCountUp(value, STORY_COUNT_MS);
  // Show the exact target once the tween lands, so rounding never lies.
  const shown = Math.abs(v - value) < 1e-6 ? value : v;
  return <>{signed ? signedText(shown, decimals) : fmt(shown, decimals)}</>;
}

/** "+1.2" / "−1.2" with a real minus sign (U+2212); zero stays unsigned. */
export function signedText(v: number, decimals = 0): string {
  const body = fmt(Math.abs(v), decimals);
  if (body === fmt(0, decimals)) return body;
  return v > 0 ? `+${body}` : `\u2212${body}`;
}

/** Content that rises in once, staggered by `i`. */
export function Rise({
  i = 0,
  className = "",
  children,
}: {
  i?: number;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={`${s.rise} ${className}`} style={{ "--i": i } as CSSProperties}>
      {children}
    </div>
  );
}

/** Slide kicker + title. */
export function SlideHeading({ kicker, title }: { kicker: string; title: string }) {
  return (
    <Rise i={0}>
      <p className="font-mono text-label uppercase tracking-[0.08em] text-text-muted">{kicker}</p>
      <h2 className="mt-2 text-[1.75rem] font-light leading-tight tracking-tight text-text">
        {title}
      </h2>
    </Rise>
  );
}

/** Mono unit label that sits beside a big number. */
export function Unit({ children }: { children: ReactNode }) {
  return (
    <span className="ml-1.5 font-mono text-label uppercase tracking-[0.08em] text-text-muted">
      {children}
    </span>
  );
}
