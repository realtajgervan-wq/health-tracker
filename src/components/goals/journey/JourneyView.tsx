"use client";

// The Goals tab's content: how far you've come (src/lib/journey). Type set on
// the scenery photo like Today, no cards: a hero day count, the weight
// journey as one thin line toward your target, three showing-up figures,
// then-vs-now, and milestones. Numbers count up once; reduced motion snaps.
//
// Guardrails: weight progress is toward the user's own target, drawn in
// white (never coloured by direction), with factual pace words. Milestones
// count showing up.

import Link from "next/link";
import { ChevronRight, Play } from "lucide-react";
import { shortDay } from "@/lib/date";
import { kgToLb } from "@/lib/weight";
import { paceWords, type Journey, type WeightJourney } from "@/lib/journey/journey";
import { fmt } from "@/components/log/format";
import { useCountUp } from "@/components/ui/useCountUp";
import { ICON_STROKE } from "@/components/goals/form";
import s from "@/components/ui/screen.module.css";

const COUNT_MS = 1100;

function Count({ value, decimals = 0 }: { value: number; decimals?: number }) {
  const v = useCountUp(value, COUNT_MS);
  return <>{fmt(Math.abs(v - value) < 1e-6 ? value : v, decimals)}</>;
}

const pct = (v: number) => `${Math.round(v * 100)}%`;

export function JourneyView({
  j,
  today,
  onPlay,
}: {
  j: Journey;
  today: string;
  onPlay: () => void;
}) {
  const year = Number(today.slice(0, 4));

  if (!j.startedOn) {
    return (
      <section className="mt-16 text-center">
        <p className={`num ${s.bigNumber}`}>Day 1</p>
        <p className={`${s.bigLabel} mt-4 text-balance`}>
          starts with your first logged meal. Your progress toward your goals shows up here.
        </p>
      </section>
    );
  }

  return (
    <>
      {/* Hero: one calm number. */}
      <section aria-label="Your journey" className="mt-12 text-center">
        <p className={`num ${s.bigNumber}`}>
          <span className="sr-only">Day </span>
          <span aria-hidden className="mr-3 text-[34px] font-light tracking-[-0.02em] text-white/70">
            Day
          </span>
          <Count value={j.dayNumber} />
        </p>
        <p className={`${s.bigLabel} mt-3`}>since you started · {shortDay(j.startedOn, year)}</p>
        <button
          type="button"
          onClick={onPlay}
          className={`${s.press} mt-7 inline-flex min-h-11 items-center gap-2 rounded-full bg-white/[0.14] px-5 text-[15px] font-medium text-white shadow-[0_10px_30px_-12px_rgb(0_0_0/0.6)] hover:bg-white/[0.2]`}
        >
          <Play aria-hidden size={14} strokeWidth={2} className="fill-current" />
          Play your story
        </button>
      </section>

      <div className="mt-16 space-y-14">
        <WeightSection w={j.weight} year={year} />

        {/* Showing up: three figures in one quiet row (Today's macro row). */}
        <section aria-labelledby="showing-up">
          <h2 id="showing-up" className={s.sectionTitle}>
            Showing up
          </h2>
          <dl className="mt-4 grid grid-cols-3 gap-6">
            <Figure label="Days logged" value={j.daysLogged} />
            <Figure label="Longest streak" value={j.longestStreak} unit={j.longestStreak === 1 ? "day" : "days"} />
            <Figure label="Days locked" value={j.daysLocked} />
          </dl>
          {j.currentStreak > 1 && (
            <p className={`${s.figureLabel} mt-4`}>
              On a {j.currentStreak}-day streak right now.
            </p>
          )}
        </section>

        {j.thenNow && (
          <section aria-labelledby="then-now">
            <div className="flex items-baseline justify-between">
              <h2 id="then-now" className={s.sectionTitle}>
                Then and now
              </h2>
              <span className={s.sectionMeta}>first month · last month</span>
            </div>
            <div className="mt-4 space-y-5">
              {j.thenNow.protein && (
                <ThenNowRow label="Days protein was met" then={j.thenNow.protein.then} now={j.thenNow.protein.now} />
              )}
              {j.thenNow.micros && (
                <ThenNowRow label="Micronutrients covered" then={j.thenNow.micros.then} now={j.thenNow.micros.now} />
              )}
            </div>
          </section>
        )}

        <Milestones j={j} year={year} />
      </div>
    </>
  );
}

function Figure({ label, value, unit }: { label: string; value: number; unit?: string }) {
  return (
    <div>
      <dt className={s.figureLabel}>{label}</dt>
      <dd className={`num ${s.figure} mt-1.5`}>
        <Count value={value} />
        {unit && <span className="ml-1 text-[13px] text-white/45">{unit}</span>}
      </dd>
    </div>
  );
}

/** Weight toward the user's own target: start on the left, target on the
 *  right, a white fill to "now" and one accent dot. Never coloured by which
 *  way the scale moved. */
function WeightSection({ w, year }: { w: WeightJourney | null; year: number }) {
  if (!w) {
    return (
      <section aria-labelledby="weight-journey">
        <h2 id="weight-journey" className={s.sectionTitle}>
          Weight
        </h2>
        <Link
          href="/settings"
          className={`${s.press} ${s.row} -mx-2 mt-2 flex min-h-12 items-center justify-between gap-3 px-2`}
        >
          <span className="text-[15px] text-white/70">Set a target weight to see your pace</span>
          <ChevronRight aria-hidden size={18} strokeWidth={ICON_STROKE} className="text-white/45" />
        </Link>
      </section>
    );
  }

  return <WeightJourneyBody w={w} year={year} />;
}

