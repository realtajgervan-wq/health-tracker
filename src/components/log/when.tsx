"use client";

// Picking WHEN something was eaten: a time (native time wheel plus quick
// "earlier today" chips) and, for Move and Copy, a day. Times are local
// wall-clock strings (lib/log/time.ts). Client only: everything here reads
// the device clock.

import { Clock } from "lucide-react";
import { addDays, dayLabel, todayLocal } from "@/lib/date";
import {
  atClock,
  atMinutes,
  clockOf,
  dayOf,
  formatClock,
  minutesOf,
  nowLocal,
} from "@/lib/log/time";
import { ICON_STROKE } from "@/components/goals/form";

const chip = (on: boolean) =>
  `min-h-11 shrink-0 rounded-full px-4 text-[14px] transition-[color,background-color,transform] duration-[var(--dur-micro)] ease-out active:scale-[0.97] ${
    on ? "bg-white/[0.16] text-white" : "bg-white/[0.05] text-white/70 hover:text-white"
  }`;

/** The default time for logging onto `day`: now if it's today, otherwise
 *  the current clock time on that day. */
export function defaultTimeFor(day: string): string {
  const now = nowLocal();
  return day === dayOf(now) ? now : atClock(day, clockOf(now));
}

/** "Now" when the time is this minute, else "8:15 am". */
export function whenWord(time: string): string {
  return time === nowLocal() ? "Now" : formatClock(time);
}

/**
 * A compact "When" pill: shows the time and opens the native time wheel on
 * tap (the input sits invisibly over the pill, so the OS picker does the
 * work and the tap target is the whole pill).
 */
export function TimePill({
  value,
  onChange,
  className = "",
}: {
  value: string;
  onChange: (time: string) => void;
  className?: string;
}) {
  const day = dayOf(value);
  const relative = dayLabel(day);
  return (
    <label
      className={`relative inline-flex min-h-11 items-center gap-2 rounded-full bg-white/[0.07] pl-3.5 pr-4 text-[15px] text-white has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-accent ${className}`}
    >
      <Clock aria-hidden size={16} strokeWidth={ICON_STROKE} className="text-white/60" />
      <span className="num">
        {relative === "Today" ? whenWord(value) : `${relative}, ${formatClock(value)}`}
      </span>
      <input
        type="time"
        value={clockOf(value)}
        onChange={(e) => e.target.value && onChange(atClock(day, e.target.value))}
        aria-label="Time eaten"
        className="absolute inset-0 cursor-pointer opacity-0"
      />
    </label>
  );
}

const EARLIER: Array<[string, number]> = [
  ["15 min ago", 15],
  ["30 min ago", 30],
  ["1 hr ago", 60],
  ["2 hr ago", 120],
];

const TYPICAL: Array<[string, string]> = [
  ["Morning", "08:00"],
  ["Midday", "12:30"],
  ["Afternoon", "15:30"],
  ["Evening", "18:30"],
];

/**
 * Time on a fixed day: the native time field plus chips. On today the chips
 * are "Now" and "earlier today" offsets; on other days, typical times.
 */
export function TimeField({
  day,
  value,
  onChange,
}: {
  day: string;
  value: string;
  onChange: (time: string) => void;
}) {
  const isToday = day === todayLocal();
  const now = nowLocal();
  const chips: Array<[string, string]> = isToday
    ? [
        ["Now", now],
        ...EARLIER.filter(([, back]) => minutesOf(now) - back >= 0).map(
          ([label, back]) => [label, atMinutes(day, minutesOf(now) - back)] as [string, string],
        ),
      ]
    : TYPICAL.map(([label, clock]) => [label, atClock(day, clock)]);

  return (
    <div>
      <label className="flex items-center gap-3">
        <input
          type="time"
          value={clockOf(value)}
          onChange={(e) => e.target.value && onChange(atClock(day, e.target.value))}
          aria-label="Time eaten"
          className="num h-11 min-w-0 flex-none rounded-control bg-white/[0.06] px-3.5 text-[16px] text-white [color-scheme:dark]"
        />
        <span className="text-[13px] text-white/50">{isToday ? "earlier today" : dayLabel(day)}</span>
      </label>
      <div role="group" aria-label="Quick times" className="-mx-5 mt-3 flex gap-2 overflow-x-auto px-5 [scrollbar-width:none]">
        {chips.map(([label, time]) => (
          <button
            key={label}
            type="button"
            onClick={() => onChange(time)}
            aria-pressed={clockOf(time) === clockOf(value)}
            className={chip(clockOf(time) === clockOf(value))}
          >
            {label}
          </button>
        ))}
      </div>
    </div>
  );
}

/**
 * Day and time for Move and Copy: Yesterday / Today / Tomorrow chips plus any
 * other day from the native date picker, then the time.
 */
export function DayTimePicker({
  value,
  onChange,
}: {
  value: string;
  onChange: (time: string) => void;
}) {
  const today = todayLocal();
  const day = dayOf(value);
  const days: Array<[string, string]> = [
    ["Yesterday", addDays(today, -1)],
    ["Today", today],
    ["Tomorrow", addDays(today, 1)],
  ];
  const other = !days.some(([, d]) => d === day);
  const setDay = (d: string) => onChange(atClock(d, clockOf(value)));

  return (
    <div className="space-y-5">
      <div role="radiogroup" aria-label="Day" className="-mx-5 flex gap-2 overflow-x-auto px-5 [scrollbar-width:none]">
        {days.map(([label, d]) => (
          <button
            key={label}
            type="button"
            role="radio"
            aria-checked={d === day}
            onClick={() => setDay(d)}
            className={chip(d === day)}
          >
            {label}
          </button>
        ))}
        <label className={`relative inline-flex items-center ${chip(other)}`}>
          <span className="num">{other ? dayLabel(day) : "Other day"}</span>
          <input
            type="date"
            value={day}
            onChange={(e) => e.target.value && setDay(e.target.value)}
            aria-label="Pick a day"
            className="absolute inset-0 cursor-pointer opacity-0"
          />
        </label>
      </div>
      <TimeField day={day} value={value} onChange={onChange} />
    </div>
  );
}
