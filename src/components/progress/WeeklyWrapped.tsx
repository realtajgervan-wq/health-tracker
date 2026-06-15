"use client";

// Weekly Wrapped recap (SPEC §13 Part A): a Spotify-Wrapped-style slide sequence
// for the last 7 days, openable anytime. Order is fixed — opener → wins (always
// first) → the week's photos → the numbers → constructive nudges → an optional
// encouraging grade. It reads the SAME aggregate as the Progress charts, plus
// the week's photos. Tone leads with wins and never guilts (see lib/progress/wrapped).

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/fetch-json";
import { addDays, todayLocal } from "@/lib/date";
import { fmt } from "@/components/log/format";
import { kgToLb } from "@/lib/weight";
import type { PhotoDTO } from "@/lib/biometrics/photo-types";
import { useGoal } from "@/components/dashboard/hooks";
import { useProfile, useUpdateGoal } from "@/components/goals/hooks";
import { useProgress } from "./hooks";
import { buildNudges, weekGrade } from "@/lib/progress/wrapped";
import { suggestMacroAdjustment, type MacroSuggestion } from "@/lib/progress/coach";
import type { GoalDTO, MacroTargets } from "@/lib/goals/types";
import type { WeekAggregate } from "@/lib/progress/types";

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

/** Entry point: a gentle "your week is ready" card that opens the recap. */
export function WeeklyWrappedButton() {
  const [open, setOpen] = useState(false);
  const { from, to } = weekWindow();

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className="glow-accent flex w-full items-center justify-between rounded-panel border border-accent-dim bg-accent-faint px-5 py-4 text-left active:scale-[0.99]"
      >
        <span>
          <span className="block text-sm font-medium text-accent">
            Your week is ready
          </span>
          <span className="block text-xs text-text-muted">
            {shortDate(from)} to {shortDate(to)} · tap to open your Weekly Wrapped
          </span>
        </span>
        <span className="text-xl text-accent">→</span>
      </button>
      {open && <WrappedOverlay from={from} to={to} onClose={() => setOpen(false)} />}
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

  const [i, setI] = useState(0);

  // Part B: an adaptive macro suggestion for the active coaching goal. Computed
  // for cut / lean_bulk only — maintain is the unobtrusive default and just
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

  const slides = agg
    ? buildSlides(agg, photos.data ?? [], goal.data ?? null, suggestion)
    : [];
  const clamped = Math.min(i, Math.max(0, slides.length - 1));

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-base">
      <div className="flex items-center justify-between px-4 pt-5">
        <p className="font-mono text-label uppercase tracking-[0.18em] text-text-faint">
          Weekly Wrapped
        </p>
        <button
          onClick={onClose}
          aria-label="Close"
          className="grid h-11 w-11 place-items-center rounded-control text-text-muted transition-colors hover:text-text active:bg-surface-raised"
        >
          ✕
        </button>
      </div>

      {/* Progress dots */}
      {slides.length > 0 && (
        <div className="flex gap-1.5 px-4 pt-4">
          {slides.map((s, idx) => (
            <span
              key={s.key}
              className={`h-1 flex-1 rounded-full ${
                idx <= clamped ? "bg-accent" : "bg-edge"
              }`}
            />
          ))}
        </div>
      )}

      <div className="flex flex-1 flex-col overflow-y-auto px-6 py-8">
        {isError ? (
          <p className="m-auto text-center text-sm text-alert">
            Couldn&apos;t load your week. Try again in a moment.
          </p>
        ) : isLoading || !agg ? (
          <p className="m-auto text-center text-sm text-text-faint">
            Putting your week together…
          </p>
        ) : (
          slides[clamped]?.body
        )}
      </div>

      {slides.length > 0 && (
        <div className="flex items-center justify-between gap-4 px-6 pb-8">
          <button
            onClick={() => setI((n) => Math.max(0, n - 1))}
            disabled={clamped === 0}
            className="h-11 rounded-control border border-edge px-5 text-sm text-text-muted disabled:opacity-30"
          >
            Back
          </button>
          {clamped < slides.length - 1 ? (
            <button
              onClick={() => setI(clamped + 1)}
              className="h-11 flex-1 rounded-control bg-accent text-sm font-medium text-base"
            >
              Next
            </button>
          ) : (
            <button
              onClick={onClose}
              className="h-11 flex-1 rounded-control bg-accent text-sm font-medium text-base"
            >
              Done
            </button>
          )}
        </div>
      )}
    </div>
  );
}

