"use client";

import { Suspense, useCallback, useState } from "react";
import { useSearchParams } from "next/navigation";
import { DAY_RE, todayLocal } from "@/lib/date";
import { scaleProfile, sumProfiles } from "@/lib/food/scale";
import { MEALS, type LogEntryDTO, type Meal } from "@/lib/log/types";
import { useDayLog } from "@/components/log/hooks";
import { PageHeader } from "@/components/ui/PageHeader";
import { DayNav } from "@/components/ui/DayNav";
import { TotalsBar } from "@/components/log/TotalsBar";
import { MealSection } from "@/components/log/MealSection";
import { AddFoodOverlay } from "@/components/log/AddFoodOverlay";
import { UndoToast, type LoggedToast } from "@/components/log/UndoToast";

// useSearchParams must sit under a Suspense boundary so the rest of the
// route can still be prerendered.
export default function LogPage() {
  return (
    <Suspense fallback={null}>
      <LogView />
    </Suspense>
  );
}

/** Overlay state: closed, open on a specific meal, or "auto" = the default
 *  meal for the time of day. "auto" is resolved inside the overlay on the
 *  client only, so SSR never bakes in the server's clock (hydration-safe). */
type AddTarget = Meal | "auto" | null;

function LogView() {
  const params = useSearchParams();
  const paramDate = params.get("date");

  const [date, setDate] = useState(() =>
    paramDate && DAY_RE.test(paramDate) ? paramDate : todayLocal(),
  );
  const addParam = params.get("add");
  const [addTo, setAddTo] = useState<AddTarget>(() => (addParam ? "auto" : null));
  // The tab bar's Log button links to /log?add=1 from every screen, including
  // this one, where the page doesn't remount: open the overlay whenever ?add
  // newly appears (state adjusted during render, not in an effect).
  const [seenAdd, setSeenAdd] = useState(addParam);
  if (addParam !== seenAdd) {
    setSeenAdd(addParam);
    if (addParam) setAddTo("auto");
  }
  const [toast, setToast] = useState<LoggedToast | null>(null);
  const showLogged = useCallback(
    (entry: LogEntryDTO) => setToast((t) => ({ id: (t?.id ?? 0) + 1, entry })),
    [],
  );
  const dismissToast = useCallback(() => setToast(null), []);
  const { data: entries = [], isLoading, isError } = useDayLog(date);

  const totals = sumProfiles(
    entries.map((e) => scaleProfile(e.food.per100g, e.gramsConsumed)),
  );

  const closeAdd = () => {
    setAddTo(null);
    // Drop ?add=1 once consumed so a refresh doesn't reopen the overlay.
    if (addParam) window.history.replaceState(null, "", "/log");
  };

  return (
    <main className="mx-auto w-full max-w-md flex-1 px-4 pb-8">
      <PageHeader label="Log">
        <DayNav date={date} onChange={setDate} />
        <div className="mt-3">
          <TotalsBar totals={totals} />
        </div>
      </PageHeader>

      {isError ? (
        <p className="mt-8 text-center text-body text-text-muted">
          Couldn&apos;t load this day. Check the connection and try again.
        </p>
      ) : (
        <div className="mt-4 space-y-3">
          {MEALS.map((meal) => (
            <MealSection
              key={meal}
              meal={meal}
              date={date}
              entries={entries.filter((e) => e.meal === meal)}
              loading={isLoading}
              onAdd={() => setAddTo(meal)}
              onLogged={showLogged}
            />
          ))}
        </div>
      )}

      {addTo && (
        <AddFoodOverlay
          meal={addTo === "auto" ? null : addTo}
          date={date}
          onClose={closeAdd}
          onLogged={showLogged}
        />
      )}
      {toast && (
        <UndoToast key={toast.id} toast={toast} viewedDate={date} onDone={dismissToast} />
      )}
    </main>
  );
}
