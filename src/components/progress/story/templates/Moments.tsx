"use client";

// The Weekly Wrapped's moment templates (src/lib/wrapped/moments): one
// component per template, each with its own motion and, where it helps, a
// small interaction (guess the number, tap a day, hold to compare). All
// copy and numbers come from the Moment; nothing here decides what to say.
//
// Guardrails: neutral moments (weight, the coach's follow-through) never get
// the spark burst, bloom or accent; the guess never scolds a wrong answer.

import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import type { Moment } from "@/lib/wrapped/moments";
import { kgToLb } from "@/lib/weight";
import { shortDay } from "@/lib/date";
import { fmt } from "@/components/log/format";
import { Particles } from "@/components/home/Particles";
import { playTick } from "@/components/motion/sound";
import { useReducedMotion } from "@/components/motion/useReducedMotion";
import { useCountUp } from "@/components/ui/useCountUp";
import { Kinetic, Rise, SlideHeading, Unit } from "../parts";
import ps from "../story.module.css";
import t from "./templates.module.css";

/** When the hero number starts counting, after the heading has risen. */
const COUNT_DELAY_MS = 520;
const COUNT_MS = 1300;

/** A count that waits for the heading, then runs; snaps under reduced motion. */
function useDelayedCount(value: number, delay = COUNT_DELAY_MS, ms = COUNT_MS): number {
  const reduced = useReducedMotion();
  const [target, setTarget] = useState(0);
  useEffect(() => {
    const id = setTimeout(() => setTarget(value), reduced ? 0 : delay);
    return () => clearTimeout(id);
  }, [value, delay, reduced]);
  const v = useCountUp(target, ms);
  return Math.abs(v - value) < 1e-6 ? value : v;
}

/** True once the count has landed (immediately under reduced motion). */
function useLanded(delay = COUNT_DELAY_MS + COUNT_MS): boolean {
  const reduced = useReducedMotion();
  const [landed, setLanded] = useState(false);
  useEffect(() => {
    const id = setTimeout(() => setLanded(true), reduced ? 0 : delay);
    return () => clearTimeout(id);
  }, [delay, reduced]);
  return landed;
}

const BURST = ["#ffffff", "var(--color-accent)", "#ffffff", "rgb(255 236 200)"] as const;

// ------------------------------------------------------------------ counter

export function CounterSlide({ m }: { m: Moment }) {
  const f = m.figure!;
  const shown = useDelayedCount(f.value);
  const landed = useLanded();
  const numRef = useRef<HTMLSpanElement>(null);
  const [origin, setOrigin] = useState<{ x: number; y: number } | null>(null);

  useEffect(() => {
    if (!landed || !m.celebrate) return;
    playTick();
    const el = numRef.current;
    if (el) setOrigin({ x: el.offsetWidth / 2, y: el.offsetHeight / 2 });
  }, [landed, m.celebrate]);

  return (
    <div>
      <SlideHeading kicker={m.kicker} title={m.title} />
      <Rise i={3} className="mt-12">
        <div className={`${t.figure} ${ps.ink}`} data-landed={landed}>
          {m.celebrate && <span aria-hidden className={t.bloom} />}
          <span ref={numRef} className={`num ${t.figureNum} relative text-[6.5rem] font-extralight leading-none tracking-[-0.045em] text-white`}>
            {fmt(shown, f.decimals ?? 0)}
            {origin && <Particles x={origin.x} y={origin.y} count={18} distance={[50, 120]} durationMs={1000} colors={BURST} />}
          </span>
          {f.of != null && <span className="num text-[2.25rem] font-extralight text-white/40">/{f.of}</span>}
          {f.unit && <Unit>{f.unit}</Unit>}
        </div>
        {f.of === 7 && (
          <div aria-hidden className="mt-6 flex gap-2.5">
            {Array.from({ length: 7 }, (_, i) => (
              <span key={i} className={t.dot} data-on={shown >= i + 0.6} />
            ))}
          </div>
        )}
      </Rise>
      {m.detail && (
        <Rise i={6} className="mt-8">
          <p className={`${ps.ink} max-w-[32ch] text-[17px] leading-relaxed text-white/80`}>{m.detail}</p>
        </Rise>
      )}
    </div>
  );
}