interface Slide {
  key: string;
  body: React.ReactNode;
}

function buildSlides(
  agg: WeekAggregate,
  photos: PhotoDTO[],
  goal: GoalDTO | null,
  suggestion: MacroSuggestion | null,
): Slide[] {
  const slides: Slide[] = [];
  const weightTargetKg = goal?.weightTargetKg ?? null;

  // 1. Opener
  slides.push({
    key: "opener",
    body: (
      <div className="m-auto text-center">
        <p className="font-mono text-label uppercase tracking-[0.18em] text-text-faint">
          Your week
        </p>
        <p className="mt-2 text-2xl font-medium tracking-tight">
          {shortDate(agg.range.from)} to {shortDate(agg.range.to)}
        </p>
        <p className="mt-10 font-mono text-6xl font-semibold tabular-nums text-accent">
          {agg.loggedDays}
          <span className="text-2xl text-text-faint">/{agg.range.days}</span>
        </p>
        <p className="mt-2 text-sm text-text-muted">days logged</p>
      </div>
    ),
  });

  // 2. Wins (always first after the opener)
  slides.push({ key: "wins", body: <WinsSlide agg={agg} weightTargetKg={weightTargetKg} /> });

  // 3. Photos
  slides.push({ key: "photos", body: <PhotosSlide photos={photos} /> });

  // 4. The numbers
  slides.push({ key: "numbers", body: <NumbersSlide agg={agg} /> });

  // 5. Improve — nudges, plus the Part B adaptive macro suggestion when a
  //    coaching goal is set.
  slides.push({
    key: "improve",
    body: <ImproveSlide agg={agg} goal={goal} suggestion={suggestion} />,
  });

  // 6. Optional encouraging grade
  const grade = weekGrade(agg);
  if (grade) {
    slides.push({
      key: "grade",
      body: (
        <div className="m-auto text-center">
          <p className="font-mono text-label uppercase tracking-[0.18em] text-text-faint">
            Week grade
          </p>
          <p className="mt-6 text-7xl font-semibold text-accent">{grade.letter}</p>
          <p className="mt-2 font-mono text-sm tabular-nums text-text-faint">
            {grade.score}/100
          </p>
          <p className="mt-8 text-base leading-relaxed text-text-muted">
            {grade.label}
          </p>
        </div>
      ),
    });
  }

  return slides;
}

