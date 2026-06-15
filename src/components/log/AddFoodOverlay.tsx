"use client";

import { useState } from "react";
import type { CachedFood } from "@/lib/food";
import { scaleProfile } from "@/lib/food/scale";
import type { Meal } from "@/lib/log/types";
import { CustomFoodForm } from "./CustomFoodForm";
import { useAddEntry, useFoodSearch } from "./hooks";
import { fmt, fmtMicro, MICRO_LABELS } from "./format";

// Full-screen mobile-first add flow: search USDA -> pick food -> choose
// serving (options chips or free grams) -> live computed preview -> add.
// Custom foods (SPEC §11): create from search, edit from the serving step;
// either way the saved food lands in the serving step ready to log.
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
  const [form, setForm] = useState<
    { mode: "create"; initialName: string } | { mode: "edit" } | null
  >(null);

  function back() {
    if (form) setForm(null); // create -> search, edit -> serving step
    else if (selected) setSelected(null);
    else onClose();
  }

  const title = form
    ? form.mode === "create"
      ? "Create custom food"
      : `Edit ${selected?.name}`
    : selected
      ? selected.name
      : "Search foods";

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-base">
      <header className="mx-auto flex w-full max-w-md items-center gap-3 px-4 pb-3 pt-5">
        <button
          onClick={back}
          aria-label="Back"
          className="grid h-11 w-11 shrink-0 place-items-center rounded-control border border-edge text-text-muted transition-colors hover:text-text active:bg-surface-raised"
        >
          ‹
        </button>
        <div className="min-w-0">
          <p className="font-mono text-label uppercase tracking-[0.18em] text-text-faint">
            Add to {meal}
          </p>
          <p className="truncate text-sm text-text-muted">{title}</p>
        </div>
      </header>

      {form ? (
        <CustomFoodForm
          initial={form.mode === "edit" ? selected ?? undefined : undefined}
          initialName={form.mode === "create" ? form.initialName : undefined}
          onSaved={(food) => {
            setSelected(food);
            setForm(null);
          }}
        />
      ) : selected ? (
        <ServingStep
          food={selected}
          meal={meal}
          date={date}
          onDone={onClose}
          onEdit={
            selected.source === "custom" ? () => setForm({ mode: "edit" }) : undefined
          }
        />
      ) : (
        <SearchStep
          onPick={setSelected}
          onCreate={(initialName) => setForm({ mode: "create", initialName })}
        />
      )}
    </div>
  );
}

function SearchStep({
  onPick,
  onCreate,
}: {
  onPick: (food: CachedFood) => void;
  onCreate: (initialName: string) => void;
}) {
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
          <p className="px-1 py-3 text-sm text-alert">
            Search failed. Try again in a moment.
          </p>
        )}
        {result.data?.length === 0 && (
          <div className="px-1 py-3">
            <p className="text-sm text-text-faint">
              No foods found for &ldquo;{query}&rdquo;
            </p>
            <button
              onClick={() => onCreate(query)}
              className="mt-3 w-full rounded-control border border-accent-dim bg-accent-faint py-3 text-sm text-accent"
            >
              Can&apos;t find it? Create a custom food
            </button>
          </div>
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
                    <p className="truncate text-sm">
                      {food.name}
                      {food.source === "custom" && (
                        <span className="ml-2 rounded-control border border-accent-dim px-1.5 py-0.5 text-[10px] uppercase tracking-wider text-accent">
                          custom
                        </span>
                      )}
                    </p>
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

        {result.data?.length !== 0 && (
          <button
            onClick={() => onCreate(query)}
            className="mt-3 w-full rounded-control border border-edge py-3 text-sm text-text-muted active:bg-surface"
          >
            + Create custom food
          </button>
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
  onEdit,
}: {
  food: CachedFood;
  meal: Meal;
  date: string;
  onDone: () => void;
  /** Present only for custom foods: reopen the entry form prefilled. */
  onEdit?: () => void;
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
        {onEdit && (
          <button
            onClick={onEdit}
            className="mb-3 w-full rounded-control border border-edge py-2.5 text-xs text-text-muted active:bg-surface"
          >
            Edit custom food
          </button>
        )}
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
          <p className="mb-2 text-center text-xs text-alert">
            Couldn&apos;t add. Try again.
          </p>
        )}
        <button
          onClick={submit}
          disabled={!gramsValid || add.isPending}
          className="glow-accent w-full rounded-control bg-accent py-3.5 text-sm font-medium capitalize text-base transition-[transform,background-color] hover:bg-accent-press active:scale-[0.98] disabled:opacity-50 disabled:active:scale-100"
        >
          {add.isPending ? "Adding…" : `Add to ${meal}`}
        </button>
      </div>
    </div>
  );
}