// -------------------------------------------------------------------- guess

export type GuessState = number | "skip" | null;

function reaction(guess: GuessState, answer: number): string {
  if (guess === "skip" || guess === null) return "";
  if (guess === answer) return "Spot on. You know your week.";
  if (answer > guess) return "Even better than you thought.";
  return `Close. It was ${answer}, and every one of them counts.`;
}

export function GuessSlide({
  m,
  guess,
  onGuess,
}: {
  m: Moment;
  guess: GuessState;
  onGuess: (g: GuessState) => void;
}) {
  const g = m.guess!;
  const done = guess !== null;

  return (
    <div>
      <SlideHeading kicker={m.kicker} title={g.question} />
      <div className="mt-10 grid grid-cols-4 gap-3" role="group" aria-label="Your guess">
        {Array.from({ length: g.max + 1 }, (_, n) => (
          <button
            key={n}
            type="button"
            className={`num ${t.chip}`}
            style={{ "--i": n } as CSSProperties}
            disabled={done && n !== g.answer && n !== guess}
            data-picked={done && n === guess}
            data-answer={done && n === g.answer}
            aria-pressed={n === guess}
            onClick={() => !done && onGuess(n)}
          >
            {n}
          </button>
        ))}
      </div>

      {done ? (
        <div className={`${t.reveal} ${ps.ink} mt-9`} aria-live="polite">
          <p className="num text-[3.5rem] font-extralight leading-none text-white">
            {g.answer}
            <Unit>{g.answer === 1 ? g.unit.replace(/s$/, "") : g.unit}</Unit>
          </p>
          {reaction(guess, g.answer) && (
            <p className="mt-3 text-[19px] font-light leading-snug text-white/85">{reaction(guess, g.answer)}</p>
          )}
        </div>
      ) : (
        <Rise i={8} className="mt-8">
          <button
            type="button"
            onClick={() => onGuess("skip")}
            className="min-h-11 rounded-full px-1 text-[15px] text-white/60 underline decoration-white/25 underline-offset-4 hover:text-white"
          >
            Just show me
          </button>
        </Rise>
      )}
    </div>
  );
}

// --------------------------------------------------------------- week strip

