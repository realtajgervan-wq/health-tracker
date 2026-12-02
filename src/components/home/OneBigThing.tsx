"use client";

import { bigThing, type BigThingInput } from "@/lib/home/bigThing";
import s from "./feed.module.css";

// "One big thing" (DESIGN-v2 §Home item 5): the single most useful line right
// now, at the top of the feed: the day's headline (tinted glass, 24px light). Copy selection lives in lib/home/bigThing.ts
// (pure + tested); this is only the card. Calm and factual, never about
// weight or restriction.

export function OneBigThing({
  hour,
  className = "",
  ...input
}: Omit<BigThingInput, "hour"> & {
  /** Local hour; defaults to now (the card is client-only, after data loads). */
  hour?: number;
  className?: string;
}) {
  const thing = bigThing({ ...input, hour: hour ?? new Date().getHours() });
  const label = input.isToday ? "Today's focus" : "Day summary";

  return (
    <section
      aria-label={label}
      aria-live="polite"
      data-locked={input.locked}
      className={`glass ${s.focus} px-5 py-5 ${className}`}
    >
      <h2 className="text-h1 font-light tracking-tight text-text">{thing.title}</h2>
      {thing.detail && <p className="num mt-1.5 text-body text-text-muted">{thing.detail}</p>}
    </section>
  );
}
