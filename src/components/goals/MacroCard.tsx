"use client";

import { useState } from "react";
import { todayLocal } from "@/lib/date";
import { fmt } from "@/components/log/format";
import { suggestMacros, type MacroSuggestion } from "@/lib/goals/suggest";
import type { MacroTargets, ProfileDTO } from "@/lib/goals/types";
import { Button } from "@/components/ui/Button";
import { GlassCard } from "@/components/ui/Glass";
import { useLogWeight, useUpdateGoal } from "./hooks";
import {
  CardHeader,
  CardNote,
  ErrorNote,
  MonoLabel,
  fieldClass,
  quietClass,
  tonalClass,
} from "./form";

// Macro target editor (Phase 4): manual fields plus the optional
// "suggest from profile" helper — the suggestion only fills the inputs;
// nothing changes until Save. Accepting a suggestion also records the entered
// weight as today's biometric (weight lives there, not in the profile).

const KG_PER_LB = 0.45359237;

// [key, label, unit, metric hue]: the hue dot ties each row to its ring/pill on Today.
const FIELDS: Array<[keyof MacroTargets, string, string, string]> = [
  ["kcal", "Calories", "kcal", "var(--color-accent)"],
  ["protein_g", "Protein", "g", "var(--color-protein)"],
  ["carbs_g", "Carbs", "g", "var(--color-carbs)"],
  ["fat_g", "Fat", "g", "var(--color-fat)"],
];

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
    <GlassCard as="section" aria-labelledby="macro-title">
      <CardHeader id="macro-title" title="Macro targets" meta="Per day" />

      <div className="mt-4 divide-y divide-white/[0.06]">
        {FIELDS.map(([key, label, unit, hue]) => (
          <label key={key} className="flex items-center justify-between gap-3 py-2">
            <span className="flex items-center gap-2.5 text-body text-text">
              <span
                aria-hidden
                className="h-2 w-2 rounded-full"
                style={{ background: hue, boxShadow: `0 0 8px ${hue}` }}
              />
              {label}
            </span>
            <span className="flex items-center gap-2">
              <input
                type="number"
                inputMode="decimal"
                min={1}
                value={values[key]}
                onChange={(e) =>
                  setValues((v) => ({ ...v, [key]: e.target.value }))
                }
                className={`${fieldClass} w-28 text-right`}
                aria-label={`${label} target`}
              />
              <MonoLabel className="w-8">{unit}</MonoLabel>
            </span>
          </label>
        ))}
      </div>

      <div className="mt-5 rounded-control bg-white/[0.03] p-4 shadow-[inset_0_0_0_1px_rgb(255_255_255/0.06)]">
        <p className="text-sm font-medium text-text">Suggest from profile</p>
        {!profile ? (
          <CardNote className="mt-1.5">
            Save your profile above to get a maintenance-calorie suggestion.
          </CardNote>
        ) : (
          <>
            <CardNote className="mt-1">
              Fills the fields above. Nothing changes until you save.
            </CardNote>
            <div className="mt-3 flex items-center gap-2">
              <input
                type="number"
                inputMode="decimal"
                min={1}
                value={weight}
                onChange={(e) => setWeight(e.target.value)}
                placeholder="Weight"
                className={`${fieldClass} w-28`}
                aria-label={`Body weight in ${imperial ? "pounds" : "kilograms"}`}
              />
              <MonoLabel>{imperial ? "lb" : "kg"}</MonoLabel>
              <button
                type="button"
                onClick={runSuggest}
                disabled={!weightValid}
                className={`${quietClass} ml-auto`}
              >
                Suggest
              </button>
            </div>
            {suggestion && (
              <div className="mt-4 border-t border-white/[0.06] pt-4">
                <p className="num text-body text-text">
                  {fmt(suggestion.kcal)} kcal · {suggestion.protein_g} g protein ·{" "}
                  {suggestion.carbs_g} g carbs · {suggestion.fat_g} g fat
                </p>
                <p className="num mt-1 text-label text-text-muted">
                  Mifflin-St Jeor BMR {fmt(suggestion.bmr)} ×{" "}
                  {profile.activityLevel.replace("_", " ")} activity ≈ maintenance
                </p>
                <button
                  type="button"
                  onClick={acceptSuggestion}
                  className={`${tonalClass} mt-3 w-full`}
                >
                  Use these numbers
                </button>
              </div>
            )}
          </>
        )}
      </div>

      {updateGoal.isError && (
        <ErrorNote className="mt-4">{updateGoal.error.message}</ErrorNote>
      )}
      <Button
        onClick={submit}
        disabled={!valid || !dirty || updateGoal.isPending}
        variant={dirty ? "primary" : "secondary"}
        className="mt-5 w-full"
      >
        {updateGoal.isPending
          ? "Saving…"
          : dirty
            ? "Save macro targets"
            : "Macro targets saved"}
      </Button>
    </GlassCard>
  );
}
