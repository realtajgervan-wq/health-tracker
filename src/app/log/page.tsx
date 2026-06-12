"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { addDays, DAY_RE, dayLabel, todayLocal } from "@/lib/date";
import { scaleProfile, sumProfiles } from "@/lib/food/scale";
import { MEALS, type Meal } from "@/lib/log/types";
import { useDayLog } from "@/components/log/hooks";
import { TotalsBar } from "@/components/log/TotalsBar";
import { MealSection } from "@/components/log/MealSection";
import { AddFoodOverlay } from "@/components/log/AddFoodOverlay";

// useSearchParams must sit under a Suspense boundary so the rest of the
// route can still be prerendered.
export default function LogPage() {
  return (
    <Suspense fallback={null}>
      <LogView />
    </Suspense>
  );
}

/** Sensible meal for the dashboard's quick-add (?add=1) by time of day. */
function mealForNow(): Meal {
  const hour = new Date().getHours();
  if (hour < 11) return "breakfast";
  if (hour < 16) return "lunch";
  if (hour < 21) return "dinner";
  return "snack";
}

function LogView() {
  const params = useSearchParams();
  const paramDate = params.get("date");

  const [date, setDate] = useState(() =>
    paramDate && DAY_RE.test(paramDate) ? paramDate : todayLocal(),
  );
  const [addTo, setAddTo] = useState<Meal | null>(() =>
    params.get("add") ? mealForNow() : null,
  );
  const { data: entries = [], isLoading, isError } = useDayLog(date);

  const totals = sumProfiles(
    entries.map((e) => scaleProfile(e.food.per100g, e.gramsConsumed)),
  );

  const closeAdd = () => {
    setAddTo(null);
    // Drop ?add=1 once consumed so a refresh doesn't reopen the overlay.
    if (params.get("add")) window.history.replaceState(null, "", "/log");
  };

  return (
    <main className="mx-auto w-full max-w-md flex-1 px-4 pb-24">
      <header className="sticky top-0 z-10 -mx-4 bg-base/95 px-4 pb-3 pt-5 backdrop-blur">
        <div className="mb-3 flex items-baseline justify-between">
          <p className="text-xs uppercase tracking-[0.2em] text-text-faint">Log</p>
          <Link href="/" className="text-sm text-accent">
            ← Dashboard
          </Link>
        </div>

        <div className="mb-4 flex items-center justify-between">
          <button
            onClick={() => setDate((d) => addDays(d, -1))}
            aria-label="Previous day"
            className="grid h-10 w-10 place-items-center rounded-control border border-edge text-text-muted active:bg-surface"
          >
            ‹
          </button>
          <label className="relative text-center">
            <span className="block text-lg font-medium tracking-tight">
              {dayLabel(date)}
            </span>
            <span className="block font-mono text-xs text-text-faint tabular-nums">
              {date}
            </span>
            <input
              type="date"
              value={date}
              onChange={(e) => e.target.value && setDate(e.target.value)}
              aria-label="Pick date"
              className="absolute inset-0 cursor-pointer opacity-0"
            />
          </label>
          <button
            onClick={() => setDate((d) => addDays(d, 1))}
            aria-label="Next day"
            className="grid h-10 w-10 place-items-center rounded-control border border-edge text-text-muted active:bg-surface"
          >
            ›
          </button>
        </div>

        <TotalsBar totals={totals} />
      </header>

      {isError ? (
        <p className="mt-8 text-center text-sm text-warn">
          Couldn&apos;t load this day. Check the connection and try again.
        </p>
      ) : (
        <div className="mt-2 space-y-6">
          {MEALS.map((meal) => (
            <MealSection
              key={meal}
              meal={meal}
              date={date}
              entries={entries.filter((e) => e.meal === meal)}
              loading={isLoading}
              onAdd={() => setAddTo(meal)}
            />
          ))}
        </div>
      )}

      {addTo && <AddFoodOverlay meal={addTo} date={date} onClose={closeAdd} />}
    </main>
  );
}
