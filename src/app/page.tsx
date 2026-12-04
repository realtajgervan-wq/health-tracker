"use client";

// Today (SPEC.md §5, DESIGN-v2 §Home screen graphics). The top of the page is a
// layered composition, back to front: the aura glow, the calorie hero ring on
// its frosted disc, then the macro pills. Scrolling scales the hero down and
// dims the aura (useScrollDepth). Below it, the feed: one big thing, the week
// strip (tap a pip to view that day), the day's meal timeline, contributors
// (micros), Weekly Wrapped and the optional weigh-in. Goals are edited on
// /goals; its mutations invalidate ["goal"], so target changes show up here.
//
// Reward moments (DESIGN-v2 §Reward moments): useDayMoments fires today's
// macro hits, Day locked and Week complete through the RewardProvider queue
// (once per (date, type), even when the day was locked on /log first), and
// useLastSeen shows the quiet "+32 g protein" chip after any log.

import { useState, useSyncExternalStore, type CSSProperties } from "react";
import { dayLabel, todayLocal } from "@/lib/date";
import { scaleProfile, sumProfiles } from "@/lib/food/scale";
import { scoreDay, type DayScore } from "@/lib/goals/score";
import type { NutrientProfile } from "@/lib/food/types";
import type { MacroTargets } from "@/lib/goals/types";
import { DAY_LOCK, isDayLocked, macroPct } from "@/lib/rewards/criteria";
import homeStyles from "@/components/home/home.module.css";
import { useDayLog } from "@/components/log/hooks";
import { useGoal } from "@/components/dashboard/hooks";
import { PageHeader } from "@/components/ui/PageHeader";
import { DayNav } from "@/components/ui/DayNav";
import { Aura, type AuraState } from "@/components/home/Aura";
import { HeroRing } from "@/components/home/HeroRing";
import { MacroPills } from "@/components/home/MacroPills";
import { useScrollDepth } from "@/components/home/useScrollDepth";
import { OneBigThing } from "@/components/home/OneBigThing";
import { WeekStrip, useWeekStatus } from "@/components/home/WeekStrip";
import { useDayMoments } from "@/components/home/useDayMoments";
import { useLastSeen } from "@/components/home/useLastSeen";
import { DayTimeline } from "@/components/home/DayTimeline";
import { Contributors } from "@/components/home/Contributors";
import { emphasizedKeys } from "@/lib/goals/presets";
import { WeighInPrompt } from "@/components/dashboard/WeighInPrompt";
import { WeeklyWrappedButton } from "@/components/progress/WeeklyWrapped";
import { LogAgainButton, canLogAgain } from "@/components/log/LogAgainButton";

/** Aura tint: indigo once the day is locked, a faint amber when calories pass
 *  the Day-locked ceiling or a micro is over its ceiling (sodium), else teal. */
function auraStateFor(
  totals: NutrientProfile,
  targets: MacroTargets,
  score: DayScore,
): AuraState {
  if (isDayLocked(totals, targets)) return "locked";
  // Warm only past the Day-locked ceiling (>110% kcal) or a micro over its
  // ceiling. 100-110% kcal reads "On target" on the dial, so it stays teal:
  // reaching target must never look like a warning.
  const kcal = macroPct("kcal", totals, targets);
  const microOver = score.micros.some((m) => m.status === "over");
  if ((kcal !== null && kcal > DAY_LOCK.kcalMaxPct) || microOver) return "warm";
  return "track";
}

// "Today" is decided on the client only. This route is prerendered at build
// time, so reading the clock during SSR would bake the build day into the
// HTML (a hydration mismatch on every later day, and the server's timezone
// rather than the user's). The server renders the quiet loading shell.
const noSubscribe = () => () => {};

export default function DashboardPage() {
  const today = useSyncExternalStore(noSubscribe, todayLocal, () => null);
  if (today === null) {
    return (
      <div className="flex w-full flex-1 flex-col overflow-x-clip">
        <main className="mx-auto w-full max-w-md flex-1 px-4 pb-6">
          <PageHeader label="Today" />
          <p className="mt-8 text-center text-sm text-text-faint">Loading…</p>
        </main>
      </div>
    );
  }
  // A new key past midnight starts the new day fresh.
  return <Dashboard key={today} today={today} />;
}

