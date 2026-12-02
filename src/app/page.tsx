"use client";

// Today (SPEC.md §5, DESIGN-v2 §Home screen graphics). The top of the page is a
// layered composition, back to front: the aura glow, the calorie hero ring on
// its frosted disc, then the macro pills. Scrolling scales the hero down and
// dims the aura (useScrollDepth). Goals are edited on /goals; its mutations
// invalidate ["goal"], so target changes show up here live.

import Link from "next/link";
import { useState, type CSSProperties } from "react";
import { todayLocal } from "@/lib/date";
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
import { MicroPanel } from "@/components/dashboard/MicroPanel";
import { WeighInPrompt } from "@/components/dashboard/WeighInPrompt";
import { WeeklyWrappedButton } from "@/components/progress/WeeklyWrapped";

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

const NAV = [
  { href: "/progress", label: "Progress" },
  { href: "/biometrics", label: "Body" },
  { href: "/goals", label: "Goals" },
];

export default function DashboardPage() {
  const [date, setDate] = useState(todayLocal);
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

  return (
    // Clips horizontally at the viewport so the aura can bleed to the screen
    // edges without ever adding a horizontal scroll. `clip` (not hidden) makes
    // no scroll container, so the sticky header still sticks.
    <div className="flex w-full flex-1 flex-col overflow-x-clip">
      <main className="mx-auto w-full max-w-md flex-1 px-4 pb-28">
        <PageHeader
          label="Dashboard"
          right={
            <nav className="flex items-center gap-4 text-sm">
              {NAV.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  className="text-text-muted transition-colors hover:text-text"
                >
                  {item.label}
                </Link>
              ))}
              <Link href={`/log?date=${date}`} className="text-accent">
                Log →
              </Link>
            </nav>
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
              />
            </section>

            <div className="mt-12 space-y-4">
              <div className="boot-reveal" style={{ "--i": 1 } as CSSProperties}>
                <MicroPanel
                  score={score}
                  totals={totals}
                  hasEntries={entries.length > 0}
                  activePresets={goal.data!.activePresets}
                />
              </div>

              <div className="boot-reveal" style={{ "--i": 2 } as CSSProperties}>
                <WeeklyWrappedButton />
              </div>
              <WeighInPrompt date={date} />
            </div>
          </>
        )}

        <Link
          href={`/log?date=${date}&add=1`}
          aria-label="Quick add food"
          className="glow-accent fixed bottom-6 right-6 grid h-14 w-14 place-items-center rounded-full bg-accent text-2xl font-medium text-bg transition-transform active:scale-95"
        >
          +
        </Link>
      </main>
    </div>
  );
}
