"use client";

import { bigThing, type BigThingInput } from "@/lib/home/bigThing";
import s from "./today.module.css";

// "One big thing": the day's headline, set directly on the background under
// the ring, the way the reference sets "Go get 'em" and its copy (no card).
// Copy selection lives in lib/home/bigThing.ts (pure + tested). Calm and
// factual, never about weight or restriction.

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
    <section aria-label={label} className={`text-center ${className}`}>
      <h2 className={s.headline}>{thing.title}</h2>
      {thing.detail && <p className={`num ${s.headlineDetail}`}>{thing.detail}</p>}
    </section>
  );
}