function Dashboard({ today }: { today: string }) {
  const [date, setDate] = useState(today);
  const day = useDayLog(date);
  const goal = useGoal();

  const entries = day.data ?? [];
  const totals = sumProfiles(
    entries.map((e) => scaleProfile(e.food.per100g, e.gramsConsumed)),
  );
  const score = goal.data ? scoreDay(totals, goal.data.microTargets) : null;
  const { heroRef, auraRef, heroClassName, auraClassName } = useScrollDepth();

  const targets = goal.data?.macroTargets;
  const locked = isDayLocked(totals, targets);
  const isToday = date === today;
  const loaded = !!score && !!targets;
  // Moments and the delta chip only read settled numbers: the day's log has
  // arrived and isn't mid-refetch (no zeros while loading, no stale cache).
  const settled = loaded && day.data !== undefined && !day.isFetching;

  const week = useWeekStatus(today);
  const moments = useDayMoments({
    date,
    today,
    totals,
    macroTargets: targets,
    loaded: settled,
    week: {
      allLogged: week.allLogged,
      weekStart: week.weekStart,
      loaded: !week.isLoading && !week.isError,
    },
  });
  const chip = useLastSeen({ date, totals, targets, loaded: settled });

  return (
    // Clips horizontally at the viewport so the aura can bleed to the screen
    // edges without ever adding a horizontal scroll. `clip` (not hidden) makes
    // no scroll container, so the sticky header still sticks.
    <div className="flex w-full flex-1 flex-col overflow-x-clip">
      <main className="mx-auto w-full max-w-md flex-1 px-4 pb-6">
        <PageHeader
          label={isToday ? "Today" : dayLabel(date)}
          meta={
            loaded && locked ? (
              <span className="text-protein">Day locked</span>
            ) : undefined
          }
        >
          <DayNav date={date} onChange={setDate} />
        </PageHeader>

        {day.isError || goal.isError ? (
          <p className="mt-8 text-center text-sm text-alert">
            Couldn&apos;t load this day. Check the connection and try again.
          </p>
        ) : !score || !targets ? (
          <p className="mt-8 text-center text-sm text-text-faint">Loading…</p>
        ) : (
          <>
            <section aria-label="Energy and macros" className={`${homeStyles.stage} pt-4`}>
              <div className={homeStyles.heroSlot}>
                <Aura
                  ref={auraRef}
                  className={auraClassName}
                  state={auraStateFor(totals, targets, score)}
                />
                {/* Scaled on scroll: must never hold fixed-position children. */}
                <div ref={heroRef} className={heroClassName}>
                  <HeroRing
                    consumed={totals.energy_kcal ?? 0}
                    target={targets.kcal}
                    locked={locked}
                    lockMoment={moments.dayLocked?.id ?? null}
                    chip={chip}
                  />
                </div>
              </div>
              {/* No top margin: the ring box already ends ~20px below "to go". */}
              <MacroPills
                macros={{
                  protein: { value: totals.protein_g ?? 0, target: targets.protein_g },
                  carbs: { value: totals.carbs_g ?? 0, target: targets.carbs_g },
                  fat: { value: totals.fat_g ?? 0, target: targets.fat_g },
                }}
                pulse={moments.pulse}
              />
            </section>

            {/* The feed: generous rhythm, each card revealed once in order. */}
            <div className="mt-10 space-y-5">
              <div className="boot-reveal" style={{ "--i": 1 } as CSSProperties}>
                <OneBigThing
                  totals={totals}
                  macroTargets={targets}
                  microScore={score}
                  locked={locked}
                  isToday={isToday}
                  hasEntries={entries.length > 0}
                  emphasized={emphasizedKeys(goal.data!.activePresets)}
                />
              </div>

              <div className="boot-reveal" style={{ "--i": 2 } as CSSProperties}>
                <WeekStrip today={today} selected={date} onSelect={setDate} />
              </div>

              <div className="boot-reveal" style={{ "--i": 3 } as CSSProperties}>
                <DayTimeline
                  key={date}
                  entries={entries}
                  date={date}
                  isToday={isToday}
                  title={isToday ? "Today's meals" : "Meals"}
                  rowAction={(entry) =>
                    canLogAgain(entry.date) ? <LogAgainButton entry={entry} /> : null
                  }
                />
              </div>

              <div className="boot-reveal" style={{ "--i": 4 } as CSSProperties}>
                <Contributors
                  key={date}
                  score={score}
                  totals={totals}
                  hasEntries={entries.length > 0}
                  isToday={isToday}
                  activePresets={goal.data!.activePresets}
                />
              </div>

              <div className="boot-reveal" style={{ "--i": 5 } as CSSProperties}>
                <WeeklyWrappedButton />
              </div>
              <WeighInPrompt date={date} />
            </div>
          </>
        )}
      </main>
    </div>
  );
}
