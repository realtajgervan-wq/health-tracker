"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { scaleProfile } from "@/lib/food/scale";
import type { LogEntryDTO } from "@/lib/log/types";
import { fmt } from "@/components/log/format";
import { GlassCard } from "@/components/ui/Glass";
import s from "./feed.module.css";

// Day timeline (DESIGN-v2 §Home item 6): the day's meals as a vertical line of
// soft glowing nodes, newest first. Each row: food name, meal + grams, kcal
// and a tiny stacked P/C/F bar (energy share, in the macro hues). Rows open
// the day on /log.

const MEAL_WORD: Record<LogEntryDTO["meal"], string> = {
  breakfast: "Breakfast",
  lunch: "Lunch",
  dinner: "Dinner",
  snack: "Snack",
};

/** Energy share of protein / carbs / fat (4/4/9 kcal per g); null if no macro data. */
function macroSplit(p: number | null, c: number | null, f: number | null) {
  const pe = (p ?? 0) * 4;
  const ce = (c ?? 0) * 4;
  const fe = (f ?? 0) * 9;
  const total = pe + ce + fe;
  if (total <= 0) return null;
  return { p: pe / total, c: ce / total, f: fe / total };
}

function MacroBar({ entry }: { entry: LogEntryDTO }) {
  const n = scaleProfile(entry.food.per100g, entry.gramsConsumed);
  const split = macroSplit(n.protein_g, n.carbs_g, n.fat_g);
  if (!split) return <span aria-hidden className="block h-1 w-12 rounded-full bg-white/5" />;
  return (
    <span
      role="img"
      aria-label={`${fmt(n.protein_g ?? 0)} g protein, ${fmt(n.carbs_g ?? 0)} g carbs, ${fmt(n.fat_g ?? 0)} g fat`}
      className="flex h-1 w-12 gap-px overflow-hidden rounded-full"
    >
      <span className="h-full bg-protein" style={{ width: `${split.p * 100}%` }} />
      <span className="h-full bg-carbs" style={{ width: `${split.c * 100}%` }} />
      <span className="h-full bg-fat" style={{ width: `${split.f * 100}%` }} />
    </span>
  );
}

export interface DayTimelineProps {
  /** The day's entries as /api/log returns them (oldest first by id). */
  entries: LogEntryDTO[];
  date: string;
  /** Card heading, e.g. "Today's meals". */
  title?: string;
  /**
   * SLICE 4 HOOK ("Log again"): an optional per-row action rendered at the
   * row's trailing edge, OUTSIDE the row link (no nested interactives).
   */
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
    <GlassCard as="section" aria-labelledby="day-timeline-title" className={className}>
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="day-timeline-title" className="text-body font-medium text-text">
          {title}
        </h2>
        {entries.length > 0 && (
          <p className="num text-label text-text-muted">
            {entries.length} {entries.length === 1 ? "item" : "items"}
          </p>
        )}
      </div>

      {newestFirst.length === 0 ? (
        <p className="mt-3 text-body text-text-muted">
          {isToday ? "No meals logged yet." : "No meals logged this day."}{" "}
          <Link
            href={`/log?date=${date}&add=1`}
            className="inline-flex min-h-11 items-center rounded-control font-medium text-accent hover:text-accent-press"
          >
            {isToday ? "Add your first." : "Add one."}
          </Link>
        </p>
      ) : (
        <ol className={`${s.timeline} -mx-2 mt-2`}>
          {visible.length > 1 && <span aria-hidden className={s.rail} />}
          {visible.map((entry, i) => {
            const kcal = scaleProfile(entry.food.per100g, entry.gramsConsumed).energy_kcal;
            return (
              <li key={entry.id} className="flex items-center gap-1">
                <Link
                  href={`/log?date=${date}`}
                  className={`${s.row} flex min-h-14 min-w-0 flex-1 items-center gap-3.5 px-2 py-2`}
                >
                  <span aria-hidden className={s.node} data-recent={i === 0} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-body text-text">
                      {entry.food.name}
                    </span>
                    <span className="num mt-0.5 block text-label text-text-muted">
                      {MEAL_WORD[entry.meal]} · {fmt(Math.round(entry.gramsConsumed))} g
                    </span>
                  </span>
                  <span className="flex shrink-0 flex-col items-end gap-1.5">
                    <span className="num text-body text-text">
                      {kcal === null ? "—" : fmt(Math.round(kcal))}
                      <span className="ml-1 font-mono text-micro uppercase tracking-[0.08em] text-text-faint">
                        kcal
                      </span>
                    </span>
                    <MacroBar entry={entry} />
                  </span>
                </Link>
                {rowAction && <div className="shrink-0">{rowAction(entry)}</div>}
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
          className="-mx-2 mt-1 inline-flex min-h-11 items-center rounded-control px-2 text-label font-medium text-accent hover:text-accent-press"
        >
          {showAll ? "Show fewer" : `Show ${hiddenCount} more`}
        </button>
      )}
    </GlassCard>
  );
}