export function WeekSlide({ m }: { m: Moment }) {
  const cells = m.week!;
  const [sel, setSel] = useState(() => Math.max(0, cells.findIndex((c) => c.highlight)));
  const cell = cells[sel];

  return (
    <div>
      <SlideHeading kicker={m.kicker} title={m.title} />
      {m.detail && (
        <Rise i={3} className="mt-4">
          <p className={`${ps.ink} max-w-[32ch] text-[17px] leading-relaxed text-white/75`}>{m.detail}</p>
        </Rise>
      )}
      <div className="mt-10 grid grid-cols-7" role="group" aria-label="Your week, day by day">
        {cells.map((c, i) => (
          <button
            key={c.date}
            type="button"
            onClick={() => setSel(i)}
            aria-pressed={i === sel}
            aria-label={`${c.name}: ${c.detail}`}
            className={`${t.dayButton} flex min-h-[76px] flex-col items-center gap-2.5 rounded-2xl pt-1`}
          >
            <span className={`text-[12px] font-medium ${i === sel ? "text-white" : "text-white/50"}`}>{c.letter}</span>
            <span
              className={t.pip}
              style={{ "--i": i } as CSSProperties}
              data-logged={c.logged}
              data-locked={c.locked}
              data-hl={c.highlight}
            />
          </button>
        ))}
      </div>
      <div key={sel} className={`${t.dayDetail} ${ps.ink} mt-6 min-h-[56px]`} aria-live="polite">
        <p className="text-[19px] font-light text-white">{cell.name}</p>
        <p className="mt-1 text-[15px] text-white/60">{cell.detail}</p>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------- versus

export function VersusSlide({ m }: { m: Moment }) {
  const v = m.versus!;
  const [holding, setHolding] = useState(false);
  const thenF = Math.min(v.then / v.max, 1);
  const nowF = Math.min(v.now / v.max, 1);
  const diff = v.now - v.then;
  const now = useDelayedCount(v.now, 700, 1200);

  function key(e: KeyboardEvent, down: boolean) {
    if (e.key === " " || e.key === "Enter") {
      e.preventDefault();
      setHolding(down);
    }
  }

  return (
    <div>
      <SlideHeading kicker={m.kicker} title={m.title} />
      <div
        role="button"
        tabIndex={0}
        aria-label={`${v.label}: ${fmt(v.then, v.decimals)} last week, ${fmt(v.now, v.decimals)} this week. Hold to see the difference.`}
        data-story-no-tap
        data-holding={holding}
        className={`${t.holdZone} ${ps.ink} mt-12 select-none rounded-3xl py-2 outline-offset-8`}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          setHolding(true);
        }}
        onPointerUp={() => setHolding(false)}
        onPointerCancel={() => setHolding(false)}
        onKeyDown={(e) => key(e, true)}
        onKeyUp={(e) => key(e, false)}
        onContextMenu={(e) => e.preventDefault()}
      >
        <p className="text-[15px] text-white/60">{v.label}</p>
        <div className="mt-6 space-y-6">
          <div>
            <div className="flex items-baseline justify-between text-[15px]">
              <span className="text-white/55">Last week</span>
              <span className="num text-white/60">
                {fmt(v.then, v.decimals)}
                {v.unit === "%" ? "%" : ""}
              </span>
            </div>
            <div className={`${t.track} mt-2`}>
              <div className={t.fill} style={{ transform: `scaleX(${thenF})`, opacity: 0.45, "--i": 0 } as CSSProperties} />
            </div>
          </div>
          <div>
            <div className="flex items-baseline justify-between">
              <span className="text-[15px] text-white">This week</span>
              <span className="num text-[34px] font-extralight leading-none text-white">
                {fmt(now, v.decimals)}
                {v.unit === "%" ? "%" : ""}
              </span>
            </div>
            <div className={`${t.track} mt-2`}>
              <div className={t.fill} style={{ transform: `scaleX(${nowF})`, "--i": 1 } as CSSProperties} />
              <span className={t.gain} style={{ left: `${thenF * 100}%`, width: `${Math.max(nowF - thenF, 0) * 100}%` }} />
            </div>
          </div>
        </div>
        <div className="relative mt-8 h-16">
          <p aria-hidden className={`${t.diff} num absolute inset-x-0 top-0 text-[3rem] font-extralight leading-none text-white`}>
            +{fmt(diff, v.decimals)}
            <span className="ml-2 text-[17px] font-normal text-white/70">{v.unit === "%" ? "points" : v.unit} on last week</span>
          </p>
          <p className={`${t.hint} absolute inset-x-0 top-2 text-[14px] text-white/55`}>Press and hold to see the difference</p>
        </div>
      </div>
      {m.detail && (
        <Rise i={6} className="mt-2">
          <p className={`${ps.ink} text-[15px] leading-relaxed text-white/70`}>{m.detail}</p>
        </Rise>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- spotlight

const R = 74;
const C = 2 * Math.PI * R;
const FOOD_SPOTS: CSSProperties[] = [
  { left: "-4%", top: "6%" },
  { right: "-6%", top: "14%" },
  { left: "0%", bottom: "4%" },
  { right: "-2%", bottom: "0%" },
];

export function SpotlightSlide({ m }: { m: Moment }) {
  const sp = m.spotlight!;
  const reduced = useReducedMotion();
  const [f, setF] = useState(reduced ? sp.now : sp.then);
  useEffect(() => {
    const id = setTimeout(() => setF(sp.now), reduced ? 0 : 700);
    return () => clearTimeout(id);
  }, [sp.now, reduced]);
  const pct = useDelayedCount(Math.round(sp.now * 100), 700, 1600);

  return (
    <div>
      <SlideHeading kicker={m.kicker} title={m.title} />
      <Rise i={3} className="relative mx-auto mt-8 h-[230px] w-full max-w-[320px]">
        <svg viewBox="0 0 200 200" className="absolute left-1/2 top-1/2 h-[190px] w-[190px] -translate-x-1/2 -translate-y-1/2 -rotate-90" aria-hidden>
          <circle cx="100" cy="100" r={R} fill="none" stroke="rgb(255 255 255 / 0.14)" strokeWidth="8" />
          <circle
            className={t.ringArc}
            cx="100"
            cy="100"
            r={R}
            fill="none"
            stroke="#fff"
            strokeWidth="8"
            strokeLinecap="round"
            strokeDasharray={C}
            strokeDashoffset={C * (1 - f)}
          />
        </svg>
        <div className={`${ps.ink} absolute inset-0 grid place-items-center text-center`}>
          <div>
            <p className="num text-[2.75rem] font-extralight leading-none text-white">{Math.round(pct)}%</p>
            <p className="mt-1 text-[13px] text-white/60">of days covered</p>
          </div>
        </div>
        {sp.foods.slice(0, 4).map((food, i) => (
          <span
            key={food}
            aria-hidden
            className={`${t.food} rounded-full bg-white/[0.12] px-3 py-1.5 text-[13px] text-white/85 backdrop-blur-md`}
            style={{ ...FOOD_SPOTS[i], "--i": i } as CSSProperties}
          >
            {food}
          </span>
        ))}
      </Rise>
      {m.detail && (
        <Rise i={6} className="mt-6">
          <p className={`${ps.ink} max-w-[32ch] text-[17px] leading-relaxed text-white/80`}>{m.detail}</p>
          {sp.foods.length > 0 && (
            <p className="mt-2 text-[14px] text-white/55">Good sources: {sp.foods.join(", ")}.</p>
          )}
        </Rise>
      )}
    </div>
  );
}

// --------------------------------------------------------------------- pace

/** Weight toward the user's target: neutral white, factual words only. */
export function PaceSlide({ m, year }: { m: Moment; year: number }) {
  const w = m.pace!;
  const lb = (kg: number) => fmt(kgToLb(kg), 1);
  const covered = useDelayedCount(kgToLb(w.coveredKg), 600, 1500);
  const f = Math.min(Math.max(w.fraction, 0), 1);

  return (
    <div>
      <SlideHeading kicker={m.kicker} title={m.title} />
      <Rise i={3} className={`${ps.ink} mt-12`}>
        <p className="flex items-baseline gap-2">
          <span className="num text-[3.5rem] font-extralight leading-none text-white">{fmt(covered, 1)}</span>
          <span className="text-[17px] text-white/65">
            of {lb(w.totalKg)} lb toward {lb(w.goalKg)}
          </span>
        </p>
        <div
          role="img"
          aria-label={`${lb(w.coveredKg)} of ${lb(w.totalKg)} pounds toward a target of ${lb(w.goalKg)} pounds.`}
          className="relative mt-8 h-6"
        >
          <div className={`${t.track} absolute inset-x-0 top-1/2 -translate-y-1/2 !h-[4px]`}>
            <div className={t.fill} style={{ transform: `scaleX(${f})`, "--i": 0.4 } as CSSProperties} />
          </div>
          <div className={t.dotRail} style={{ transform: `translate3d(${f * 100}%, 0, 0)` }}>
            <span className="absolute left-0 top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white shadow-[0_0_0_5px_rgb(255_255_255/0.18)]" />
          </div>
        </div>
        <div className="mt-2 flex justify-between text-[13px] text-white/50">
          <span className="num">{lb(w.startKg)} lb at the start</span>
          <span className="num">{lb(w.nowKg)} lb now</span>
        </div>
      </Rise>
      {w.projectedOn && (
        <Rise i={6} className="mt-8">
          <p className={`${ps.ink} text-[17px] text-white/75`}>Around {shortDay(w.projectedOn, year)} at this pace.</p>
        </Rise>
      )}
    </div>
  );
}

// --------------------------------------------------------------------- note

export function NoteSlide({ m }: { m: Moment }) {
  return (
    <div>
      <SlideHeading kicker={m.kicker} title={m.title} />
      {m.detail && (
        <Rise i={4} className="mt-8">
          <p className={`${ps.ink} max-w-[30ch] text-[21px] font-light leading-snug text-white/85`}>
            <Kinetic text={m.detail} start={6} />
          </p>
        </Rise>
      )}
    </div>
  );
}
