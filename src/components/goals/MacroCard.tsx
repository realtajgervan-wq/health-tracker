"use client";

import { useState } from "react";
import Link from "next/link";
import type { MacroTargets } from "@/lib/goals/types";
import { Button } from "@/components/ui/Button";
import { GlassCard } from "@/components/ui/Glass";
import { useUpdateGoal } from "./hooks";
import {
  CardHeader,
  CardNote,
  ErrorNote,
  FieldLabel,
  fieldClass,
  quietClass,
} from "./form";

// Macro target editor: manual fields. Suggested targets come from the goal
// planner (/plan), which works them out from goal, pace and training.

// [key, label, unit]
const FIELDS: Array<[keyof MacroTargets, string, string]> = [
  ["kcal", "Calories", "kcal"],
  ["protein_g", "Protein", "g"],
  ["carbs_g", "Carbs", "g"],
  ["fat_g", "Fat", "g"],
];

export function MacroCard({ targets }: { targets: MacroTargets }) {
  const [values, setValues] = useState<Record<keyof MacroTargets, string>>({
    kcal: String(targets.kcal),
    protein_g: String(targets.protein_g),
    carbs_g: String(targets.carbs_g),
    fat_g: String(targets.fat_g),
  });
  const updateGoal = useUpdateGoal();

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

  function submit() {
    if (!valid || updateGoal.isPending) return;
    updateGoal.mutate({ macroTargets: parsed });
  }

  return (
    <GlassCard as="section" aria-labelledby="macro-title">
      <CardHeader id="macro-title" title="Daily targets" />

      <div className="mt-4 divide-y divide-white/[0.06]">
        {FIELDS.map(([key, label, unit]) => (
          <label key={key} className="flex items-center justify-between gap-3 py-2">
            <span className="text-[16px] text-white">{label}</span>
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
              <FieldLabel className="w-8">{unit}</FieldLabel>
            </span>
          </label>
        ))}
      </div>

      <Link
        href="/plan"
        className={`${quietClass} mt-5 w-full`}
      >
        Recalculate from my goal
      </Link>
      <CardNote className="mt-2 text-center">
        Works out targets from your goal, pace and training. You can still edit them.
      </CardNote>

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
