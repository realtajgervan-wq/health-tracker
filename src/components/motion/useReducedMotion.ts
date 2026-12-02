"use client";

import { useSyncExternalStore } from "react";

// Live media-query hooks for the motion and transparency preferences. Built on
// useSyncExternalStore so they update when the OS setting flips and are
// SSR-safe (false on the server, then the real value after hydration).
// Note: iOS Safari doesn't expose prefers-reduced-transparency, so that hook
// is always false there.

function mediaQueryStore(query: string) {
  const mql = () =>
    typeof window !== "undefined" && typeof window.matchMedia === "function"
      ? window.matchMedia(query)
      : null;
  return {
    subscribe(onChange: () => void) {
      const m = mql();
      m?.addEventListener("change", onChange);
      return () => m?.removeEventListener("change", onChange);
    },
    getSnapshot: () => mql()?.matches ?? false,
    getServerSnapshot: () => false,
  };
}

const motion = mediaQueryStore("(prefers-reduced-motion: reduce)");
const transparency = mediaQueryStore("(prefers-reduced-transparency: reduce)");

export function useReducedMotion(): boolean {
  return useSyncExternalStore(motion.subscribe, motion.getSnapshot, motion.getServerSnapshot);
}

export function useReducedTransparency(): boolean {
  return useSyncExternalStore(
    transparency.subscribe,
    transparency.getSnapshot,
    transparency.getServerSnapshot,
  );
}

/** One-off check outside React (e.g. inside an rAF loop or event handler). */
export function prefersReducedMotion(): boolean {
  return motion.getSnapshot();
}
