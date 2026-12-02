"use client";

import { useEffect, useRef } from "react";
import { useReducedMotion } from "@/components/motion/useReducedMotion";
import s from "./home.module.css";

// Scroll depth (DESIGN-v2 §Scroll depth, PLAN §2): over the first ~240px of
// scroll the hero scales 1 → 0.9 and the aura dims 1 → 0.55. Transform and
// opacity only.
//
// Primary path: CSS scroll-driven animations (`animation-timeline:
// scroll(root)`) attached via the returned class names, no JS per frame.
// Fallback (no scroll-timeline support, e.g. older Safari): one passive scroll
// listener that writes style.transform / style.opacity straight to the refs
// inside requestAnimationFrame, with no React state. Off under reduced motion.

export const DEPTH_DISTANCE = 240;
const MIN_SCALE = 0.9;
const MIN_AURA = 0.55;

function supportsScrollTimeline(): boolean {
  return typeof CSS !== "undefined" && CSS.supports?.("animation-timeline: scroll()") === true;
}

export function useScrollDepth() {
  const heroRef = useRef<HTMLDivElement>(null);
  const auraRef = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();

  useEffect(() => {
    // Refs are read lazily on every frame: the hero mounts only after the
    // day's data loads, which is after this effect first runs.
    const reset = () => {
      if (heroRef.current) heroRef.current.style.transform = "";
      if (auraRef.current) auraRef.current.style.opacity = "";
    };
    if (reduce || supportsScrollTimeline()) {
      reset();
      return;
    }

    let frame = 0;
    const apply = () => {
      frame = 0;
      const t = Math.min(Math.max(window.scrollY / DEPTH_DISTANCE, 0), 1);
      const hero = heroRef.current;
      const aura = auraRef.current;
      if (hero) hero.style.transform = t > 0 ? `scale(${1 - (1 - MIN_SCALE) * t})` : "";
      if (aura) aura.style.opacity = t > 0 ? String(1 - (1 - MIN_AURA) * t) : "";
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(apply);
    };

    apply();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      cancelAnimationFrame(frame);
      reset();
    };
  }, [reduce]);

  return {
    heroRef,
    auraRef,
    /** Put on the hero wrapper (it gets will-change: transform). */
    heroClassName: s.depthHero,
    /** Pass to <Aura className>. */
    auraClassName: s.depthAura,
  };
}
