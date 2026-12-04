"use client";

// Weekly Wrapped recap (SPEC §13 Part A; DESIGN-v2 §Reward moments item 5): a
// full-screen story for the last 7 days, openable anytime. Order is fixed:
// opener → wins (always first) → the week's photos → the numbers → at most
// three nudges → the adaptive coaching suggestion (Apply / Not now) → a
// closing slide with the optional encouraging grade. It reads the SAME
// aggregate as the Trends charts, plus the week's photos. Tone leads with wins
// and never guilts (see lib/progress/wrapped).
//
// Weight stays neutral data here: it is never the hero number, gets no accent
// or judgment color, and nothing celebrates it.
//
// The story mechanics (portal, gestures, progress bars, focus) live in
// ./story/StoryViewer; this file owns the data and the slide content.

import { useRef, useState, useSyncExternalStore } from "react";
import { ChevronRight } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/fetch-json";
import { addDays, todayLocal } from "@/lib/date";
import { fmt } from "@/components/log/format";
import { kgToLb } from "@/lib/weight";
import type { PhotoDTO } from "@/lib/biometrics/photo-types";
import { useGoal } from "@/components/dashboard/hooks";
import { useProfile, useUpdateGoal } from "@/components/goals/hooks";
import { Button } from "@/components/ui/Button";
import { useProgress } from "./hooks";
import { buildNudges, weekGrade } from "@/lib/progress/wrapped";
import { suggestMacroAdjustment, type MacroSuggestion } from "@/lib/progress/coach";
import type { GoalDTO, MacroTargets } from "@/lib/goals/types";
import type { WeekAggregate } from "@/lib/progress/types";
import { StoryViewer, type StorySlide } from "./story/StoryViewer";
import { CountUp, Rise, SlideHeading, signedText, Unit } from "./story/parts";
import s from "./story/story.module.css";

function weekWindow() {
  const to = todayLocal();
  return { from: addDays(to, -6), to };
}

function shortDate(day: string): string {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });
}

/** Field hues ("r g b" triplets) drawn from the v2 palette. */
const HUE = {
  teal: "45 230 214",
  indigo: "108 108 255",
  good: "52 217 160",
  periwinkle: "142 155 255",
  sky: "110 184 255",
  orchid: "217 161 255",
} as const;

const noopSubscribe = () => () => {};

/**
 * True only on the client. The card's date span depends on "today", which the
 * server would bake in at prerender time (a hydration mismatch after midnight).
 */
function useIsClient(): boolean {
  return useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false,
  );
}

