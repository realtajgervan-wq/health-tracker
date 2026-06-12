"use client";

import { useState } from "react";
import type { CachedFood } from "@/lib/food";
import { scaleProfile } from "@/lib/food/scale";
import type { Meal } from "@/lib/log/types";
import { useAddEntry, useFoodSearch } from "./hooks";
import { fmt, fmtMicro, MICRO_LABELS } from "./format";

// Full-screen mobile-first add flow: search USDA -> pick food -> choose
// serving (options chips or free grams) -> live computed preview -> add.
export function AddFoodOverlay({
  meal,
  date,
  onClose,
}: {
  meal: Meal;
  date: string;
  onClose: () => void;
}) {
  const [selected, setSelected] = useState<CachedFood | null>(null);

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-base">
      <header className="mx-auto flex w-full max-w-md items-center gap-3 px-4 pb-3 pt-5">
        <button
          onClick={() => (selected ? setSelected(null) : onClose())}
          aria-label="Back"
          className="grid h-10 w-10 shrink-0 place-items-center rounded-control border border-edge text-text-muted active:bg-surface"
        >
          ‹
        </button>
        <div className="min-w-0">
          <p className="text-xs uppercase tracking-[0.2em] text-text-faint">
            Add to {meal}
          </p>
          <p className="truncate text-sm text-text-muted">
            {selected ? selected.name : "Search foods"}
          </p>
        </div>
      </header>

      {selected ? (
        <ServingStep
          food={selected}
          meal={meal}
          date={date}
          onDone={onClose}
        />
      ) : (
        <SearchStep onPick={setSelected} />
      )}
    </div>
  );
}

