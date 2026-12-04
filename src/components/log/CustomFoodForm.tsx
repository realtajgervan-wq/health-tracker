"use client";

import { useEffect, useRef, useState } from "react";
import type { CachedFood, NutrientKey } from "@/lib/food";
import { scaleProfile } from "@/lib/food/scale";
import { Button } from "@/components/ui/Button";
import { useSaveCustomFood, type CustomFoodPayload } from "./hooks";
import type { AddYourself } from "./scan/ScanStep";
import { LabelPhotoButton } from "./scan/LabelPhotoButton";
import { readLabelPhoto } from "./scan/labelClient";
import { labelPrefill } from "@/lib/food/label";
import { FIELD, LABEL, MICRO_LABELS, NUM_FIELD } from "./format";
import s from "./log.module.css";

// Custom-food entry (SPEC §11 Part A). All nutrient fields are PER SERVING,
// exactly as printed on the label — the server converts to per-100g. Unfilled
// fields are omitted from the payload and stored as null (unknown), never 0.
// "Fill from a photo of the label" (when the label reader is set up) fills
// these same fields for review: nothing is saved until the person taps Save.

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
  photo,
  labelEnabled = false,
  onSaved,
}: {
  /** Existing custom food to edit; omit to create. */
  initial?: CachedFood;
  /** Prefill for the name field when creating (e.g. the failed search). */
  initialName?: string;
  /** From a barcode scan that found nothing: saved as their own food for it. */
  seed?: AddYourself;
  /** A label photo to read straight away (from the barcode "not found" step). */
  photo?: File;
  /** Show the photo option (the server has an ANTHROPIC_API_KEY). */
  labelEnabled?: boolean;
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

  // ---- label photo ----
  type Reading =
    | { status: "idle" }
    | { status: "reading" }
    | { status: "done"; notes: string[]; remaining: number }
    | { status: "error"; message: string };
  const [reading, setReading] = useState<Reading>(photo ? { status: "reading" } : { status: "idle" });
  const [fromPhoto, setFromPhoto] = useState<Set<NutrientKey>>(() => new Set());
  const started = useRef<File | null>(null);

  async function readPhoto(file: File) {
    started.current = file;
    setReading({ status: "reading" });
    try {
      const { reading: r, remaining } = await readLabelPhoto(file);
      const p = labelPrefill(r, { name: seed?.name, brand: seed?.brand });
      if (p.name) setName((cur) => (cur.trim() ? cur : p.name));
      if (p.brand) setBrand((cur) => (cur.trim() ? cur : p.brand));
      if (p.servingGrams) setGrams(p.servingGrams);
      setValues((cur) => ({ ...cur, ...p.values }));
      const keys = new Set(Object.keys(p.values) as NutrientKey[]);
      setFromPhoto(keys);
      if (EXTRA_MICROS.some(([k]) => keys.has(k))) setShowAll(true);
      setReading({ status: "done", notes: p.notes, remaining });
    } catch (e) {
      setReading({ status: "error", message: e instanceof Error ? e.message : "Couldn't read that photo." });
    }
  }

  // A photo handed in from the barcode step is read once (strict mode safe).
  useEffect(() => {
    if (photo && started.current !== photo) void readPhoto(photo);
  }, [photo]); // eslint-disable-line react-hooks/exhaustive-deps -- readPhoto only reads stable setters and seed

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
            className={`w-24 text-right ${NUM_FIELD} ${fromPhoto.has(key) ? "!border-accent/45" : ""}`}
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
        {!initial && (labelEnabled || reading.status !== "idle") && (
          <div className="mb-4" aria-live="polite">
            {reading.status === "reading" && (
              <div className="glass px-5 py-4">
                <p className="animate-pulse text-body text-text">Reading the label…</p>
                <p className="mt-1 text-label text-text-muted">Your photo is only used to read the numbers. It isn&apos;t kept.</p>
              </div>
            )}
            {reading.status === "done" && (
              <div className="rounded-[20px] bg-accent/[0.08] px-5 py-4 shadow-[inset_0_0_0_1px_rgb(154_219_228/0.3)]">
                <p className="text-body font-medium text-text">Filled from your photo</p>
                <p className="mt-1 text-label leading-relaxed text-text-muted">
                  Check each number against the label and fix anything that&apos;s off. Nothing is saved until you tap Save.
                </p>
                {reading.notes.length > 0 && (
                  <ul className="mt-2 list-disc space-y-1 pl-5 text-label text-text">
                    {reading.notes.map((n) => (
                      <li key={n}>{n}</li>
                    ))}
                  </ul>
                )}
              </div>
            )}
            {reading.status === "error" && (
              <p className="mb-2 rounded-[16px] bg-white/[0.04] px-4 py-3 text-label text-warn">{reading.message}</p>
            )}
            {reading.status !== "reading" && labelEnabled && (
              <LabelPhotoButton
                variant="secondary"
                className={`w-full ${reading.status === "done" ? "mt-2 min-h-11" : ""}`}
                onPick={(file) => void readPhoto(file)}
              >
                {reading.status === "idle" ? "Fill from a photo of the label" : "Try another photo"}
              </LabelPhotoButton>
            )}
            {reading.status === "done" && reading.remaining <= 10 && (
              <p className="mt-2 text-center text-label text-text-faint">
                {reading.remaining} label {reading.remaining === 1 ? "read" : "reads"} left today
              </p>
            )}
          </div>
        )}
        <div className="mb-4 flex flex-col gap-2">
          <input
            autoFocus={!initial && !photo}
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
        <Button
          onClick={submit}
          disabled={!canSave || save.isPending || reading.status === "reading"}
          className="min-h-12 w-full"
        >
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