/** Entry point: a gentle "your week is ready" card that opens the story. */
export function WeeklyWrappedButton() {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const isClient = useIsClient();
  const { from, to } = weekWindow();

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        className={`glass ${s.trigger} flex min-h-[76px] w-full items-center gap-4 px-5 py-4 text-left`}
      >
        <span aria-hidden className={s.orb} />
        <span className="min-w-0 flex-1">
          <span className="block text-body font-medium text-text">Your week is ready</span>
          <span className="mt-0.5 block text-label text-text-muted">
            {isClient ? (
              <>
                <span className="num">
                  {shortDate(from)} to {shortDate(to)}
                </span>{" "}
                · tap to open your Weekly Wrapped
              </>
            ) : (
              "Tap to open your Weekly Wrapped"
            )}
          </span>
        </span>
        <ChevronRight aria-hidden size={20} strokeWidth={1.75} className="shrink-0 text-text-muted" />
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

function WrappedOverlay({
  from,
  to,
  onClose,
}: {
  from: string;
  to: string;
  onClose: () => void;
}) {
  const { agg, isLoading, isError } = useProgress(from, to);
  const goal = useGoal();
  const profile = useProfile();
  const photos = useQuery({
    queryKey: ["photos", from, to],
    queryFn: () =>
      api<{ photos: PhotoDTO[] }>(
        `/api/biometrics/photos?from=${from}&to=${to}`,
      ).then((r) => r.photos),
    staleTime: 5 * 60 * 1000,
  });

  // Coaching state lives here, not in its slide, so "Applied" / "Not now"
  // survive moving between slides (each slide unmounts when you leave it).
  const updateGoal = useUpdateGoal();
  const [dismissed, setDismissed] = useState(false);
  // The exact targets we applied: drives the explicit confirmation and
  // survives the suggestion recomputing to "no change" once the goal cache
  // updates.
  const [applied, setApplied] = useState<MacroTargets | null>(null);

  // Part B: an adaptive macro suggestion for the active coaching goal. Computed
  // for cut / lean_bulk only. Maintain is the unobtrusive default and just
  // shows the regular nudges. The coach itself returns "not enough data yet"
  // until there's a real week of weigh-ins + logging.
  const suggestion: MacroSuggestion | null =
    agg && goal.data && goal.data.mode !== "maintain"
      ? suggestMacroAdjustment({
          mode: goal.data.mode,
          targetRate: goal.data.targetRate,
          current: goal.data.macroTargets,
          smoothedWeight: agg.weight.smoothed,
          weighInCount: agg.weight.raw.length,
          avgDailyKcal: agg.avgDailyKcal,
          loggedDays: agg.loggedDays,
          profile: profile.data?.profile
            ? {
                age: profile.data.profile.age,
                sex: profile.data.profile.sex,
                heightCm: profile.data.profile.heightCm,
              }
            : null,
        })
      : null;

  const coaching: CoachingState = {
    applied,
    dismissed,
    isPending: updateGoal.isPending,
    isError: updateGoal.isError,
    onApply: (targets) =>
      updateGoal.mutate({ macroTargets: targets }, { onSuccess: () => setApplied(targets) }),
    onDismiss: () => setDismissed(true),
  };

  const slides = agg
    ? buildSlides(agg, photos.data ?? [], goal.data ?? null, suggestion, coaching, onClose)
    : [];

  return (
    <StoryViewer
      title="Weekly Wrapped"
      slides={slides}
      onClose={onClose}
      status={
        isError ? (
          <p className="text-sm text-alert">Couldn&apos;t load your week. Try again in a moment.</p>
        ) : isLoading || !agg ? (
          <p className="text-sm text-text-muted" aria-live="polite">
            Putting your week together…
          </p>
        ) : null
      }
    />
  );
}

interface CoachingState {
  applied: MacroTargets | null;
  dismissed: boolean;
  isPending: boolean;
  isError: boolean;
  onApply: (targets: MacroTargets) => void;
  onDismiss: () => void;
}

function buildSlides(
  agg: WeekAggregate,
  photos: PhotoDTO[],
  goal: GoalDTO | null,
  suggestion: MacroSuggestion | null,
  coaching: CoachingState,
  onClose: () => void,
): StorySlide[] {
  const slides: StorySlide[] = [];
  const weightTargetKg = goal?.weightTargetKg ?? null;

  // 1. Opener
  slides.push({
    key: "opener",
    name: "Your week",
    hue: HUE.teal,
    hue2: HUE.indigo,
    body: (
      <div>
        <SlideHeading
          kicker="Your week"
          title={`${shortDate(agg.range.from)} to ${shortDate(agg.range.to)}`}
        />
        <Rise i={1} className="mt-14">
          <p className="num text-[5.5rem] font-light leading-none tracking-tight text-text">
            <CountUp value={agg.loggedDays} />
            <span className="text-[2.5rem] text-text-faint">/{agg.range.days}</span>
          </p>
          <p className="mt-3 text-h2 font-light text-text-muted">days logged</p>
        </Rise>
        <Rise i={3} className="mt-16">
          <p className="text-label text-text-faint">Tap or swipe to step through your week.</p>
        </Rise>
      </div>
    ),
  });

  // 2. Wins (always first after the opener)
  slides.push({
    key: "wins",
    name: "Wins",
    hue: HUE.good,
    hue2: HUE.teal,
    body: <WinsSlide agg={agg} weightTargetKg={weightTargetKg} />,
  });

  // 3. Photos
  slides.push({
    key: "photos",
    name: "Your photos",
    hue: HUE.orchid,
    hue2: HUE.periwinkle,
    body: <PhotosSlide photos={photos} />,
  });

  // 4. The numbers
  slides.push({
    key: "numbers",
    name: "By the numbers",
    hue: HUE.sky,
    hue2: HUE.teal,
    body: <NumbersSlide agg={agg} />,
  });

  // 5. To build on: at most three nudges (buildNudges caps them).
  slides.push({
    key: "improve",
    name: "To build on",
    hue: HUE.periwinkle,
    hue2: HUE.sky,
    body: <ImproveSlide agg={agg} />,
  });

  // 6. The Part B adaptive macro suggestion, when a coaching goal is set.
  if (goal && goal.mode !== "maintain" && suggestion) {
    slides.push({
      key: "coaching",
      name: "Adaptive coaching",
      hue: HUE.teal,
      hue2: HUE.periwinkle,
      body: <CoachingSlide goal={goal} suggestion={suggestion} state={coaching} />,
    });
  }

  // 7. Closing, with the optional encouraging grade.
  slides.push({
    key: "closing",
    name: "Week grade",
    hue: HUE.indigo,
    hue2: HUE.teal,
    body: <ClosingSlide agg={agg} onClose={onClose} />,
  });

  return slides;
}

// ---------------------------------------------------------------- wins

interface Win {
  text: string;
  /** A number worth leading with. Weight never gets one. */
  figure?: { value: number; of?: number; unit?: string };
  /** Neutral data (weight): no accent marker. */
  neutral?: boolean;
}

function buildWins(agg: WeekAggregate, weightTargetKg: number | null): Win[] {
  const wins: Win[] = [];
  if (agg.currentStreak > 0) {
    wins.push({
      text: `${agg.currentStreak}-day logging streak, and counting`,
      figure: { value: agg.currentStreak, unit: agg.currentStreak === 1 ? "day" : "days" },
    });
  }
  if (agg.daysHitProtein > 0) {
    wins.push({
      text: `Hit your protein target on ${agg.daysHitProtein} of ${agg.loggedDays} days`,
      figure: { value: agg.daysHitProtein, of: agg.loggedDays },
    });
  }
  if (agg.daysHitCalories > 0) {
    wins.push({
      text: `Landed your calorie goal on ${agg.daysHitCalories} of ${agg.loggedDays} days`,
      figure: { value: agg.daysHitCalories, of: agg.loggedDays },
    });
  }
  if (agg.bestDay) {
    const pct = Math.round(agg.bestDay.completeness * 100);
    wins.push({
      text: `Most complete day: ${shortDate(agg.bestDay.date)} at ${pct}%`,
      figure: { value: pct, unit: "%" },
    });
  }
  const weightWin = weightProgress(agg, weightTargetKg);
  if (weightWin) wins.push({ text: weightWin, neutral: true });

  if (wins.length === 0) {
    wins.push({ text: "You showed up and logged your week. That's the foundation." });
  }
  return wins;
}

function WinsSlide({
  agg,
  weightTargetKg,
}: {
  agg: WeekAggregate;
  weightTargetKg: number | null;
}) {
  const wins = buildWins(agg, weightTargetKg);
  const lead = wins.find((w) => w.figure && !w.neutral) ?? null;
  const rest = wins.filter((w) => w !== lead);

  return (
    <div>
      <SlideHeading kicker="Wins first" title="What went well" />

      {lead?.figure && (
        <Rise i={1} className="mt-10">
          <p className="num flex items-baseline text-hero font-light text-text">
            <CountUp value={lead.figure.value} />
            {lead.figure.of != null && (
              <span className="text-[2rem] text-text-faint">/{lead.figure.of}</span>
            )}
            {lead.figure.unit && <Unit>{lead.figure.unit}</Unit>}
          </p>
          <p className="mt-3 text-h2 font-light leading-snug text-text">{lead.text}</p>
        </Rise>
      )}

      {rest.length > 0 && (
        <Rise i={2} className="mt-8">
          <ul className="glass divide-y divide-line px-5">
            {rest.map((w, idx) => (
              <li key={idx} className="flex gap-3 py-4 text-body leading-relaxed text-text">
                <span
                  aria-hidden
                  className={`mt-[0.55em] h-1.5 w-1.5 flex-none rounded-full ${
                    w.neutral ? "bg-text-faint" : "bg-good"
                  }`}
                />
                <span>{w.text}</span>
              </li>
            ))}
          </ul>
        </Rise>
      )}
    </div>
  );
}

/** A plain weight line: direction relative to goal, or just the trend. */
function weightProgress(agg: WeekAggregate, weightTargetKg: number | null): string | null {
  const net = agg.weight.netChange;
  const last = agg.weight.smoothed.at(-1)?.value ?? null;
  if (net == null || last == null) return null;
  const netLb = kgToLb(net);

  if (weightTargetKg != null) {
    const goalLb = kgToLb(weightTargetKg);
    const lastLb = kgToLb(last);
    const towardGoal =
      (lastLb > goalLb && netLb < 0) || (lastLb < goalLb && netLb > 0);
    if (towardGoal && Math.abs(netLb) >= 0.1) {
      return `Moved ${fmt(Math.abs(netLb), 1)} lb toward your goal weight`;
    }
  }
  if (Math.abs(netLb) < 0.1) return "Weight held steady this week";
  return null;
}

// -------------------------------------------------------------- photos

function PhotosSlide({ photos }: { photos: PhotoDTO[] }) {
  return (
    <div>
      <SlideHeading kicker="This week" title="Your photos" />
      {photos.length === 0 ? (
        <Rise i={1} className="mt-8">
          <p className="glass px-5 py-6 text-body leading-relaxed text-text-muted">
            No progress photos this week. Snap one anytime from the Body tab.
          </p>
        </Rise>
      ) : (
        <Rise i={1} className="mt-8 grid grid-cols-2 gap-3">
          {photos.map((p) => (
            <figure key={p.id} className="glass overflow-hidden [--glass-radius:20px]">
              {p.url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={p.url}
                  alt={`Progress photo ${shortDate(p.date)}`}
                  className="aspect-[3/4] w-full object-cover"
                  draggable={false}
                />
              ) : (
                <div className="grid aspect-[3/4] w-full place-items-center text-label text-text-faint">
                  {shortDate(p.date)}
                </div>
              )}
              <figcaption className="num px-3 py-2 text-label text-text-muted">
                {shortDate(p.date)}
              </figcaption>
            </figure>
          ))}
        </Rise>
      )}
    </div>
  );
}

