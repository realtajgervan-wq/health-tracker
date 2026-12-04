"use client";

import { useState } from "react";
import type {
  ActivityLevel,
  ProfileDTO,
  Sex,
  UnitsPref,
} from "@/lib/goals/types";
import { ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { GlassCard } from "@/components/ui/Glass";
import { useSaveProfile } from "./hooks";
import {
  CardHeader,
  CardNote,
  ErrorNote,
  ICON_STROKE,
  FieldLabel,
  Segmented,
  fieldClass,
} from "./form";

// Profile editor (Phase 4): age, sex, height, activity, units. Height is
// stored in cm regardless of the display units; imperial users edit ft + in.

export const ACTIVITY_OPTIONS: Array<[ActivityLevel, string]> = [
  ["sedentary", "Sedentary: desk day, little exercise"],
  ["light", "Light: exercise 1-3 days/week"],
  ["moderate", "Moderate: exercise 3-5 days/week"],
  ["active", "Active: exercise 6-7 days/week"],
  ["very_active", "Very active: hard training or physical job"],
];

export const CM_PER_IN = 2.54;

function toFtIn(cm: number): { ft: string; inch: string } {
  const totalIn = cm / CM_PER_IN;
  let ft = Math.floor(totalIn / 12);
  let inch = Math.round(totalIn - ft * 12);
  if (inch === 12) {
    ft += 1;
    inch = 0;
  }
  return { ft: String(ft), inch: String(inch) };
}

export function ProfileCard({ initial }: { initial: ProfileDTO | null }) {
  const [age, setAge] = useState(initial ? String(initial.age) : "");
  const [sex, setSex] = useState<Sex | "">(initial?.sex ?? "");
  const [units, setUnits] = useState<UnitsPref>(initial?.units ?? "metric");
  const [cm, setCm] = useState(initial ? String(initial.heightCm) : "");
  const [ftIn, setFtIn] = useState(() =>
    initial ? toFtIn(initial.heightCm) : { ft: "", inch: "" },
  );
  const [activity, setActivity] = useState<ActivityLevel | "">(
    initial?.activityLevel ?? "",
  );
  const save = useSaveProfile();

  const heightCm =
    units === "metric"
      ? Number(cm)
      : Number(ftIn.ft) * 12 * CM_PER_IN + Number(ftIn.inch || 0) * CM_PER_IN;
  const parsedAge = Number(age);

  const heightFilled = units === "metric" ? cm !== "" : ftIn.ft !== "";
  const valid =
    Number.isInteger(parsedAge) &&
    parsedAge >= 13 &&
    parsedAge <= 120 &&
    sex !== "" &&
    activity !== "" &&
    heightFilled &&
    heightCm >= 100 &&
    heightCm <= 250;

  function switchUnits(next: UnitsPref) {
    if (next === units) return;
    // carry the entered height across the unit switch
    if (next === "imperial" && cm !== "") setFtIn(toFtIn(Number(cm)));
    if (next === "metric" && ftIn.ft !== "") setCm(String(Math.round(heightCm)));
    setUnits(next);
  }

  // Dirty = the form differs from what was last saved (or loaded), so the
  // button reads "Saved" only while that's still true.
  const payload = {
    age: parsedAge,
    sex: sex as Sex,
    heightCm: Math.round(heightCm * 10) / 10,
    activityLevel: activity as ActivityLevel,
    units,
  };
  // Derived the same way as the payload (imperial heights round-trip through
  // ft/in), so a freshly loaded profile is never "dirty".
  const [savedKey, setSavedKey] = useState(() => (initial ? JSON.stringify(payload) : null));
  const dirty = JSON.stringify(payload) !== savedKey;

  function submit() {
    if (!valid || save.isPending) return;
    const key = JSON.stringify(payload);
    save.mutate(payload, { onSuccess: () => setSavedKey(key) });
  }

  return (
    <GlassCard as="section" aria-labelledby="profile-title">
      <CardHeader id="profile-title" title="Profile" />
      <CardNote className="mt-1.5">
        Sets your nutrient reference targets (RDA/AI by age and sex) and feeds
        macro suggestions.
      </CardNote>

      <div className="mt-5 flex flex-col gap-4">
        <div className="flex gap-3">
          <label className="w-24 shrink-0">
            <FieldLabel className="mb-1.5 block">Age</FieldLabel>
            <input
              type="number"
              inputMode="numeric"
              min={13}
              max={120}
              value={age}
              onChange={(e) => setAge(e.target.value)}
              placeholder="30"
              className={`${fieldClass} w-full`}
            />
          </label>
          <div className="min-w-0 flex-1">
            <FieldLabel as="p" className="mb-1.5">
              Sex
            </FieldLabel>
            <Segmented
              label="Sex"
              value={sex}
              options={[
                ["male", "Male"],
                ["female", "Female"],
              ]}
              onChange={setSex}
            />
          </div>
        </div>

        <div>
          <FieldLabel as="p" className="mb-1.5">
            Units
          </FieldLabel>
          <Segmented
            label="Units"
            value={units}
            options={[
              ["metric", "kg / cm"],
              ["imperial", "lb / ft"],
            ]}
            onChange={switchUnits}
          />
        </div>

        <div>
          <FieldLabel as="p" className="mb-1.5">
            Height
          </FieldLabel>
          {units === "metric" ? (
            <label className="flex items-center gap-2.5">
              <input
                type="number"
                inputMode="decimal"
                min={100}
                max={250}
                value={cm}
                onChange={(e) => setCm(e.target.value)}
                placeholder="175"
                className={`${fieldClass} w-36`}
                aria-label="Height in centimeters"
              />
              <FieldLabel>cm</FieldLabel>
            </label>
          ) : (
            <div className="flex items-center gap-2.5">
              <input
                type="number"
                inputMode="numeric"
                min={3}
                max={8}
                value={ftIn.ft}
                onChange={(e) => setFtIn((v) => ({ ...v, ft: e.target.value }))}
                placeholder="5"
                className={`${fieldClass} w-20`}
                aria-label="Height feet"
              />
              <FieldLabel>ft</FieldLabel>
              <input
                type="number"
                inputMode="numeric"
                min={0}
                max={11}
                value={ftIn.inch}
                onChange={(e) =>
                  setFtIn((v) => ({ ...v, inch: e.target.value }))
                }
                placeholder="9"
                className={`${fieldClass} w-20`}
                aria-label="Height inches"
              />
              <FieldLabel>in</FieldLabel>
            </div>
          )}
        </div>

        <label>
          <FieldLabel className="mb-1.5 block">Activity level</FieldLabel>
          <span className="relative block">
            <select
              value={activity}
              onChange={(e) => setActivity(e.target.value as ActivityLevel)}
              className={`${fieldClass} w-full appearance-none truncate pr-10 font-sans text-[1rem]`}
            >
              <option value="" disabled>
                Choose…
              </option>
              {ACTIVITY_OPTIONS.map(([key, text]) => (
                <option key={key} value={key}>
                  {text}
                </option>
              ))}
            </select>
            <ChevronDown
              aria-hidden
              size={18}
              strokeWidth={ICON_STROKE}
              className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-text-muted"
            />
          </span>
        </label>
      </div>

      {save.isError && <ErrorNote className="mt-4">{save.error.message}</ErrorNote>}
      <Button
        onClick={submit}
        disabled={!valid || !dirty || save.isPending}
        variant={dirty ? "primary" : "secondary"}
        className="mt-5 w-full"
      >
        {save.isPending ? "Saving…" : dirty ? "Save profile" : "Profile saved"}
      </Button>
    </GlassCard>
  );
}
