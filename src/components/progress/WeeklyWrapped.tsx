"use client";

// Weekly Wrapped v2 (SPEC §13; DESIGN-v2 §Reward moments item 5). Not a fixed
// deck any more: the moment engine (lib/wrapped/moments) reads this week
// against your own history and picks what actually happened (records,
// firsts, gains on last week, milestones, a standout day, a nutrient that
// came up, a welcome back, the coach's follow-through) and rotates it so it
// rarely plays the same way twice. Story order:
//
//   opener (the week's headline) → the moments, building to the biggest →
//   your photos → one thing to try → adaptive coaching → finale.
//
// Everything plays over the tab's own landscape (story/World), with the
// camera moving between slides. This file owns the data; story/templates own
// the motion and interaction.
//
// Guardrails: wins first; comparisons only when up; weight is neutral data,
// never the headline, never celebrated; coaching is a suggestion with an
// explicit Apply and "not medical advice".

import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties } from "react";
import { ChevronRight } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/fetch-json";
import { addDays, shortDay, todayLocal } from "@/lib/date";
import type { PhotoDTO } from "@/lib/biometrics/photo-types";
import { useGoal } from "@/components/dashboard/hooks";
import { useProfile, useUpdateGoal } from "@/components/goals/hooks";
import { primeAudio } from "@/components/motion/sound";
import { useReducedMotion } from "@/components/motion/useReducedMotion";
import { journey } from "@/lib/journey/journey";
import { planWrapped, type Moment, type WrappedPlan } from "@/lib/wrapped/moments";
import { markSeen, readSeen } from "@/lib/wrapped/seen";
import { buildNudges, weekGrade } from "@/lib/progress/wrapped";
import {
  MIN_LOGGED_DAYS,
  MIN_WEIGH_INS,
  MIN_WEIGHT_SPAN_DAYS,
  suggestMacroAdjustment,
  type MacroSuggestion,
} from "@/lib/progress/coach";
import { coachConfidence, coachOptions, type CoachOption, type CoachOptionId } from "@/lib/progress/coachOptions";
import { readCoachHistory, recordCoachApplied } from "@/lib/progress/coachHistory";
import { dayNumber } from "@/lib/progress/aggregate";
import type { MacroTargets } from "@/lib/goals/types";
import type { WeekAggregate } from "@/lib/progress/types";
import { useProgress } from "./hooks";
import { StoryViewer, type StorySlide } from "./story/StoryViewer";
import { Kinetic, Rise } from "./story/parts";
import { WIDE } from "./story/World";
import {
  CounterSlide,
  GuessSlide,
  NoteSlide,
  PaceSlide,
  SpotlightSlide,
  VersusSlide,
  WeekSlide,
  type GuessState,
} from "./story/templates/Moments";
import { CoachSlide } from "./story/templates/Coach";
import { FinaleSlide } from "./story/templates/Finale";
import { PhotosSlide } from "./story/templates/Photos";
import ps from "./story/story.module.css";
import t from "./story/templates/templates.module.css";

/** The coach reads three weeks: one week can't hold a 7-day weigh-in span. */
const COACH_WINDOW_DAYS = 21;
const ALL_TIME = "2000-01-01";

/** How long timed slides hold, by template (interactive ones wait for you). */
const DURATION: Partial<Record<Moment["template"], number>> = {
  counter: 7000,
  note: 7000,
  spotlight: 8000,
  pace: 7500,
};

// ------------------------------------------------------------ "opened" flag

const OPENED_KEY = "ht:wrapped:opened";
const OPENED_EVENT = "ht:wrapped:opened";

function subscribeOpened(cb: () => void) {
  window.addEventListener(OPENED_EVENT, cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener(OPENED_EVENT, cb);
    window.removeEventListener("storage", cb);
  };
}

function readOpened(): string | null {
  try {
    return localStorage.getItem(OPENED_KEY);
  } catch {
    return null;
  }
}

function markOpened(weekStart: string) {
  try {
    localStorage.setItem(OPENED_KEY, weekStart);
    window.dispatchEvent(new Event(OPENED_EVENT));
  } catch {
    // ignore
  }
}

const noSubscribe = () => () => {};

/** "Today" on the client only (the server would bake in its own date). */
function useClientToday(): string | null {
  return useSyncExternalStore(noSubscribe, todayLocal, () => null);
}

