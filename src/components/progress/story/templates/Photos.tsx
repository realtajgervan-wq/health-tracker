"use client";

// The week's progress photos as a fanned stack: tap the top one to send it to
// the back. Neutral: a date on each, no comparison and no comment on bodies.

import { useState, type CSSProperties } from "react";
import type { PhotoDTO } from "@/lib/biometrics/photo-types";
import { shortDay } from "@/lib/date";
import { SlideHeading, Rise } from "../parts";
import ps from "../story.module.css";
import t from "./templates.module.css";

const FAN = [-5, 4, -2, 6];

export function PhotosSlide({ photos, year }: { photos: PhotoDTO[]; year: number }) {
  const [order, setOrder] = useState(() => photos.map((_, i) => i));
  const top = order[0];

  return (
    <div>
      <SlideHeading kicker="This week" title={photos.length === 1 ? "A photo for the record" : `${photos.length} photos for the record`} />
      <div className="relative mx-auto mt-10 aspect-[3/4] w-[68%] max-w-[260px]">
        {[...order].reverse().map((idx) => {
          const depth = order.indexOf(idx);
          const p = photos[idx];
          return (
            <button
              key={p.id}
              type="button"
              tabIndex={depth === 0 ? 0 : -1}
              aria-hidden={depth !== 0}
              aria-label={`Photo from ${shortDay(p.date, year)}. Show the next one`}
              onClick={() => setOrder((o) => [...o.slice(1), o[0]])}
              className={t.card}
              style={
                {
                  "--i": idx,
                  transform: `translate3d(${depth * 10}px, ${depth * -8}px, 0) rotate(${FAN[depth % FAN.length] * (depth ? 1 : 0.4)}deg) scale(${1 - depth * 0.05})`,
                  opacity: depth > 3 ? 0 : 1,
                  zIndex: 10 - depth,
                } as CSSProperties
              }
            >
              {p.url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={p.url} alt="" draggable={false} className="h-full w-full object-cover" />
              ) : (
                <span className="grid h-full w-full place-items-center bg-white/[0.08] text-[13px] text-white/50">
                  {shortDay(p.date, year)}
                </span>
              )}
              <span className="num absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/55 to-transparent px-3 pb-2.5 pt-6 text-left text-[13px] text-white">
                {shortDay(p.date, year)}
              </span>
            </button>
          );
        })}
      </div>
      {photos.length > 1 && (
        <Rise i={6} className="mt-6 text-center">
          <p className={`${ps.ink} text-[14px] text-white/55`} aria-live="polite">
            Tap to flip through · {top + 1} of {photos.length}
          </p>
        </Rise>
      )}
    </div>
  );
}
