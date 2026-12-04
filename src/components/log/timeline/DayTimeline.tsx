"use client";

import { useState } from "react";
import { scaleProfile, sumProfiles } from "@/lib/food/scale";
import { groupMoments, MOMENT_WORD, type Moment } from "@/lib/log/moments";
import { formatClock } from "@/lib/log/time";
import { QUICK_NAME } from "@/lib/food/quick";
import type { LogEntryDTO } from "@/lib/log/types";
import { FoodIcon } from "@/components/food/FoodIcon";
import { fmt } from "@/components/log/format";
import { isFresh } from "@/components/log/fresh";
import { useAddFlow } from "@/components/log/AddFlow";
import t from "@/components/home/today.module.css";
import { EntrySheet } from "./EntrySheet";
import { MomentSheet } from "./MomentSheet";
import s from "./timeline.module.css";

// The day's food on a vertical timeline, in the order it was eaten, each row
// with its time. Entries eaten close together form one eating moment with a
// soft time-of-day name (Morning, Midday, Evening) rather than a fixed meal
// slot. Tap a row to change its amount or time, move, copy or delete it; tap
// a moment's label to copy, move or re-log the whole moment.

export function DayTimeline({
  entries,
  date,
  isToday = true,
  className = "",
}: {
  /** The day's entries as /api/log returns them. */
  entries: LogEntryDTO[];
  date: string;
  /** Copy: "yet" only makes sense for today. */
  isToday?: boolean;
  className?: string;
}) {
  const { openAdd } = useAddFlow();
  const [openEntry, setOpenEntry] = useState<string | null>(null);
  const [openMoment, setOpenMoment] = useState<string | null>(null);
  const moments = groupMoments(entries);
  const entry = entries.find((e) => e.id === openEntry) ?? null;
  const moment = moments.find((m) => m.key === openMoment) ?? null;

  return (
    <section aria-labelledby="day-timeline-title" className={className}>
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="day-timeline-title" className={t.sectionTitle}>
          Timeline
        </h2>
        {entries.length > 0 && (
          <p className={`num ${t.sectionMeta}`}>
            {entries.length} {entries.length === 1 ? "item" : "items"}
          </p>
        )}
      </div>

      {moments.length === 0 ? (
        <p className="mt-3 text-[15px] leading-relaxed text-[var(--today-text-2)]">
          {isToday ? "Nothing logged yet." : "Nothing logged this day."}{" "}
          <button
            type="button"
            onClick={() => openAdd({ date })}
            className={`${t.press} inline-flex min-h-11 items-center font-medium text-accent`}
          >
            {isToday ? "Add your first." : "Add something."}
          </button>
        </p>
      ) : (
        <ol className={`-mx-3 mt-2 ${s.list}`}>
          {moments.map((m) => (
            <MomentGroup
              key={m.key}
              moment={m}
              onOpenMoment={() => setOpenMoment(m.key)}
              onOpenEntry={setOpenEntry}
            />
          ))}
        </ol>
      )}

      <EntrySheet entry={entry} onClose={() => setOpenEntry(null)} />
      <MomentSheet moment={moment} onClose={() => setOpenMoment(null)} />
    </section>
  );
}

/** "8:15 am · 150 g"; a quick add has no grams: "8:15 am" (· Quick add when named). */
export function entryDetail(entry: LogEntryDTO): string {
  const time = formatClock(entry.loggedAt);
  if (entry.food.source === "quick") {
    return entry.food.name === QUICK_NAME ? time : `${time} · ${QUICK_NAME}`;
  }
  return `${time} · ${fmt(Math.round(entry.gramsConsumed))} g`;
}

function kcalOf(entries: LogEntryDTO[]): number | null {
  return sumProfiles(entries.map((e) => scaleProfile(e.food.per100g, e.gramsConsumed))).energy_kcal;
}

function MomentGroup({
  moment,
  onOpenMoment,
  onOpenEntry,
}: {
  moment: Moment<LogEntryDTO>;
  onOpenMoment: () => void;
  onOpenEntry: (id: string) => void;
}) {
  const kcal = kcalOf(moment.entries);
  const word = MOMENT_WORD[moment.part];
  const span =
    moment.start === moment.end
      ? formatClock(moment.start)
      : `${formatClock(moment.start)} – ${formatClock(moment.end)}`;
  return (
    <li className={s.moment}>
      <button
        type="button"
        onClick={onOpenMoment}
        aria-label={`${word}, ${span}, ${moment.entries.length} ${moment.entries.length === 1 ? "item" : "items"}. Copy or move this meal`}
        className={s.head}
      >
        <span aria-hidden className={s.dot} />
        <span className="min-w-0 flex-1">
          <span className={s.word}>{word}</span>
          <span className={`num ml-2 ${s.when}`}>{span}</span>
        </span>
        {moment.entries.length > 1 && (
          <span className={`num shrink-0 ${s.when}`}>{fmt(kcal === null ? null : Math.round(kcal))} kcal</span>
        )}
      </button>
      <ul>
        {moment.entries.map((entry) => (
          <EntryLine key={entry.id} entry={entry} onOpen={() => onOpenEntry(entry.id)} />
        ))}
      </ul>
    </li>
  );
}

function EntryLine({ entry, onOpen }: { entry: LogEntryDTO; onOpen: () => void }) {
  // Read once at mount: only rows that mount right after being added animate.
  const [fresh] = useState(() => isFresh(entry.id));
  const kcal = scaleProfile(entry.food.per100g, entry.gramsConsumed).energy_kcal;
  return (
    <li className={fresh ? s.fresh : undefined}>
      <button type="button" onClick={onOpen} className={s.row}>
        <FoodIcon food={entry.food} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[16px] leading-snug text-white">{entry.food.name}</span>
          <span className="num mt-0.5 block text-[13px] text-[var(--today-text-3)]">{entryDetail(entry)}</span>
        </span>
        <span className="num shrink-0 text-[16px] font-light text-white">
          {kcal === null ? "—" : fmt(Math.round(kcal))}
          <span className="ml-1 text-[13px] text-[var(--today-text-3)]">kcal</span>
        </span>
      </button>
    </li>
  );
}