// ---------------------------------------------------------------- trigger

/** Entry point: a quiet row with a live mini week strip and a "new" dot
 *  until this week's Wrapped has been opened. */
export function WeeklyWrappedButton() {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const today = useClientToday();
  const to = today ?? todayLocal();
  const from = addDays(to, -6);
  const { agg } = useProgress(from, to);
  const opened = useSyncExternalStore(subscribeOpened, readOpened, () => null);
  const fresh = today !== null && opened !== from;
  const year = Number(to.slice(0, 4));

  const byDate = new Map((agg?.perDay ?? []).map((d) => [d.date, d]));

  // Nothing logged in the last seven days (a brand-new account, or a quiet
  // week): there's no week to play yet, so no invitation.
  if (!agg || byDate.size === 0) return null;

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => {
          primeAudio();
          setOpen(true);
        }}
        aria-haspopup="dialog"
        className="flex min-h-[64px] w-full items-center gap-4 rounded-[14px] text-left transition-transform duration-150 active:scale-[0.98] motion-reduce:active:scale-100"
      >
        <span aria-hidden className="flex shrink-0 items-end gap-[3px]">
          {Array.from({ length: 7 }, (_, i) => {
            const d = byDate.get(addDays(from, i));
            const locked = d?.hitProtein === true && d?.hitCalories === true;
            return (
              <span
                key={i}
                className={t.miniPip}
                style={{ "--i": i, animationDelay: `${i * 70}ms` } as CSSProperties}
                data-logged={!!d}
                data-locked={locked}
              />
            );
          })}
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-2 text-[16px] font-medium text-white">
            Your week is ready
            {fresh && <span aria-label="New" className="h-1.5 w-1.5 rounded-full bg-accent shadow-[0_0_8px_rgb(154_219_228/0.8)]" />}
          </span>
          <span className="num mt-0.5 block text-[13px] text-white/50">
            {today ? `${shortDay(from, year)} – ${shortDay(to, year)} · tap to play` : "Tap to play your Weekly Wrapped"}
          </span>
        </span>
        <ChevronRight aria-hidden size={18} strokeWidth={1.75} className="shrink-0 text-white/45" />
      </button>
      {open && (
        <WrappedOverlay
          from={from}
          to={to}
          onClose={() => {
            setOpen(false);
            triggerRef.current?.focus({ preventScroll: true });
          }}
        />
      )}
    </>
  );
}

// ---------------------------------------------------------------- overlay

