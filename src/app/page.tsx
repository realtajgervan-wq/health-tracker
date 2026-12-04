"use client";

// Today (SPEC.md §5), v3 after design-refs/ANALYSIS.md. One atmospheric field
// behind the whole screen and type set directly on it: a quiet header, the
// calorie ring as the one hero, the day's headline, macros as one row of thin
// lines, then plain lists (meals, the week, micronutrients). No stacked cards;
// depth comes from translucent layers, blur and soft shadow only. One accent
// and one typeface (scoped tokens in today.module.css).
//
// Reward moments (DESIGN-v2 §Reward moments): useDayMoments fires today's
// macro hits, Day locked and Week complete through the RewardProvider queue
// (once per (date, type), even when the day was locked on /log first), and
// useLastSeen shows the quiet "+38 g protein" chip after any log.

import { useState, useSyncExternalStore, type CSSProperties } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { addDays, DAY_RE, dayLabel, todayLocal } from "@/lib/date";
import { scaleProfile, sumProfiles } from "@/lib/food/scale";
import { scoreDay } from "@/lib/goals/score";
import { isDayLocked } from "@/lib/rewards/criteria";
import { emphasizedKeys } from "@/lib/goals/presets";
import t from "@/components/home/today.module.css";
import { useDayLog } from "@/components/log/hooks";
import { useGoal } from "@/components/dashboard/hooks";
import { Atmosphere } from "@/components/home/Atmosphere";
import { ProfileButton } from "@/components/nav/ProfileButton";
import { HeroRing } from "@/components/home/HeroRing";
import { MacroLines } from "@/components/home/MacroLines";
import { OneBigThing } from "@/components/home/OneBigThing";
import { WeekStrip, useWeekStatus } from "@/components/home/WeekStrip";
import { useDayMoments } from "@/components/home/useDayMoments";
import { useLastSeen } from "@/components/home/useLastSeen";
import { DayTimeline } from "@/components/log/timeline/DayTimeline";
import { useViewedDay } from "@/components/log/AddFlow";
import { Contributors } from "@/components/home/Contributors";
import { WeighInPrompt } from "@/components/dashboard/WeighInPrompt";
import { SetupPrompt } from "@/components/home/SetupPrompt";
import { WeeklyWrappedButton } from "@/components/progress/WeeklyWrapped";

// "Today" is decided on the client only. This route is prerendered at build
// time, so reading the clock during SSR would bake the build day into the
// HTML (a hydration mismatch on every later day, and the server's timezone
// rather than the user's). The server renders the quiet shell.
const noSubscribe = () => () => {};

export default function DashboardPage() {
  const today = useSyncExternalStore(noSubscribe, todayLocal, () => null);
  if (today === null) {
    return (
      <div className={`${t.today} flex w-full flex-1 flex-col`}>
        <Atmosphere progress={0} locked={false} />
        <main className="mx-auto w-full max-w-md flex-1 px-5">
          <h1 className={`${t.headerTitle} pt-[calc(env(safe-area-inset-top)+18px)] text-center text-white`}>
            Today
          </h1>
        </main>
      </div>
    );
  }
  // A new key past midnight starts the new day fresh.
  return <Dashboard key={today} today={today} />;
}

/** "Fri 4 Dec": a friendly date, never the raw ISO string. */
function friendly(day: string): string {
  const [y, m, d] = day.split("-").map(Number);
  const date = new Date(y, m - 1, d);
  const weekday = date.toLocaleDateString("en-GB", { weekday: "short" });
  const month = date.toLocaleDateString("en-GB", { month: "short" });
  return `${weekday} ${d} ${month}`;
}

/** Header: the day's name over its date with quiet chevrons either side,
 *  centered, and the profile button at the top right. No container. The
 *  title doubles as a native date picker. */
