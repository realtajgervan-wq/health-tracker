"use client";

import { useState } from "react";
import type { CachedFood, NutrientKey } from "@/lib/food";
import { scaleProfile } from "@/lib/food/scale";
import { Button } from "@/components/ui/Button";
import { useSaveCustomFood, type CustomFoodPayload } from "./hooks";
import type { AddYourself } from "./scan/ScanStep";
import { FIELD, LABEL, MICRO_LABELS, NUM_FIELD } from "./format";
import s from "./log.module.css";

// Custom-food entry (SPEC §11 Part A). All nutrient fields are PER SERVING,
// exactly as printed on the label — the server converts to per-100g. Unfilled
// fields are omitted from the payload and stored as null (unknown), never 0.

const MACRO_FIELDS: Array<[NutrientKey, string, string]> = [
  ["energy_kcal", "calories", "kcal"],
  ["protein_g", "protein", "g"],
  ["carbs_g", "carbs", "g"],
  ["fat_g", "fat", "g"],
];

/** US-label-required micros, shown before the expandable full list. */
const LABEL_MICRO_KEYS: NutrientKey[] = [
  "fiber_g",
  "sugar_g",
  "sat_fat_g",
  "sodium_mg",
  "vitamin_d_mcg",
  "calcium_mg",
  "iron_mg",
  "potassium_mg",
];

const LABEL_MICROS = LABEL_MICRO_KEYS.map(
  (key) => MICRO_LABELS.find(([k]) => k === key)!,
);
const EXTRA_MICROS = MICRO_LABELS.filter(
  ([key]) => !LABEL_MICRO_KEYS.includes(key),
);

/** Input string per nutrient key; "" = not on the label. */
type Values = Partial<Record<NutrientKey, string>>;

function toInput(value: number | null): string {
  if (value === null) return "";
  return String(Math.round(value * 1e4) / 1e4);
}

