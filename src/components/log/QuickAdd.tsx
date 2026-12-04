"use client";

import { useState } from "react";
import { kcalFromMacros, macroMismatch, QUICK_NAME } from "@/lib/food/quick";
import { formatClock } from "@/lib/log/time";
import type { LogEntryDTO } from "@/lib/log/types";
import { ErrorNote, tonalClass } from "@/components/goals/form";
import { fmt } from "./format";
import { useQuickAdd, type QuickInput } from "./hooks";
import s from "./log.module.css";

// Quick add: type calories (and protein, carbs, fat), optionally a name, and
// save. Two taps from anywhere: + then Quick add. A helper fills calories from
// the macros, and a gentle note appears when the numbers clearly don't agree.
// Stored as a private quick-add food, so micronutrients stay "unknown".

export interface QuickDraft {
  kcal: string;
  protein: string;
  carbs: string;
  fat: string;
  name: string;
}

export const emptyDraft: QuickDraft = { kcal: "", protein: "", carbs: "", fat: "", name: "" };

export function draftFrom(entry: LogEntryDTO): QuickDraft {
  const p = entry.food.per100g;
  const n = (v: number | null) => (v === null ? "" : String(Math.round(v * 10) / 10));
  return {
    kcal: n(p.energy_kcal),
    protein: n(p.protein_g),
    carbs: n(p.carbs_g),
    fat: n(p.fat_g),
    name: entry.food.name === QUICK_NAME ? "" : entry.food.name,
  };
}

const num = (v: string) => (v.trim() === "" ? 0 : Number(v));

/** The draft as API values, or null if it can't be saved yet. */
export function draftValues(d: QuickDraft): QuickInput | null {
  const values = { kcal: num(d.kcal), protein_g: num(d.protein), carbs_g: num(d.carbs), fat_g: num(d.fat), name: d.name.trim() };
  const nums = [values.kcal, values.protein_g, values.carbs_g, values.fat_g];
  if (nums.some((v) => !Number.isFinite(v) || v < 0)) return null;
  if (d.kcal.trim() === "" || (values.kcal === 0 && values.protein_g + values.carbs_g + values.fat_g === 0)) return null;
  return values;
}

const field =
  "num h-12 w-full min-w-0 rounded-control bg-white/[0.06] px-3.5 text-[17px] text-white placeholder:text-white/30 [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none";

/** The editable numbers (shared by quick add and editing a quick add). */
export function QuickFields({
  draft,
  onChange,
  autoFocus,
  onSubmit,
}: {
  draft: QuickDraft;
  onChange: (d: QuickDraft) => void;
  autoFocus?: boolean;
  onSubmit?: () => void;
}) {
  const set = (k: keyof QuickDraft) => (e: React.ChangeEvent<HTMLInputElement>) =>
    onChange({ ...draft, [k]: e.target.value });
  const p = num(draft.protein), c = num(draft.carbs), f = num(draft.fat);
  const fromMacros = Number.isFinite(p + c + f) ? kcalFromMacros(p, c, f) : 0;
  const kcal = num(draft.kcal);
  const mismatch =
    draft.kcal.trim() !== "" && Number.isFinite(kcal)
      ? macroMismatch({ kcal, protein_g: p, carbs_g: c, fat_g: f })
      : null;
  const enter = (e: React.KeyboardEvent) => e.key === "Enter" && onSubmit?.();

  return (
    <div className="space-y-4">
      <label className="block">
        <span className="mb-1.5 block text-[13px] text-white/55">Calories</span>
        <span className="flex items-center gap-3">
          <input
            type="number"
            inputMode="numeric"
            min={0}
            value={draft.kcal}
            onChange={set("kcal")}
            onKeyDown={enter}
            placeholder="0"
            autoFocus={autoFocus}
            data-autofocus={autoFocus ? "" : undefined}
            aria-label="Calories"
            className={`${field} !h-14 !text-[26px] font-light`}
          />
          <span className="text-[15px] text-white/50">kcal</span>
        </span>
      </label>

      <div className="grid grid-cols-3 gap-2.5">
        {(
          [
            ["protein", "Protein"],
            ["carbs", "Carbs"],
            ["fat", "Fat"],
          ] as const
        ).map(([k, label]) => (
          <label key={k} className="block min-w-0">
            <span className="mb-1.5 block text-[13px] text-white/55">{label}</span>
            <span className="relative block">
              <input
                type="number"
                inputMode="decimal"
                min={0}
                value={draft[k]}
                onChange={set(k)}
                onKeyDown={enter}
                placeholder="0"
                aria-label={`${label} in grams`}
                className={`${field} pr-7`}
              />
              <span aria-hidden className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[13px] text-white/40">
                g
              </span>
            </span>
          </label>
        ))}
      </div>

      {fromMacros > 0 && fromMacros !== Math.round(kcal) && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          {mismatch !== null ? (
            <p role="status" className="min-w-0 flex-1 text-[13px] leading-snug text-white/60">
              These macros add up to about <span className="num text-white">{fmt(mismatch)} kcal</span>.
              Labels can differ a little (fibre, alcohol, rounding).
            </p>
          ) : (
            <span className="flex-1" />
          )}
          <button
            type="button"
            onClick={() => onChange({ ...draft, kcal: String(fromMacros) })}
            className={`${s.textAction} num`}
          >
            {mismatch !== null ? `Use ${fmt(fromMacros)}` : `Calculate from macros: ${fmt(fromMacros)} kcal`}
          </button>
        </div>
      )}

      <label className="block">
        <span className="mb-1.5 block text-[13px] text-white/55">Name (optional)</span>
        <input
          type="text"
          value={draft.name}
          onChange={set("name")}
          onKeyDown={enter}
          placeholder={QUICK_NAME}
          maxLength={80}
          enterKeyHint="done"
          className={`${field} !text-[16px]`}
        />
      </label>
    </div>
  );
}

export function QuickAddStep({
  loggedAt,
  onAdded,
}: {
  loggedAt: string;
  onAdded: (entry: LogEntryDTO) => void;
}) {
  const [draft, setDraft] = useState<QuickDraft>(emptyDraft);
  const add = useQuickAdd();
  const values = draftValues(draft);

  function submit() {
    if (!values || add.isPending) return;
    add.mutate({ ...values, loggedAt }, { onSuccess: onAdded });
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-4 pt-1">
        <QuickFields draft={draft} onChange={setDraft} autoFocus onSubmit={submit} />
        <p className="mt-4 text-[13px] leading-snug text-white/45">
          Saved as a quick add: vitamins and minerals count as unknown, not zero.
        </p>
      </div>
      <div className={`border-t border-white/[0.08] px-5 pt-3 ${s.safeBottom}`}>
        {add.isError && <ErrorNote className="mb-2 justify-center">Couldn&apos;t add that. Try again.</ErrorNote>}
        <button type="button" onClick={submit} disabled={!values || add.isPending} className={`${tonalClass} min-h-12 w-full`}>
          {add.isPending
            ? "Adding…"
            : values
              ? `Add ${fmt(Math.round(values.kcal))} kcal at ${formatClock(loggedAt)}`
              : "Add"}
        </button>
      </div>
    </div>
  );
}
