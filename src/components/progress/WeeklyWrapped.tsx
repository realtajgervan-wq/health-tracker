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
import { useProgress } from "./hooks";
import { buildNudges, weekGrade } from "@/lib/progress/wrapped";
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
            {shortDate(from)} – {shortDate(to)} · tap to open your Weekly Wrapped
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
  const photos = useQuery({
    queryKey: ["photos", from, to],
    queryFn: () =>
      api<{ photos: PhotoDTO[] }>(
        `/api/biometrics/photos?from=${from}&to=${to}`,
      ).then((r) => r.photos),
    staleTime: 5 * 60 * 1000,
  });

  const [i, setI] = useState(0);

  const slides = agg
    ? buildSlides(agg, photos.data ?? [], goal.data?.weightTargetKg ?? null)
    : [];
  const clamped = Math.min(i, Math.max(0, slides.length - 1));

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-base">
      <div className="flex items-center justify-between px-4 pt-5">
        <p className="text-xs uppercase tracking-[0.2em] text-text-faint">
          Weekly Wrapped
        </p>
        <button
          onClick={onClose}
          aria-label="Close"
          className="grid h-9 w-9 place-items-center rounded-control text-text-muted active:bg-surface"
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
          <p className="m-auto text-center text-sm text-warn">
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
  weightTargetKg: number | null,
): Slide[] {
  const slides: Slide[] = [];

  // 1. Opener
  slides.push({
    key: "opener",
    body: (
      <div className="m-auto text-center">
        <p className="text-sm uppercase tracking-[0.2em] text-text-faint">
          Your week
        </p>
        <p className="mt-2 text-2xl font-medium tracking-tight">
          {shortDate(agg.range.from)} – {shortDate(agg.range.to)}
        </p>
        <p className="mt-10 text-6xl font-medium tabular-nums text-accent">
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

  // 5. Improve
  slides.push({
    key: "improve",
    body: (
      <div className="m-auto w-full">
        <SlideHeading kicker="A few ideas" title="To build on" />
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
    ),
  });

  // 6. Optional encouraging grade
  const grade = weekGrade(agg);
  if (grade) {
    slides.push({
      key: "grade",
      body: (
        <div className="m-auto text-center">
          <p className="text-sm uppercase tracking-[0.2em] text-text-faint">
            Week grade
          </p>
          <p className="mt-6 text-7xl font-medium text-accent">{grade.letter}</p>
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

function SlideHeading({ kicker, title }: { kicker: string; title: string }) {
  return (
    <div>
      <p className="text-sm uppercase tracking-[0.2em] text-text-faint">{kicker}</p>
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
    wins.push(`${agg.currentStreak}-day logging streak — and counting`);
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
    wins.push("You showed up and logged your week — that's the foundation.");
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
          No progress photos this week — snap one anytime from the Body tab.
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
            <dd className="text-lg font-medium tabular-nums">{value}</dd>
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