function ImproveSlide({
  agg,
  goal,
  suggestion,
}: {
  agg: WeekAggregate;
  goal: GoalDTO | null;
  suggestion: MacroSuggestion | null;
}) {
  return (
    <div className="m-auto w-full">
      <SlideHeading kicker="A few ideas" title="To build on" />

      {goal && goal.mode !== "maintain" && (
        <MacroSuggestionCard goal={goal} suggestion={suggestion} />
      )}

      <ul className="mt-6 space-y-4">
        {buildNudges(agg).map((n, idx) => (
          <li
            key={idx}
            className="rounded-panel border border-edge bg-surface p-4 text-sm leading-relaxed text-text"
          >
            <span className="mr-2 text-accent">try</span>
            {n}
          </li>
        ))}
      </ul>
    </div>
  );
}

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
function MacroSuggestionCard({
  goal,
  suggestion,
}: {
  goal: GoalDTO;
  suggestion: MacroSuggestion | null;
}) {
  const updateGoal = useUpdateGoal();
  const [dismissed, setDismissed] = useState(false);
  // The exact targets we applied — drives the explicit confirmation and survives
  // the suggestion recomputing to "no change" once the goal cache updates.
  const [applied, setApplied] = useState<MacroTargets | null>(null);

  if (!suggestion) return null;

  const label = MODE_LABEL[goal.mode] ?? goal.mode;

  if (applied) {
    return (
      <div className="mt-5 rounded-panel border border-accent-dim bg-accent-faint p-4">
        <p className="font-mono text-micro uppercase tracking-[0.14em] text-accent">
          Adaptive coaching · {label}
        </p>
        <p className="mt-2 text-sm font-medium text-accent">Applied ✓</p>
        <p className="mt-1 text-sm leading-relaxed text-text">
          Updated to{" "}
          <span className="font-medium tabular-nums">{fmt(applied.kcal)} kcal</span>{" "}
          <span className="tabular-nums text-text-muted">
            ({applied.protein_g}p · {applied.carbs_g}c · {applied.fat_g}f)
          </span>
          .
        </p>
      </div>
    );
  }

  if (suggestion.status === "insufficient_data") {
    return (
      <div className="mt-5 rounded-panel border border-edge bg-surface p-4">
        <p className="font-mono text-micro uppercase tracking-[0.14em] text-text-faint">
          Adaptive coaching · {label}
        </p>
        <p className="mt-2 text-sm leading-relaxed text-text-muted">
          Not enough data yet: {suggestion.reason}
        </p>
      </div>
    );
  }

  const s = suggestion.suggested;
  const noChange = suggestion.deltaKcal === 0;
  const delta = suggestion.deltaKcal;

  return (
    <div className="mt-5 rounded-panel border border-accent-dim bg-accent-faint p-4">
      <p className="font-mono text-micro uppercase tracking-[0.14em] text-accent">
        Adaptive coaching · {label}
      </p>

      {noChange ? (
        <p className="mt-2 text-sm leading-relaxed text-text">
          Your current targets already line up with your trend. No change needed
          this week. Nicely dialed in.
        </p>
      ) : (
        <>
          <p className="mt-2 text-sm leading-relaxed text-text">
            Based on your weight trend, your expenditure looks like about{" "}
            <span className="font-medium tabular-nums">
              {fmt(suggestion.estimatedTdee)}
            </span>{" "}
            kcal/day. For your {label} goal, consider:
          </p>
          <p className="mt-3 text-base font-medium tabular-nums text-text">
            {fmt(s.kcal)} kcal{" "}
            <span className="text-sm font-normal text-text-muted">
              ({delta > 0 ? "+" : ""}
              {fmt(delta)})
            </span>
          </p>
          <p className="mt-1 text-xs tabular-nums text-text-muted">
            {s.protein_g}p · {s.carbs_g}c · {s.fat_g}f
            <span className="text-text-faint">
              {" "}
              · {suggestion.proteinFloored ? "protein raised" : "protein kept"}
            </span>
          </p>
        </>
      )}

      {suggestion.proteinFloored && (
        <p className="mt-3 text-xs leading-relaxed text-text-muted">
          Raised protein to ~{s.protein_g}g, the muscle-building minimum
          (~1.6 g/kg) for your bodyweight.
        </p>
      )}
      {goal.mode === "lean_bulk" && (
        <p className="mt-2 text-xs leading-relaxed text-text-muted">
          A surplus builds muscle only alongside progressive resistance training.
          Without it, it&apos;s just weight gain.
        </p>
      )}
      {suggestion.rateWarning && (
        <p className="mt-3 rounded-control border border-warn/40 bg-warn/5 p-2 text-xs leading-relaxed text-warn">
          {suggestion.rateWarning}
        </p>
      )}
      {(suggestion.flooredByBmr || suggestion.flooredByHardFloor) && (
        <p className="mt-2 text-xs leading-relaxed text-text-muted">
          Held at a safe floor of {fmt(suggestion.floor)} kcal. We won&apos;t
          suggest going lower.
        </p>
      )}

      {!noChange &&
        (dismissed ? (
          <p className="mt-4 text-center text-xs text-text-faint">
            No problem, your targets are unchanged.
          </p>
        ) : (
          <div className="mt-4 flex gap-2">
            <button
              onClick={() => setDismissed(true)}
              className="h-10 flex-1 rounded-control border border-edge text-sm text-text-muted active:bg-surface"
            >
              Not now
            </button>
            <button
              onClick={() =>
                updateGoal.mutate(
                  { macroTargets: s },
                  { onSuccess: () => setApplied(s) },
                )
              }
              disabled={updateGoal.isPending}
              className="h-10 flex-1 rounded-control bg-accent text-sm font-medium text-base disabled:opacity-50"
            >
              {updateGoal.isPending ? "Applying…" : "Apply"}
            </button>
          </div>
        ))}
      {updateGoal.isError && (
        <p className="mt-2 text-center text-xs text-alert">
          Couldn&apos;t apply. Try again.
        </p>
      )}

      <p className="mt-3 text-[10px] leading-relaxed text-text-faint">
        General guidance to support your chosen goal, not medical advice.
      </p>
    </div>
  );
}