function WrappedOverlay({ from, to, onClose }: { from: string; to: string; onClose: () => void }) {
  const week = useProgress(from, to);
  const all = useProgress(ALL_TIME, to);
  const coachWin = useProgress(addDays(to, -(COACH_WINDOW_DAYS - 1)), to);
  const goal = useGoal();
  const profile = useProfile();
  const photos = useQuery({
    queryKey: ["photos", from, to],
    queryFn: () => api<{ photos: PhotoDTO[] }>(`/api/biometrics/photos?from=${from}&to=${to}`).then((r) => r.photos),
    staleTime: 5 * 60 * 1000,
  });

  // Read once per opening, so the story doesn't reshuffle while it plays.
  const [seen] = useState(readSeen);
  const [coachHistory] = useState(readCoachHistory);
  const [guesses, setGuesses] = useState<Record<string, GuessState>>({});
  const [replay, setReplay] = useState(0);

  const g = goal.data ?? null;
  const plan = useMemo(() => {
    if (!week.agg || !all.agg || !g) return null;
    const jg = { weightTargetKg: g.weightTargetKg, mode: g.mode, targetRate: g.targetRate };
    return planWrapped({
      week: week.agg,
      all: all.agg,
      journey: journey(all.agg, jg, to),
      goal: jg,
      coachHistory,
      seen,
    });
  }, [week.agg, all.agg, g, to, coachHistory, seen]);

  // Freeze the story once everything it needs has arrived. Applying a
  // coaching change rewrites the calorie target, which changes "calories on
  // target" for the week and would reshuffle the moments mid-story; a late
  // photos response would insert a slide under the user. Neither may move
  // the slides after the story starts.
  const settled =
    plan !== null &&
    week.agg !== null &&
    (coachWin.agg !== null || coachWin.isError) &&
    (photos.isFetched || photos.isError);
  const [snap, setSnap] = useState<Snapshot | null>(null);
  if (!snap && settled && week.agg && g) {
    setSnap({
      plan,
      agg: week.agg,
      photos: photos.data ?? [],
      coach: g.mode !== "maintain" && coachWin.agg !== null,
    });
  }

  useEffect(() => {
    if (!snap) return;
    markSeen(
      snap.plan.moments.map((m) => m.type),
      snap.plan.weekStart,
    );
    markOpened(snap.plan.weekStart);
  }, [snap]);

  // ---- coaching ----------------------------------------------------------
  const updateGoal = useUpdateGoal();
  const [applied, setApplied] = useState<MacroTargets | null>(null);
  const [kept, setKept] = useState(false);
  const [choice, setChoice] = useState<CoachOptionId | null>(null);

  const cw = coachWin.agg;
  const suggestion: MacroSuggestion | null =
    cw && g && g.mode !== "maintain"
      ? suggestMacroAdjustment({
          mode: g.mode,
          targetRate: g.targetRate,
          current: g.macroTargets,
          smoothedWeight: cw.weight.smoothed,
          weighInCount: cw.weight.raw.length,
          avgDailyKcal: cw.avgDailyKcal,
          loggedDays: cw.loggedDays,
          profile: profile.data?.profile
            ? {
                age: profile.data.profile.age,
                sex: profile.data.profile.sex,
                heightCm: profile.data.profile.heightCm,
              }
            : null,
        })
      : null;

  const options = suggestion?.status === "ok" && g ? coachOptions(suggestion, g.macroTargets) : [];
  const raw = cw?.weight.raw ?? [];
  const span = raw.length > 1 ? dayNumber(raw[raw.length - 1].date) - dayNumber(raw[0].date) : 0;
  const confidence = coachConfidence({ weighIns: raw.length, spanDays: span, loggedDays: cw?.loggedDays ?? 0 });

  function apply(option: CoachOption) {
    if (!g) return;
    if (option.id === "keep") {
      setKept(true);
      return;
    }
    const before = g.macroTargets;
    updateGoal.mutate(
      { macroTargets: option.targets },
      {
        onSuccess: () => {
          setApplied(option.targets);
          recordCoachApplied({ date: to, from: before, to: option.targets, mode: g.mode, option: option.id === "gentle" ? "gentle" : "suggested" });
        },
      },
    );
  }

  // ---- slides --------------------------------------------------------------
  const year = Number(to.slice(0, 4));
  const slides: StorySlide[] = [];

  if (snap) {
    const { plan, agg } = snap;
    slides.push({
      key: "opener",
      name: "Your week",
      duration: 6000,
      camera: { x: 0.5, y: 0.3, zoom: 1.16 },
      body: <Opener agg={agg} teaser={plan.teaser} from={from} to={to} year={year} />,
    });

    plan.moments.forEach((m) => {
      slides.push({
        key: m.type,
        name: m.kicker,
        duration: DURATION[m.template],
        body: (
          <MomentBody
            m={m}
            year={year}
            guess={guesses[m.type] ?? null}
            onGuess={(v) => setGuesses((s) => ({ ...s, [m.type]: v }))}
          />
        ),
      });
    });

    const pics = snap.photos;
    if (pics.length > 0) {
      slides.push({ key: "photos", name: "Your photos", body: <PhotosSlide photos={pics} year={year} /> });
    }

    const nudges = buildNudges(agg);
    if (agg.loggedDays > 0 && nudges.length > 0 && !/dialed in/.test(nudges[0])) {
      slides.push({
        key: "try",
        name: "One thing to try",
        duration: 8000,
        body: <NoteSlide m={{ type: "try", topic: "try", template: "note", priority: 0, kicker: "One thing to try", title: tryTitle(nudges[0]), detail: nudges[0], teaser: "", chip: "" }} />,
      });
    }

    if (snap.coach && g && suggestion) {
      const resolved: CoachOptionId = choice ?? (options.some((o) => o.id === "suggested") ? "suggested" : "keep");
      slides.push({
        key: "coach",
        name: "Adaptive coaching",
        body: (
          <CoachSlide
            goal={g}
            suggestion={suggestion}
            intake={cw?.avgDailyKcal ?? null}
            confidence={confidence}
            options={options}
            needs={[
              { label: "Weigh-ins", have: raw.length, need: MIN_WEIGH_INS },
              { label: "Days your weigh-ins span", have: span, need: MIN_WEIGHT_SPAN_DAYS },
              { label: "Days of food logged", have: cw?.loggedDays ?? 0, need: MIN_LOGGED_DAYS },
            ]}
            state={{
              choice: resolved,
              onChoose: setChoice,
              applied,
              kept,
              isPending: updateGoal.isPending,
              isError: updateGoal.isError,
              onApply: apply,
            }}
          />
        ),
      });
    }

    slides.push({
      key: "finale",
      name: "That's a wrap",
      camera: WIDE,
      body: <FinaleSlide grade={weekGrade(agg)} chips={plan.chips} onClose={onClose} onReplay={() => {
            setGuesses({});
            setReplay((n) => n + 1);
          }} />,
    });
  }

  const isError = week.isError || all.isError;
  return (
    <StoryViewer
      title="Weekly Wrapped"
      slides={slides}
      onClose={onClose}
      resetSignal={replay}
      status={
        isError ? (
          <p className="text-[15px] text-white/80">Couldn&apos;t load your week. Try again in a moment.</p>
        ) : (
          <p className={`${ps.ink} text-[15px] text-white/70`} aria-live="polite">
            Putting your week together…
          </p>
        )
      }
    />
  );
}