export function CustomFoodForm({
  initial,
  initialName,
  seed,
  onSaved,
}: {
  /** Existing custom food to edit; omit to create. */
  initial?: CachedFood;
  /** Prefill for the name field when creating (e.g. the failed search). */
  initialName?: string;
  /** From a barcode scan that found nothing: saved as their own food for it. */
  seed?: AddYourself;
  onSaved: (food: CachedFood) => void;
}) {
  const [name, setName] = useState(initial?.name ?? initialName ?? "");
  const [brand, setBrand] = useState(initial?.brand ?? seed?.brand ?? "");
  const [grams, setGrams] = useState(
    initial ? toInput(initial.defaultServingG) : "",
  );
  const [values, setValues] = useState<Values>(() => {
    if (!initial) return {};
    // Stored per-100g, edited per-serving: scale back to the default serving.
    const perServing = scaleProfile(initial.per100g, initial.defaultServingG);
    return Object.fromEntries(
      [...MACRO_FIELDS, ...MICRO_LABELS]
        .map(([key]) => [key, toInput(perServing[key])])
        .filter(([, v]) => v !== ""),
    );
  });
  const [showAll, setShowAll] = useState(false);
  const save = useSaveCustomFood();

  const parsedGrams = Number(grams);
  const gramsValid = grams !== "" && Number.isFinite(parsedGrams) && parsedGrams > 0;

  function parseField(key: NutrientKey): number | null | "invalid" {
    const raw = (values[key] ?? "").trim();
    if (raw === "") return null;
    const n = Number(raw);
    return Number.isFinite(n) && n >= 0 ? n : "invalid";
  }

  const fieldsInvalid = [...MACRO_FIELDS, ...MICRO_LABELS].some(
    ([key]) => parseField(key) === "invalid",
  );
  const macrosFilled = MACRO_FIELDS.every(
    ([key]) => typeof parseField(key) === "number",
  );
  const canSave =
    name.trim() !== "" && gramsValid && macrosFilled && !fieldsInvalid;

  function submit() {
    if (!canSave || save.isPending) return;
    const perServing: CustomFoodPayload["perServing"] = {};
    for (const [key] of [...MACRO_FIELDS, ...MICRO_LABELS]) {
      const parsed = parseField(key);
      if (typeof parsed === "number") perServing[key] = parsed;
    }
    save.mutate(
      {
        id: initial?.id ?? undefined,
        payload: {
          name: name.trim(),
          brand: brand.trim() || null,
          servingGrams: parsedGrams,
          perServing,
          ...(seed && !initial ? { barcode: seed.barcode } : {}),
        },
      },
      { onSuccess: onSaved },
    );
  }

  const inputClass = `w-full ${FIELD}`;

  function nutrientRow([key, label, unit]: [NutrientKey, string, string]) {
    return (
      <label key={key} className="flex items-center justify-between gap-3">
        <span className="text-body text-text-muted">{label}</span>
        <span className="flex items-center gap-1.5">
          <input
            type="number"
            inputMode="decimal"
            min={0}
            value={values[key] ?? ""}
            onChange={(e) =>
              setValues((v) => ({ ...v, [key]: e.target.value }))
            }
            placeholder="—"
            className={`w-24 text-right ${NUM_FIELD}`}
            aria-label={`${label} per serving`}
          />
          <span className="w-8 font-mono text-micro uppercase tracking-[0.08em] text-text-faint">{unit}</span>
        </span>
      </label>
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-4">
        <div className="mb-4 flex flex-col gap-2">
          <input
            autoFocus={!initial}
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Name (e.g. Protein bar)"
            className={inputClass}
            aria-label="Name"
          />
          <input
            type="text"
            value={brand}
            onChange={(e) => setBrand(e.target.value)}
            placeholder="Brand (optional)"
            className={inputClass}
            aria-label="Brand"
          />
          <label className="flex items-center gap-2">
            <input
              type="number"
              inputMode="decimal"
              min={1}
              value={grams}
              onChange={(e) => setGrams(e.target.value)}
              placeholder="Serving size"
              className={`w-32 ${NUM_FIELD}`}
              aria-label="Serving size in grams"
            />
            <span className="text-body text-text-muted">g per serving</span>
          </label>
        </div>

        {seed && (
          <p className="num mb-3 px-1 text-label text-text-faint">
            Barcode {seed.barcode} · only you can see this food
          </p>
        )}
        <p className={`mb-2 px-1 ${LABEL}`}>Label values · per serving</p>

        <div className="glass mb-3 px-5 py-4">
          <div className="flex flex-col gap-2">
            {MACRO_FIELDS.map(nutrientRow)}
          </div>
        </div>

        <div className="glass px-5 py-4">
          <div className="flex flex-col gap-2">
            {LABEL_MICROS.map(nutrientRow)}
            {showAll && EXTRA_MICROS.map(nutrientRow)}
          </div>
          <button
            onClick={() => setShowAll((s) => !s)}
            className="mt-3 min-h-11 w-full rounded-control text-sm text-text-muted shadow-[inset_0_0_0_1px_var(--color-line)] transition-colors duration-[var(--dur-micro)] hover:text-text active:bg-white/5"
          >
            {showAll ? "Fewer micronutrients" : "All micronutrients"}
          </button>
        </div>
      </div>

      {/* Pinned under the scroller (a flex sibling, not an overlay), so it
          needs no fill or blur of its own; the sheet's glass shows through. */}
      <div className={`border-t border-line px-5 pt-3 ${s.safeBottom}`}>
        {save.isError && (
          <p className="mb-2 text-center text-label text-warn">
            Couldn&apos;t save. Try again.
          </p>
        )}
        {!macrosFilled && (
          <p className="mb-2 text-center text-label text-text-muted">
            Calories, protein, carbs and fat are required (enter 0 if the label
            says 0).
          </p>
        )}
        <Button onClick={submit} disabled={!canSave || save.isPending} className="min-h-12 w-full">
          {save.isPending
            ? "Saving…"
            : initial
              ? "Save changes"
              : "Save custom food"}
        </Button>
      </div>
    </div>
  );
}
