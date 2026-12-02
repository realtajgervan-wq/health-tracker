"use client";

import { Plus } from "lucide-react";
import { scaleProfile, sumProfiles } from "@/lib/food/scale";
import type { LogEntryDTO, Meal } from "@/lib/log/types";
import { GlassCard } from "@/components/ui/Glass";
import { EntryRow } from "./EntryRow";
import { MEAL_WORD } from "./feedback";
import { fmt } from "./format";

// One meal as a glass card: title + subtotal, the entries, and an add row.
// An empty meal reads as an invitation ("Nothing for lunch yet. Add food."),
// never as a warning.

export function MealSection({
  meal,
  date,
  entries,
  loading,
  onAdd,
  onLogged,
}: {
  meal: Meal;
  date: string;
  entries: LogEntryDTO[];
  loading: boolean;
  onAdd: () => void;
  onLogged?: (created: LogEntryDTO) => void;
}) {
  const subtotal = sumProfiles(
    entries.map((e) => scaleProfile(e.food.per100g, e.gramsConsumed)),
  );
  const headingId = `meal-${meal}`;

  return (
    <GlassCard as="section" padding="none" aria-labelledby={headingId} className="overflow-hidden">
      <div className="flex items-baseline justify-between gap-3 px-5 pb-3 pt-4">
        <h2 id={headingId} className="text-h2 font-medium capitalize tracking-tight text-text">
          {meal}
        </h2>
        {entries.length > 0 && (
          <span className="num text-body text-text-muted">
            {fmt(subtotal.energy_kcal)}
            <span className="ml-1 font-mono text-micro uppercase tracking-[0.08em] text-text-faint">
              kcal
            </span>
          </span>
        )}
      </div>

      {entries.length > 0 && (
        <ul>
          {entries.map((entry) => (
            <EntryRow key={entry.id} entry={entry} date={date} onLogged={onLogged} />
          ))}
        </ul>
      )}

      {entries.length === 0 && !loading && (
        <p className="-mt-1 px-5 pb-1 text-body text-text-muted">
          Nothing for {MEAL_WORD[meal]} yet.
        </p>
      )}

      <button
        type="button"
        onClick={onAdd}
        aria-label={`Add food to ${meal}`}
        className={`flex min-h-12 w-full items-center gap-2 px-5 text-left text-body font-medium text-accent transition-colors duration-[var(--dur-micro)] hover:text-accent-press active:bg-white/[0.03] ${
          entries.length > 0 ? "border-t border-line" : ""
        }`}
      >
        <Plus aria-hidden size={18} strokeWidth={1.75} />
        Add food
      </button>
    </GlassCard>
  );
}
