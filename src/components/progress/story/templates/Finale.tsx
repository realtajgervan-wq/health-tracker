"use client";

// The closing slide: the week's grade (lib/progress/wrapped weekGrade, which
// is encouraging by design and absent on an empty week), its top moments as
// chips, a soft chime if sound is on, and Done. The camera pulls back wide.

import { useEffect, type CSSProperties } from "react";
import type { WeekGrade } from "@/lib/progress/wrapped";
import { playChime } from "@/components/motion/sound";
import { Rise, SlideHeading } from "../parts";
import ps from "../story.module.css";
import t from "./templates.module.css";

export function FinaleSlide({
  grade,
  chips,
  onClose,
  onReplay,
}: {
  grade: WeekGrade | null;
  chips: string[];
  onClose: () => void;
  onReplay: () => void;
}) {
  useEffect(() => {
    const id = setTimeout(playChime, 500);
    return () => clearTimeout(id);
  }, []);

  return (
    <div className={ps.ink}>
      <SlideHeading kicker="That's a wrap" title={grade ? grade.label : "That's your week"} />
      {grade && grade.letter !== "—" && (
        <div className="mt-8 flex items-end gap-4">
          <p className={`${t.grade} text-[8rem] font-extralight leading-[0.85] tracking-[-0.05em] text-white`}>{grade.letter}</p>
          <Rise i={5} className="pb-3">
            <p className="num text-[19px] font-light text-white/70">
              {grade.score}
              <span className="text-white/40">/100</span>
            </p>
          </Rise>
        </div>
      )}
      {chips.length > 0 && (
        <ul className="mt-10 flex flex-wrap gap-2" aria-label="This week's highlights">
          {chips.map((c, i) => (
            <li
              key={c}
              className={`${t.finaleChip} rounded-full bg-white/[0.13] px-4 py-2 text-[14px] text-white backdrop-blur-md`}
              style={{ "--i": i } as CSSProperties}
            >
              {c}
            </li>
          ))}
        </ul>
      )}
      <Rise i={9} className="mt-12 flex gap-3">
        <button
          type="button"
          onClick={onReplay}
          className="inline-flex min-h-12 flex-1 items-center justify-center rounded-full bg-white/[0.12] text-[15px] font-medium text-white backdrop-blur-md active:scale-[0.97]"
        >
          Watch again
        </button>
        <button
          type="button"
          onClick={onClose}
          className="inline-flex min-h-12 flex-1 items-center justify-center rounded-full bg-white text-[15px] font-medium text-[#0b0f14] active:scale-[0.97]"
        >
          Done
        </button>
      </Rise>
      <Rise i={10} className="mt-4">
        <p className="text-center text-[13px] text-white/45">A new one is ready every week, from Today or Trends.</p>
      </Rise>
    </div>
  );
}