function SlideHeading({ kicker, title }: { kicker: string; title: string }) {
  return (
    <div>
      <p className="font-mono text-label uppercase tracking-[0.18em] text-text-faint">
        {kicker}
      </p>
      <h3 className="mt-1 text-2xl font-medium tracking-tight">{title}</h3>
    </div>
  );
}

function WinsSlide({
  agg,
  weightTargetKg,
}: {
  agg: WeekAggregate;
  weightTargetKg: number | null;
}) {
  const wins: string[] = [];
  if (agg.currentStreak > 0) {
    wins.push(`${agg.currentStreak}-day logging streak, and counting`);
  }
  if (agg.daysHitProtein > 0) {
    wins.push(`Hit your protein target on ${agg.daysHitProtein} of ${agg.loggedDays} days`);
  }
  if (agg.daysHitCalories > 0) {
    wins.push(`Landed your calorie goal on ${agg.daysHitCalories} of ${agg.loggedDays} days`);
  }
  if (agg.bestDay) {
    wins.push(
      `Most complete day: ${shortDate(agg.bestDay.date)} at ${Math.round(agg.bestDay.completeness * 100)}%`,
    );
  }
  const weightWin = weightProgress(agg, weightTargetKg);
  if (weightWin) wins.push(weightWin);

  if (wins.length === 0) {
    wins.push("You showed up and logged your week. That's the foundation.");
  }

  return (
    <div className="m-auto w-full">
      <SlideHeading kicker="Wins first" title="What went well" />
      <ul className="mt-6 space-y-3">
        {wins.map((w, idx) => (
          <li key={idx} className="flex gap-3 text-base leading-relaxed">
            <span className="text-accent">✦</span>
            <span>{w}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** A motivating weight line — direction relative to goal, or just the trend. */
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

function PhotosSlide({ photos }: { photos: PhotoDTO[] }) {
  return (
    <div className="m-auto w-full">
      <SlideHeading kicker="This week" title="Your photos" />
      {photos.length === 0 ? (
        <p className="mt-8 text-center text-sm text-text-faint">
          No progress photos this week. Snap one anytime from the Body tab.
        </p>
      ) : (
        <div className="mt-6 grid grid-cols-2 gap-3">
          {photos.map((p) => (
            <figure key={p.id} className="overflow-hidden rounded-panel border border-edge bg-surface">
              {p.url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={p.url}
                  alt={`Progress photo ${shortDate(p.date)}`}
                  className="aspect-[3/4] w-full object-cover"
                />
              ) : (
                <div className="grid aspect-[3/4] w-full place-items-center text-xs text-text-faint">
                  {shortDate(p.date)}
                </div>
              )}
              <figcaption className="px-2 py-1.5 text-xs text-text-faint">
                {shortDate(p.date)}
              </figcaption>
            </figure>
          ))}
        </div>
      )}
    </div>
  );
}

function NumbersSlide({ agg }: { agg: WeekAggregate }) {
  const netLb = agg.weight.netChange != null ? kgToLb(agg.weight.netChange) : null;
  const avgMacro = mean(agg.macroCompletionSeries.map((p) => p.value));
  const avgMicro = mean(agg.microCompletenessSeries.map((p) => p.value));

  const rows: [string, string][] = [
    [
      "Weight trend",
      netLb != null ? `${netLb > 0 ? "+" : ""}${fmt(netLb, 1)} lb` : "—",
    ],
    ["Avg sleep", agg.sleepAvg != null ? `${fmt(agg.sleepAvg, 1)} h` : "—"],
    ["Avg water", agg.waterAvg != null ? `${fmt(agg.waterAvg / 1000, 1)} L` : "—"],
    ["Macro completion", avgMacro != null ? `${Math.round(avgMacro)}%` : "—"],
    ["Micro completeness", avgMicro != null ? `${Math.round(avgMicro)}%` : "—"],
    ["K:Na balance", agg.knaAvg != null ? `${agg.knaAvg.toFixed(1)}×` : "—"],
  ];

  return (
    <div className="m-auto w-full">
      <SlideHeading kicker="By the numbers" title="Your week, measured" />
      <dl className="mt-6 divide-y divide-edge">
        {rows.map(([label, value]) => (
          <div key={label} className="flex items-baseline justify-between py-3">
            <dt className="text-sm text-text-muted">{label}</dt>
            <dd className="font-mono text-lg font-semibold tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

function mean(values: number[]): number | null {
  if (values.length === 0) return null;
  return values.reduce((s, v) => s + v, 0) / values.length;
}
