import type { Ref } from "react";
import s from "./home.module.css";

// The back layer of the home hero (DESIGN-v2 §Home screen graphics, item 1): a
// large soft glow behind the ring, tinted by the day's state. Three stacked
// radial-gradient layers (teal, indigo, amber); a state change crossfades
// their OPACITY over ~800ms. No filter blur: the gradients are the softness.
// The wrapper breathes (8s, opacity 0.85-1), the app's only ambient loop.

/** track = on track / default, locked = day locked, warm = nearing a ceiling. */
export type AuraState = "track" | "locked" | "warm";

export function Aura({
  state,
  ref,
  className = "",
}: {
  state: AuraState;
  /** The scroll-depth hook dims this element (opacity only). */
  ref?: Ref<HTMLDivElement>;
  className?: string;
}) {
  return (
    <div ref={ref} aria-hidden className={`${s.aura} ${className}`}>
      <div className={s.breath}>
        <div className={`${s.layer} ${s.teal}`} data-on={state === "track"} />
        <div className={`${s.layer} ${s.indigo}`} data-on={state === "locked"} />
        <div className={`${s.layer} ${s.warm}`} data-on={state === "warm"} />
      </div>
    </div>
  );
}