function SearchStep({ onPick }: { onPick: (food: CachedFood) => void }) {
  const [input, setInput] = useState("");
  const { query, result } = useFoodSearch(input);

  return (
    <div className="mx-auto flex w-full max-w-md min-h-0 flex-1 flex-col px-4">
      <input
        autoFocus
        type="search"
        value={input}
        onChange={(e) => setInput(e.target.value)}
        placeholder="Search foods (e.g. chicken breast)"
        className="w-full rounded-control border border-edge bg-surface px-4 py-3 text-sm outline-none placeholder:text-text-faint focus:border-accent-dim"
      />

      <div className="min-h-0 flex-1 overflow-y-auto pb-8 pt-3">
        {result.isFetching && (
          <p className="px-1 py-3 text-sm text-text-faint">Searching…</p>
        )}
        {result.isError && (
          <p className="px-1 py-3 text-sm text-warn">
            Search failed — try again in a moment.
          </p>
        )}
        {result.data?.length === 0 && (
          <p className="px-1 py-3 text-sm text-text-faint">
            No foods found for &ldquo;{query}&rdquo;
          </p>
        )}

        {result.data && result.data.length > 0 && (
          <ul className="overflow-hidden rounded-panel border border-edge bg-surface">
            {result.data.map((food) => {
              const p = food.per100g;
              return (
                <li key={`${food.source}:${food.sourceId}`}>
                  <button
                    onClick={() => onPick(food)}
                    className="w-full border-b border-edge px-4 py-3 text-left last:border-0 active:bg-surface-raised"
                  >
                    <p className="truncate text-sm">{food.name}</p>
                    <p className="mt-0.5 font-mono text-[11px] tabular-nums text-text-muted">
                      {food.brand && (
                        <span className="text-text-faint">{food.brand} · </span>
                      )}
                      {fmt(p.energy_kcal)} kcal · P {fmt(p.protein_g, 1)} · C{" "}
                      {fmt(p.carbs_g, 1)} · F {fmt(p.fat_g, 1)}
                      <span className="text-text-faint"> / 100 g</span>
                    </p>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}

function ServingStep({
  food,
  meal,
  date,
  onDone,
}: {
  food: CachedFood;
  meal: Meal;
  date: string;
  onDone: () => void;
}) {
  const [grams, setGrams] = useState(String(food.defaultServingG));
  const add = useAddEntry(date);

  const parsedGrams = Number(grams);
  const gramsValid = Number.isFinite(parsedGrams) && parsedGrams > 0;
  const scaled = scaleProfile(food.per100g, gramsValid ? parsedGrams : 0);
  const micros = MICRO_LABELS.filter(([key]) => food.per100g[key] !== null);

  function submit() {
    if (!gramsValid || !food.id) return;
    add.mutate(
      { meal, foodId: food.id, gramsConsumed: parsedGrams },
      { onSuccess: onDone },
    );
  }

  return (
    <div className="mx-auto flex w-full max-w-md min-h-0 flex-1 flex-col px-4">
      <div className="min-h-0 flex-1 overflow-y-auto pb-4">
        <div className="mb-3 flex flex-wrap gap-2">
          {food.servingOptions.map((option) => (
            <button
              key={option.label}
              onClick={() => setGrams(String(option.grams))}
              className={`rounded-control border px-3 py-2 text-xs ${
                parsedGrams === option.grams
                  ? "border-accent-dim bg-accent-faint text-accent"
                  : "border-edge bg-surface text-text-muted"
              }`}
            >
              {option.label}
              <span className="ml-1.5 font-mono tabular-nums text-text-faint">
                {fmt(option.grams)} g
              </span>
            </button>
          ))}
        </div>

        <label className="mb-4 flex items-center gap-2">
          <input
            type="number"
            inputMode="decimal"
            min={1}
            value={grams}
            onChange={(e) => setGrams(e.target.value)}
            className="w-28 rounded-control border border-edge bg-surface px-3 py-2.5 text-sm tabular-nums outline-none focus:border-accent-dim"
            aria-label="Grams"
          />
          <span className="text-sm text-text-muted">g</span>
        </label>

        <dl className="mb-3 grid grid-cols-4 gap-2 text-center">
          {[
            { label: "kcal", value: fmt(scaled.energy_kcal), accent: true },
            { label: "protein", value: `${fmt(scaled.protein_g, 1)} g` },
            { label: "carbs", value: `${fmt(scaled.carbs_g, 1)} g` },
            { label: "fat", value: `${fmt(scaled.fat_g, 1)} g` },
          ].map(({ label, value, accent }) => (
            <div
              key={label}
              className="rounded-control border border-edge bg-surface py-3"
            >
              <dd
                className={`text-base font-medium tabular-nums ${
                  accent ? "text-accent" : ""
                }`}
              >
                {value}
              </dd>
              <dt className="mt-0.5 text-[11px] text-text-muted">{label}</dt>
            </div>
          ))}
        </dl>

        {micros.length > 0 && (
          <div className="rounded-panel border border-edge bg-surface px-4 py-3">
            <p className="mb-2 text-[11px] uppercase tracking-[0.15em] text-text-faint">
              Micros · {fmt(gramsValid ? parsedGrams : null)} g
            </p>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-1.5">
              {micros.map(([key, label, unit]) => (
                <div key={key} className="flex items-baseline justify-between gap-2">
                  <dt className="text-xs text-text-muted">{label}</dt>
                  <dd className="font-mono text-xs tabular-nums">
                    {fmtMicro(scaled[key])}
                    <span className="text-text-faint"> {unit}</span>
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        )}
      </div>

      <div className="sticky bottom-0 -mx-4 bg-base/95 px-4 pb-6 pt-3 backdrop-blur">
        {add.isError && (
          <p className="mb-2 text-center text-xs text-warn">
            Couldn&apos;t add — try again.
          </p>
        )}
        <button
          onClick={submit}
          disabled={!gramsValid || add.isPending}
          className="glow-accent w-full rounded-control bg-accent-faint py-3.5 text-sm font-medium capitalize text-accent disabled:opacity-50"
        >
          {add.isPending ? "Adding…" : `Add to ${meal}`}
        </button>
      </div>
    </div>
  );
}
