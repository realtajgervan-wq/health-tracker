"use client";

import { useActiveCelebration } from "./RewardProvider";
import { useReducedMotion } from "./useReducedMotion";

// Where celebrations draw. Fixed over the whole viewport with
// pointer-events:none, so a moment never blocks a tap, and above the grain.
// The aria-live region is ALWAYS mounted (live regions only announce changes
// to a region that already exists), so every moment is announced, including
// under reduced motion, where the overlay gets reducedMotion=true and must
// draw only a static final state.

export function CelebrationLayer() {
  const active = useActiveCelebration();
  const reducedMotion = useReducedMotion();

  return (
    <div className="pointer-events-none fixed inset-0 z-[80]">
      {active?.render && (
        <div key={active.id} aria-hidden className="absolute inset-0">
          {active.render({ reducedMotion })}
        </div>
      )}
      <p aria-live="polite" aria-atomic="true" className="sr-only">
        {active?.message ?? ""}
      </p>
    </div>
  );
}