// ------------------------------------------------------------- numbers

interface Stat {
  label: string;
  value: number | null;
  decimals: number;
  unit: string;
  signed?: boolean;
  /** Weight: shown as plain data, no count-up flourish. */
  plain?: boolean;
}

function NumbersSlide({ agg }: { agg: WeekAggregate }) {
  const netLb = agg.weight.netChange != null ? kgToLb(agg.weight.netChange) : null;
  const avgMacro = mean(agg.macroCompletionSeries.map((p) => p.value));
  const avgMicro = mean(agg.microCompletenessSeries.map((p) => p.value));

  const stats: Stat[] = [
    { label: "Weight trend", value: netLb, decimals: 1, unit: "lb", signed: true, plain: true },
    { label: "Avg sleep", value: agg.sleepAvg, decimals: 1, unit: "h" },
    {
      label: "Avg water",
      value: agg.waterAvg != null ? agg.waterAvg / 1000 : null,
      decimals: 1,
      unit: "L",
    },
    {
      label: "Macro completion",
      value: avgMacro != null ? Math.round(avgMacro) : null,
      decimals: 0,
      unit: "%",
    },
    {
      label: "Micro completeness",
      value: avgMicro != null ? Math.round(avgMicro) : null,
      decimals: 0,
      unit: "%",
    },
    {
      label: "K:Na balance",
      value: agg.knaAvg != null ? Number(agg.knaAvg.toFixed(1)) : null,
      decimals: 1,
      unit: "×",
    },
  ];

  // One hero (never weight), the rest as a calm list in their usual order.
  const HERO_ORDER = ["Macro completion", "Avg sleep", "Micro completeness", "Avg water"];
  const hero =
    HERO_ORDER.map((l) => stats.find((st) => st.label === l && st.value != null)).find(Boolean) ??
    null;
  const rest = stats.filter((st) => st !== hero);

  return (
    <div>
      <SlideHeading kicker="By the numbers" title="Your week, measured" />
      {hero && hero.value != null && (
        <Rise i={1} className="mt-10">
          <p className="num flex items-baseline text-hero font-light text-text">
            <CountUp value={hero.value} decimals={hero.decimals} />
            <Unit>{hero.unit}</Unit>
          </p>
          <p className="mt-2 text-h2 font-light text-text-muted">
            {hero.label.replace(/^Avg /, "Average ")}
          </p>
        </Rise>
      )}
      <Rise i={2} className="mt-8">
        <dl className="glass divide-y divide-line px-5">
          {rest.map((st) => (
            <div key={st.label} className="flex items-baseline justify-between gap-4 py-3.5">
              <dt className="text-body text-text-muted">{st.label}</dt>
              <dd className="num flex items-baseline text-h2 font-light text-text">
                {st.value == null ? (
                  <span className="text-text-faint">—</span>
                ) : (
                  <>
                    {st.plain ? (
                      st.signed ? signedText(st.value, st.decimals) : fmt(st.value, st.decimals)
                    ) : (
                      <CountUp value={st.value} decimals={st.decimals} signed={st.signed} />
                    )}
                    <Unit>{st.unit}</Unit>
                  </>
                )}
              </dd>
            </div>
          ))}
        </dl>
      </Rise>
    </div>
  );
}

