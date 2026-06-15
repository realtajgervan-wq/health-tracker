"use client";

import { useState } from "react";
import { todayLocal } from "@/lib/date";
import { fmt } from "@/components/log/format";
import { suggestMacros, type MacroSuggestion } from "@/lib/goals/suggest";
import type { MacroTargets, ProfileDTO } from "@/lib/goals/types";
import { useLogWeight, useUpdateGoal } from "./hooks";

// Macro target editor (Phase 4): manual fields plus the optional
// "suggest from profile" helper — the suggestion only fills the inputs;
// nothing changes until Save. Accepting a suggestion also records the entered
// weight as today's biometric (weight lives there, not in the profile).

const KG_PER_LB = 0.45359237;

const FIELDS: Array<[keyof MacroTargets, string, string]> = [
  ["kcal", "calories", "kcal"],
  ["protein_g", "protein", "g"],
  ["carbs_g", "carbs", "g"],
  ["fat_g", "fat", "g"],
];

const inputClass =
  "w-24 rounded-control border border-edge bg-surface px-2 py-1.5 text-right text-sm tabular-nums outline-none placeholder:text-text-faint focus:border-accent-dim";

export function MacroCard({
  targets,
  profile,
  latestWeightKg,
}: {
  targets: MacroTargets;
  profile: ProfileDTO | null;
  latestWeightKg: number | null;
}) {
  const [values, setValues] = useState<Record<keyof MacroTargets, string>>({
    kcal: String(targets.kcal),
    protein_g: String(targets.protein_g),
    carbs_g: String(targets.carbs_g),
    fat_g: String(targets.fat_g),
  });
  const imperial = profile?.units === "imperial";
  const [weight, setWeight] = useState(() => {
    if (latestWeightKg === null) return "";
    const display = imperial ? latestWeightKg / KG_PER_LB : latestWeightKg;
    return String(Math.round(display * 10) / 10);
  });
  const [suggestion, setSuggestion] = useState<MacroSuggestion | null>(null);
  const updateGoal = useUpdateGoal();
  const logWeight = useLogWeight();

  const parsed: MacroTargets = {
    kcal: Number(values.kcal),
    protein_g: Number(values.protein_g),
    carbs_g: Number(values.carbs_g),
    fat_g: Number(values.fat_g),
  };
  const valid = FIELDS.every(
    ([key]) =>
      values[key] !== "" && Number.isFinite(parsed[key]) && parsed[key] > 0,
  );
  const dirty = FIELDS.some(([key]) => parsed[key] !== targets[key]);

  const weightKg = imperial ? Number(weight) * KG_PER_LB : Number(weight);
  const weightValid =
    weight !== "" && Number.isFinite(weightKg) && weightKg > 20 && weightKg < 400;

  function runSuggest() {
    if (!profile || !weightValid) return;
    setSuggestion(suggestMacros(profile, weightKg));
  }

  function acceptSuggestion() {
    if (!suggestion) return;
    setValues({
      kcal: String(suggestion.kcal),
      protein_g: String(suggestion.protein_g),
      carbs_g: String(suggestion.carbs_g),
      fat_g: String(suggestion.fat_g),
    });
    logWeight.mutate({ date: todayLocal(), weightKg });
    setSuggestion(null);
  }

  function submit() {
    if (!valid || updateGoal.isPending) return;
    updateGoal.mutate({ macroTargets: parsed });
  }

  return (
    <section className="rounded-panel border border-edge bg-surface p-5">
      <h2 className="font-mono text-label uppercase tracking-[0.18em] text-text-faint">
        Macro targets
      </h2>

      <div className="mt-4 flex flex-col gap-2">
        {FIELDS.map(([key, label, unit]) => (
          <label key={key} className="flex items-center justify-between gap-3">
            <span className="text-xs text-text-muted">{label}</span>
            <span className="flex items-center gap-1.5">
              <input
                type="number"
                inputMode="decimal"
                min={1}
                value={values[key]}
                onChange={(e) =>
                  setValues((v) => ({ ...v, [key]: e.target.value }))
                }
                className={inputClass}
                aria-label={`${label} target`}
              />
              <span className="w-7 text-[11px] text-text-faint">{unit}</span>
            </span>
          </label>
        ))}
      </div>

      <div className="mt-4 rounded-control border border-edge bg-surface-raised/40 p-3">
        <p className="text-[11px] uppercase tracking-[0.15em] text-text-faint">
          Suggest from profile
        </p>
        {!profile ? (
          <p className="mt-2 text-xs text-text-faint">
            Save your profile above to get a maintenance-calorie suggestion.
          </p>
        ) : (
          <>
            <div className="mt-2 flex items-center gap-2">
              <input
                type="number"
                inputMode="decimal"
                min={1}
                value={weight}
                onChange={(e) => setWeight(e.target.value)}
                placeholder="weight"
                className={inputClass}
                aria-label={`Body weight in ${imperial ? "pounds" : "kilograms"}`}
              />
              <span className="text-xs text-text-faint">
                {imperial ? "lb" : "kg"}
              </span>
              <button
                onClick={runSuggest}
                disabled={!weightValid}
                className="ml-auto rounded-control border border-edge px-3 py-1.5 text-xs text-text-muted active:bg-surface disabled:opacity-50"
              >
                Suggest
              </button>
            </div>
            {suggestion && (
              <div className="mt-3 border-t border-edge pt-3">
                <p className="font-mono text-xs tabular-nums text-text">
                  {fmt(suggestion.kcal)} kcal · {suggestion.protein_g}p ·{" "}
                  {suggestion.carbs_g}c · {suggestion.fat_g}f
                </p>
                <p className="mt-1 font-mono text-[11px] tabular-nums text-text-faint">
                  Mifflin-St Jeor BMR {fmt(suggestion.bmr)} ×{" "}
                  {profile.activityLevel.replace("_", " ")} activity ≈ maintenance
                </p>
                <button
                  onClick={acceptSuggestion}
                  className="mt-2 w-full rounded-control border border-accent-dim py-2 text-xs text-accent active:bg-accent-faint/40"
                >
                  Use these (edit before saving if you like)
                </button>
              </div>
            )}
          </>
        )}
      </div>

      {updateGoal.isError && (
        <p className="mt-3 text-xs text-alert">{updateGoal.error.message}</p>
      )}
      <button
        onClick={submit}
        disabled={!valid || !dirty || updateGoal.isPending}
        className="mt-4 w-full rounded-control bg-accent-faint py-3 text-sm font-medium text-accent transition-transform active:scale-[0.98] disabled:opacity-50 disabled:active:scale-100"
      >
        {updateGoal.isPending
          ? "Saving…"
          : dirty
            ? "Save macro targets"
            : "Macro targets saved"}
      </button>
    </section>
  );
}