interface Snapshot {
  plan: WrappedPlan;
  agg: WeekAggregate;
  photos: PhotoDTO[];
  coach: boolean;
}

/** A short title for the one nudge, from its subject. */
function tryTitle(nudge: string): string {
  if (/sodium|potassium/i.test(nudge)) return "Balance your salt";
  if (/sleep/i.test(nudge)) return "A little more sleep";
  if (/logged/i.test(nudge)) return "Quick logs count";
  const m = nudge.match(/^([A-Z][\w\s-]*?) came in under/);
  return m ? `A little more ${m[1].toLowerCase()}` : "A small next step";
}

function MomentBody({
  m,
  year,
  guess,
  onGuess,
}: {
  m: Moment;
  year: number;
  guess: GuessState;
  onGuess: (g: GuessState) => void;
}) {
  switch (m.template) {
    case "counter":
      return <CounterSlide m={m} />;
    case "guess":
      return <GuessSlide m={m} guess={guess} onGuess={onGuess} />;
    case "week":
      return <WeekSlide m={m} />;
    case "versus":
      return <VersusSlide m={m} />;
    case "spotlight":
      return <SpotlightSlide m={m} />;
    case "pace":
      return <PaceSlide m={m} year={year} />;
    case "note":
      return <NoteSlide m={m} />;
  }
}

function Opener({
  agg,
  teaser,
  from,
  to,
  year,
}: {
  agg: WeekAggregate;
  teaser: string;
  from: string;
  to: string;
  year: number;
}) {
  const byDate = new Map(agg.perDay.map((d) => [d.date, d]));
  const reduced = useReducedMotion();
  return (
    <div className={ps.ink}>
      <Rise i={0}>
        <p className="num text-[15px] font-medium text-white/65">
          {shortDay(from, year)} – {shortDay(to, year)}
        </p>
      </Rise>
      <h2 className="mt-3 text-[2.6rem] font-extralight leading-[1.05] tracking-[-0.03em] text-white">
        <Kinetic text={teaser} start={1} />
      </h2>
      <div aria-hidden className="mt-14 flex gap-3">
        {Array.from({ length: 7 }, (_, i) => {
          const d = byDate.get(addDays(from, i));
          return (
            <span
              key={i}
              className={t.pip}
              style={{ "--i": i + 6 } as CSSProperties}
              data-logged={!!d}
              data-locked={d?.hitProtein === true && d?.hitCalories === true}
            />
          );
        })}
      </div>
      <Rise i={10} className="mt-5">
        <p className="num text-[17px] text-white/75">
          {agg.loggedDays > 0 ? `${agg.loggedDays} of 7 days logged` : "A fresh week starts with your next log"}
          {agg.currentStreak > 1 && <span className="text-white/50"> · {agg.currentStreak}-day streak</span>}
        </p>
      </Rise>
      <Rise i={12} className="mt-16">
        <p className="text-[13px] text-white/45">{reduced ? "Tap to step through" : "Tap to step through · hold to pause"}</p>
      </Rise>
    </div>
  );
}