function DayHeader({ date, onChange }: { date: string; onChange: (d: string) => void }) {
  const label = dayLabel(date);
  const relative = !/\d/.test(label);
  const arrow = `${t.press} grid h-11 w-11 shrink-0 place-items-center rounded-full text-white/55 hover:text-white active:bg-white/[0.06]`;
  return (
    <header className="relative flex items-center justify-center pt-[calc(env(safe-area-inset-top)+8px)]">
      <button type="button" onClick={() => onChange(addDays(date, -1))} aria-label="Previous day" className={arrow}>
        <ChevronLeft aria-hidden size={20} strokeWidth={1.75} />
      </button>
      <label className="relative flex min-h-11 min-w-28 flex-col items-center justify-center rounded-full px-2 text-center has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-accent">
        <h1 className={`${t.headerTitle} text-white`}>{relative ? label : friendly(date)}</h1>
        <span className="num mt-0.5 text-[13px] leading-tight text-white/45">
          {relative ? friendly(date) : date.slice(0, 4)}
        </span>
        <input
          type="date"
          value={date}
          onChange={(e) => e.target.value && onChange(e.target.value)}
          aria-label="Pick date"
          className="absolute inset-0 cursor-pointer opacity-0"
        />
      </label>
      <button type="button" onClick={() => onChange(addDays(date, 1))} aria-label="Next day" className={arrow}>
        <ChevronRight aria-hidden size={20} strokeWidth={1.75} />
      </button>
      <ProfileButton className="absolute right-0 bottom-0 -mr-1.5" />
    </header>
  );
}

/** ?date=YYYY-MM-DD (old /log links land here), consumed once. Client only:
 *  Dashboard never renders on the server. */
function initialDate(today: string): string {
  const raw = new URLSearchParams(window.location.search).get("date");
  if (!raw) return today;
  window.history.replaceState(null, "", "/");
  return DAY_RE.test(raw) ? raw : today;
}

function Dashboard({ today }: { today: string }) {
  const [date, setDate] = useState(() => initialDate(today));
  // The + button logs onto the day on screen.
  useViewedDay(date);
  const day = useDayLog(date);
  const goal = useGoal();

  const entries = day.data ?? [];
  const totals = sumProfiles(
    entries.map((e) => scaleProfile(e.food.per100g, e.gramsConsumed)),
  );
  const score = goal.data ? scoreDay(totals, goal.data.microTargets) : null;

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
  const progress = targets && targets.kcal > 0 ? (totals.energy_kcal ?? 0) / targets.kcal : 0;

  return (
    <div className={`${t.today} flex w-full flex-1 flex-col overflow-x-clip`}>
      <Atmosphere progress={loaded ? progress : 0} locked={loaded && locked} />
      <main className="mx-auto w-full max-w-md flex-1 px-5 pb-8">
        <DayHeader date={date} onChange={setDate} />
        <SetupPrompt className="mt-4" />

        {day.isError || goal.isError ? (
          <p className="mt-16 text-center text-[15px] text-white/60">
            Couldn&apos;t load this day. Check the connection and try again.
          </p>
        ) : !score || !targets ? (
          <p className="mt-16 text-center text-[15px] text-white/40">Loading…</p>
        ) : (
          <>
            <section aria-label="Energy and macros" className="mt-6">
              <HeroRing
                consumed={totals.energy_kcal ?? 0}
                target={targets.kcal}
                locked={locked}
                lockMoment={moments.dayLocked?.id ?? null}
                chip={chip}
              />
            </section>

            <OneBigThing
              className="-mt-6 px-2"
              totals={totals}
              macroTargets={targets}
              microScore={score}
              locked={locked}
              isToday={isToday}
              hasEntries={entries.length > 0}
              emphasized={emphasizedKeys(goal.data!.activePresets)}
            />

            <MacroLines
              className="mt-10"
              macros={{
                protein: { value: totals.protein_g ?? 0, target: targets.protein_g },
                carbs: { value: totals.carbs_g ?? 0, target: targets.carbs_g },
                fat: { value: totals.fat_g ?? 0, target: targets.fat_g },
              }}
              pulse={moments.pulse}
            />

            {/* Below the hero: plain sections on the background, revealed once. */}
            <div className="mt-14 space-y-12">
              <div className="boot-reveal" style={{ "--i": 1 } as CSSProperties}>
                <DayTimeline key={date} entries={entries} date={date} isToday={isToday} />
              </div>

              <div className="boot-reveal" style={{ "--i": 2 } as CSSProperties}>
                <WeekStrip today={today} selected={date} onSelect={setDate} />
              </div>

              <div className="boot-reveal" style={{ "--i": 3 } as CSSProperties}>
                <Contributors
                  key={date}
                  score={score}
                  totals={totals}
                  hasEntries={entries.length > 0}
                  isToday={isToday}
                  activePresets={goal.data!.activePresets}
                />
              </div>

              <WeighInPrompt date={date} />

              <div className="boot-reveal" style={{ "--i": 4 } as CSSProperties}>
                <WeeklyWrappedButton />
              </div>
            </div>
          </>
        )}
      </main>
    </div>
  );
}