function WeightJourneyBody({ w, year }: { w: WeightJourney; year: number }) {
  const lb = (kg: number) => fmt(kgToLb(kg), 1);
  const covered = fmt(kgToLb(w.coveredKg), 1);
  const total = fmt(kgToLb(w.totalKg), 1);
  const fill = useFill(w.fraction);

  return (
    <section aria-labelledby="weight-journey">
      <div className="flex items-baseline justify-between">
        <h2 id="weight-journey" className={s.sectionTitle}>
          Weight
        </h2>
        <span className={s.sectionMeta}>target {lb(w.goalKg)} lb</span>
      </div>

      <p className="mt-4 flex items-baseline gap-2">
        <span className={`num ${s.figure} text-[34px]`}>
          <Count value={kgToLb(w.coveredKg)} decimals={1} />
        </span>
        <span className="text-[15px] text-white/60">
          of {total} lb toward {lb(w.goalKg)}
        </span>
      </p>

      <div
        role="img"
        aria-label={`${covered} of ${total} pounds toward a target of ${lb(w.goalKg)} pounds.`}
        className="relative mt-5 h-6"
      >
        <div className={`${s.line} absolute inset-x-0 top-1/2 -translate-y-1/2`}>
          <div className={s.lineFill} style={{ transform: `scaleX(${fill})` }} />
        </div>
        <span
          aria-hidden
          className="absolute top-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-accent shadow-[0_0_0_4px_rgb(154_219_228/0.18)]"
          style={{ left: `${fill * 100}%` }}
        />
      </div>
      <div className="mt-1 flex justify-between text-[13px] text-white/45">
        <span className="num">{lb(w.startKg)} lb at the start</span>
        <span className="num">{lb(w.nowKg)} lb on the trend now</span>
      </div>

      <p className="mt-5 text-[15px] leading-snug text-white/80">
        {w.reached
          ? "You're at your target weight."
          : w.pace
            ? paceWords(w.pace.status)
            : "A few more weigh-ins and your pace shows up here."}
        {w.projectedOn && (
          <span className="text-white/55"> · around {shortDay(w.projectedOn, year)} at this pace</span>
        )}
      </p>
      {w.pace && w.pace.planKgPerWeek !== null && !w.reached && (
        <p className="num mt-1 text-[13px] text-white/45">
          Last 4 weeks {fmt(kgToLb(Math.abs(w.pace.kgPerWeek)), 1)} lb/week · plan{" "}
          {fmt(kgToLb(w.pace.planKgPerWeek), 1)} lb/week
        </p>
      )}
    </section>
  );
}

/** The line's eased fill, shared by the bar and its dot. */
function useFill(target: number): number {
  return Math.min(Math.max(useCountUp(target, COUNT_MS), 0), 1);
}

function ThenNowRow({ label, then, now }: { label: string; then: number; now: number }) {
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-[15px] text-white/85">{label}</span>
        <span className="num text-[15px] text-white">
          <span className="text-white/45">{pct(then)}</span>
          <span aria-hidden className="mx-1.5 text-white/35">
            →
          </span>
          <span className="sr-only"> then, now </span>
          {pct(now)}
        </span>
      </div>
      <div className="mt-2.5 grid grid-cols-2 gap-2">
        <div className={s.line}>
          <div className={s.lineFill} style={{ transform: `scaleX(${Math.min(then, 1)})`, opacity: 0.45 }} />
        </div>
        <div className={s.line}>
          <div className={s.lineFill} style={{ transform: `scaleX(${Math.min(now, 1)})` }} />
        </div>
      </div>
    </div>
  );
}

function Milestones({ j, year }: { j: Journey; year: number }) {
  // Newest first; the list stays short.
  const reached = [...j.milestones].reverse().slice(0, 5);
  return (
    <section aria-labelledby="milestones">
      <div className="flex items-baseline justify-between">
        <h2 id="milestones" className={s.sectionTitle}>
          Milestones
        </h2>
        <span className={s.sectionMeta}>{j.milestones.length} reached</span>
      </div>
      <ul className={`mt-2 ${s.divided}`}>
        {j.next && (
          <li className="flex min-h-14 items-center gap-3.5 py-2">
            <span aria-hidden className="h-2.5 w-2.5 shrink-0 rounded-full shadow-[inset_0_0_0_1.5px_rgb(255_255_255/0.45)]" />
            <span className="min-w-0 flex-1">
              <span className="block text-[15px] text-white">Next: {j.next.label}</span>
              <span className="block text-[13px] text-white/50">{j.next.remaining}</span>
            </span>
            <span className={`${s.line} w-16 shrink-0`}>
              <span className={`${s.lineFill} block`} style={{ transform: `scaleX(${j.next.fraction})` }} />
            </span>
          </li>
        )}
        {reached.map((m) => (
          <li key={m.id} className="flex min-h-14 items-center gap-3.5 py-2">
            <span aria-hidden className="h-2.5 w-2.5 shrink-0 rounded-full bg-accent" />
            <span className="min-w-0 flex-1 text-[15px] text-white/90">{m.label}</span>
            {m.date && <span className="num shrink-0 text-[13px] text-white/45">{shortDay(m.date, year)}</span>}
          </li>
        ))}
      </ul>
    </section>
  );
}