// --------------------------------------------------------- to build on

function ImproveSlide({ agg }: { agg: WeekAggregate }) {
  return (
    <div>
      <SlideHeading kicker="A few ideas" title="To build on" />
      <ul className="mt-8 space-y-3">
        {buildNudges(agg).map((n, idx) => (
          <li key={idx}>
            <Rise i={1 + idx}>
              <p className="glass px-5 py-4 text-body leading-relaxed text-text">
                <span className="mr-2 font-mono text-label uppercase tracking-[0.08em] text-protein">
                  try
                </span>
                {n}
              </p>
            </Rise>
          </li>
        ))}
      </ul>
    </div>
  );
}

// ------------------------------------------------------------ coaching

const MODE_LABEL: Record<string, string> = {
  cut: "cut",
  maintain: "maintenance",
  lean_bulk: "lean bulk",
};

/**
 * The adaptive macro suggestion (SPEC §13 Part B). A suggestion ONLY: nothing
 * changes until the user taps Apply. Shows "not enough data yet" until the coach
 * has a real week of weigh-ins + logging, and surfaces any rate/floor warnings.
 */
function CoachingSlide({
  goal,
  suggestion,
  state,
}: {
  goal: GoalDTO;
  suggestion: MacroSuggestion;
  state: CoachingState;
}) {
  const label = MODE_LABEL[goal.mode] ?? goal.mode;
  const kicker = `Adaptive coaching · ${label}`;
  const { applied } = state;

  if (applied) {
    return (
      <div>
        <SlideHeading kicker={kicker} title="Applied ✓" />
        <Rise i={1} className="mt-10">
          <p className="num flex items-baseline text-hero font-light text-text">
            {fmt(applied.kcal)}
            <Unit>kcal</Unit>
          </p>
          <p className="mt-3 text-body leading-relaxed text-text">
            Updated to{" "}
            <span className="font-medium tabular-nums">{fmt(applied.kcal)} kcal</span>{" "}
            <span className="tabular-nums text-text-muted">
              ({applied.protein_g}p · {applied.carbs_g}c · {applied.fat_g}f)
            </span>
            .
          </p>
        </Rise>
      </div>
    );
  }

  if (suggestion.status === "insufficient_data") {
    return (
      <div>
        <SlideHeading kicker={kicker} title="A suggestion, soon" />
        <Rise i={1} className="mt-8">
          <p className="glass px-5 py-5 text-body leading-relaxed text-text-muted">
            Not enough data yet: {suggestion.reason}
          </p>
        </Rise>
      </div>
    );
  }

  const sg = suggestion.suggested;
  const noChange = suggestion.deltaKcal === 0;
  const delta = suggestion.deltaKcal;

  return (
    <div>
      <SlideHeading kicker={kicker} title={noChange ? "Right on track" : "A suggestion"} />

      {noChange ? (
        <Rise i={1} className="mt-8">
          <p className="text-h2 font-light leading-snug text-text">
            Your current targets already line up with your trend. No change needed
            this week. Nicely dialed in.
          </p>
        </Rise>
      ) : (
        <Rise i={1} className="mt-6">
          <p className="text-body leading-relaxed text-text-muted">
            Based on your weight trend, your expenditure looks like about{" "}
            <span className="num font-medium text-text">{fmt(suggestion.estimatedTdee)}</span>{" "}
            kcal/day. For your {label} goal, consider:
          </p>
          <p className="num mt-5 flex items-baseline text-hero font-light text-text">
            <CountUp value={sg.kcal} />
            <Unit>kcal</Unit>
            <span className="ml-3 text-body font-normal tracking-normal text-text-muted">
              ({signedText(delta)})
            </span>
          </p>
          <p className="num mt-2 text-label text-text-muted">
            {sg.protein_g}p · {sg.carbs_g}c · {sg.fat_g}f
            <span className="text-text-faint">
              {" "}
              · {suggestion.proteinFloored ? "protein raised" : "protein kept"}
            </span>
          </p>
        </Rise>
      )}

      {(suggestion.proteinFloored ||
        goal.mode === "lean_bulk" ||
        suggestion.rateWarning ||
        suggestion.flooredByBmr ||
        suggestion.flooredByHardFloor) && (
        <Rise i={2} className="mt-6">
          <div className="glass space-y-3 px-5 py-4 text-label leading-relaxed text-text-muted">
            {suggestion.proteinFloored && (
              <p>
                Raised protein to ~{sg.protein_g}g, the muscle-building minimum
                (~1.6 g/kg) for your bodyweight.
              </p>
            )}
            {goal.mode === "lean_bulk" && (
              <p>
                A surplus builds muscle only alongside progressive resistance training.
                Without it, it&apos;s just weight gain.
              </p>
            )}
            {suggestion.rateWarning && (
              <p className="flex gap-2 text-warn">
                <span aria-hidden>!</span>
                <span>{suggestion.rateWarning}</span>
              </p>
            )}
            {(suggestion.flooredByBmr || suggestion.flooredByHardFloor) && (
              <p>
                Held at a safe floor of {fmt(suggestion.floor)} kcal. We won&apos;t
                suggest going lower.
              </p>
            )}
          </div>
        </Rise>
      )}

      <Rise i={3} className="mt-6">
        {!noChange &&
          (state.dismissed ? (
            <p className="text-center text-label text-text-muted">
              No problem, your targets are unchanged.
            </p>
          ) : (
            <div className="flex gap-3">
              <Button variant="secondary" className="flex-1" onClick={state.onDismiss}>
                Not now
              </Button>
              <Button
                className="flex-1"
                onClick={() => state.onApply(sg)}
                disabled={state.isPending}
              >
                {state.isPending ? "Applying…" : "Apply"}
              </Button>
            </div>
          ))}
        {state.isError && (
          <p className="mt-2 text-center text-label text-alert">Couldn&apos;t apply. Try again.</p>
        )}
        <p className="mt-4 text-micro leading-relaxed text-text-faint">
          General guidance to support your chosen goal, not medical advice.
        </p>
      </Rise>
    </div>
  );
}

