"use client";

import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { DAY_RE, todayLocal } from "@/lib/date";
import { scaleProfile, sumProfiles } from "@/lib/food/scale";
import { MEALS, type Meal } from "@/lib/log/types";
import { useDayLog } from "@/components/log/hooks";
import { PageHeader, DashboardLink } from "@/components/ui/PageHeader";
import { DayNav } from "@/components/ui/DayNav";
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
      <PageHeader label="Log" right={<DashboardLink />}>
        <DayNav date={date} onChange={setDate} />
        <div className="mt-3">
          <TotalsBar totals={totals} />
        </div>
      </PageHeader>

      {isError ? (
        <p className="mt-8 text-center text-sm text-alert">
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
