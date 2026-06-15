"use client";

import { scaleProfile, sumProfiles } from "@/lib/food/scale";
import type { LogEntryDTO, Meal } from "@/lib/log/types";
import { EntryRow } from "./EntryRow";
import { fmt } from "./format";

export function MealSection({
  meal,
  date,
  entries,
  loading,
  onAdd,
}: {
  meal: Meal;
  date: string;
  entries: LogEntryDTO[];
  loading: boolean;
  onAdd: () => void;
}) {
  const subtotal = sumProfiles(
    entries.map((e) => scaleProfile(e.food.per100g, e.gramsConsumed)),
  );

  return (
    <section>
      <div className="mb-2 flex items-baseline justify-between px-1">
        <h2 className="text-sm font-medium capitalize tracking-wide">{meal}</h2>
        {entries.length > 0 && (
          <span className="font-mono text-xs tabular-nums text-text-faint">
            {fmt(subtotal.energy_kcal)} kcal
          </span>
        )}
      </div>

      <div className="overflow-hidden rounded-panel border border-edge bg-surface">
        {entries.map((entry) => (
          <EntryRow key={entry.id} entry={entry} date={date} />
        ))}

        {entries.length === 0 && !loading && (
          <p className="border-b border-edge px-4 py-3 text-sm text-text-faint">
            Nothing logged yet
          </p>
        )}

        <button
          onClick={onAdd}
          className="w-full px-4 py-3 text-left text-sm text-accent active:bg-surface-raised"
        >
          + Add food
        </button>
      </div>
    </section>
  );
}