// ------------------------------------------------------------- closing

function ClosingSlide({ agg, onClose }: { agg: WeekAggregate; onClose: () => void }) {
  const grade = weekGrade(agg);
  return (
    <div>
      {grade ? (
        <>
          <SlideHeading kicker="Week grade" title="That's your week" />
          <Rise i={1} className="mt-10 flex items-end gap-4">
            <p className="text-[6rem] font-light leading-none tracking-tight text-text">
              {grade.letter}
            </p>
            <p className="num pb-2 text-h2 font-light text-text-muted">
              <CountUp value={grade.score} />
              <span className="text-text-faint">/100</span>
            </p>
          </Rise>
          <Rise i={2} className="mt-6">
            <p className="text-h2 font-light leading-snug text-text">{grade.label}</p>
          </Rise>
        </>
      ) : (
        <SlideHeading kicker="That's a wrap" title="That's your week" />
      )}
      <Rise i={3} className="mt-12">
        <Button className="w-full" onClick={onClose}>
          Done
        </Button>
        <p className="mt-3 text-center text-label text-text-faint">
          Your Weekly Wrapped is here anytime, from Today or Trends.
        </p>
      </Rise>
    </div>
  );
}

function mean(values: number[]): number | null {
  if (values.length === 0) return null;
  return values.reduce((sum, v) => sum + v, 0) / values.length;
}
