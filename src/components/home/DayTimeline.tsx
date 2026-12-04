"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { scaleProfile } from "@/lib/food/scale";
import type { LogEntryDTO } from "@/lib/log/types";
import { fmt } from "@/components/log/format";
import t from "./today.module.css";

// The day's meals as a plain list directly on the background (no card),
// newest first. Each row: food name, meal and grams, kcal. Rows open the day
// on /log; an optional trailing action (Log again) sits outside the link.

const MEAL_WORD: Record<LogEntryDTO["meal"], string> = {
  breakfast: "Breakfast",
  lunch: "Lunch",
  dinner: "Dinner",
  snack: "Snack",
};

export interface DayTimelineProps {
  /** The day's entries as /api/log returns them (oldest first by id). */
  entries: LogEntryDTO[];
  date: string;
  /** Section heading, e.g. "Meals". */
  title?: string;
  /** An optional per-row action at the row's trailing edge, OUTSIDE the row
   *  link (no nested interactives). */
  rowAction?: (entry: LogEntryDTO) => ReactNode;
  /** Copy: "yet" only makes sense for today. */
  isToday?: boolean;
  className?: string;
}

/** Rows shown before "Show N more": the newest few carry the day. */
const CAP = 5;

export function DayTimeline({
  entries,
  date,
  title = "Meals",
  rowAction,
  isToday = true,
  className = "",
}: DayTimelineProps) {
  const [showAll, setShowAll] = useState(false);
  const newestFirst = [...entries].reverse();
  const hiddenCount = Math.max(0, newestFirst.length - CAP);
  const visible = showAll ? newestFirst : newestFirst.slice(0, CAP);

  return (
    <section aria-labelledby="day-timeline-title" className={className}>
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="day-timeline-title" className={t.sectionTitle}>
          {title}
        </h2>
        {entries.length > 0 && (
          <p className={`num ${t.sectionMeta}`}>
            {entries.length} {entries.length === 1 ? "item" : "items"}
          </p>
        )}
      </div>

      {newestFirst.length === 0 ? (
        <p className="mt-3 text-[15px] leading-relaxed text-[var(--today-text-2)]">
          {isToday ? "No meals logged yet." : "No meals logged this day."}{" "}
          <Link
            href={`/log?date=${date}&add=1`}
            className={`${t.press} inline-flex min-h-11 items-center font-medium text-accent`}
          >
            {isToday ? "Add your first." : "Add one."}
          </Link>
        </p>
      ) : (
        <ol className="-mx-3 mt-2">
          {visible.map((entry) => {
            const kcal = scaleProfile(entry.food.per100g, entry.gramsConsumed).energy_kcal;
            return (
              <li key={entry.id} className="flex items-center">
                <Link
                  href={`/log?date=${date}`}
                  className={`${t.press} ${t.row} flex min-h-[60px] min-w-0 flex-1 items-center gap-4 px-3 py-2.5`}
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[16px] leading-snug text-white">
                      {entry.food.name}
                    </span>
                    <span className="num mt-0.5 block text-[13px] text-[var(--today-text-3)]">
                      {MEAL_WORD[entry.meal]} · {fmt(Math.round(entry.gramsConsumed))} g
                    </span>
                  </span>
                  <span className="num shrink-0 text-[16px] font-light text-white">
                    {kcal === null ? "—" : fmt(Math.round(kcal))}
                    <span className="ml-1 text-[13px] text-[var(--today-text-3)]">kcal</span>
                  </span>
                </Link>
                {rowAction && (
                  <div className="shrink-0 opacity-60 transition-opacity hover:opacity-100">
                    {rowAction(entry)}
                  </div>
                )}
              </li>
            );
          })}
        </ol>
      )}

      {hiddenCount > 0 && (
        <button
          type="button"
          onClick={() => setShowAll((v) => !v)}
          aria-expanded={showAll}
          className={`${t.press} mt-1 inline-flex min-h-11 items-center text-[15px] font-medium text-accent`}
        >
          {showAll ? "Show fewer" : `Show ${hiddenCount} more`}
        </button>
      )}
    </section>
  );
}
