"use client";

import { useState } from "react";
import type {
  ActivityLevel,
  ProfileDTO,
  Sex,
  UnitsPref,
} from "@/lib/goals/types";
import { useSaveProfile } from "./hooks";

// Profile editor (Phase 4): age, sex, height, activity, units. Height is
// stored in cm regardless of the display units; imperial users edit ft + in.

const ACTIVITY_OPTIONS: Array<[ActivityLevel, string]> = [
  ["sedentary", "Sedentary: desk day, little exercise"],
  ["light", "Light: exercise 1-3 days/week"],
  ["moderate", "Moderate: exercise 3-5 days/week"],
  ["active", "Active: exercise 6-7 days/week"],
  ["very_active", "Very active: hard training or physical job"],
];

const CM_PER_IN = 2.54;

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

const inputClass =
  "w-full rounded-control border border-edge bg-surface px-3 py-2.5 text-sm tabular-nums outline-none placeholder:text-text-faint focus:border-accent-dim";

function Segmented<T extends string>({
  value,
  options,
  onChange,
  label,
}: {
  value: T | "";
  options: Array<[T, string]>;
  onChange: (next: T) => void;
  label: string;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="flex gap-2">
      {options.map(([key, text]) => (
        <button
          key={key}
          role="radio"
          aria-checked={value === key}
          onClick={() => onChange(key)}
          className={`flex-1 rounded-control border py-2 text-xs ${
            value === key
              ? "border-accent-dim bg-accent-faint/40 text-accent"
              : "border-edge text-text-muted active:bg-surface"
          }`}
        >
          {text}
        </button>
      ))}
    </div>
  );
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

  function submit() {
    if (!valid || save.isPending) return;
    save.mutate({
      age: parsedAge,
      sex: sex as Sex,
      heightCm: Math.round(heightCm * 10) / 10,
      activityLevel: activity as ActivityLevel,
      units,
    });
  }

  return (
    <section className="rounded-panel border border-edge bg-surface p-5">
      <h2 className="font-mono text-label uppercase tracking-[0.18em] text-text-faint">
        Profile
      </h2>
      <p className="mt-1.5 text-xs text-text-faint">
        Sets your nutrient reference targets (RDA/AI by age and sex) and feeds
        macro suggestions.
      </p>

      <div className="mt-4 flex flex-col gap-3">
        <div className="flex gap-2">
          <label className="flex-1">
            <span className="mb-1 block text-xs text-text-muted">Age</span>
            <input
              type="number"
              inputMode="numeric"
              min={13}
              max={120}
              value={age}
              onChange={(e) => setAge(e.target.value)}
              placeholder="30"
              className={inputClass}
            />
          </label>
          <div className="flex-[2]">
            <span className="mb-1 block text-xs text-text-muted">Sex</span>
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

        <div className="flex gap-2">
          <div className="flex-[2]">
            <span className="mb-1 block text-xs text-text-muted">Height</span>
            {units === "metric" ? (
              <label className="flex items-center gap-2">
                <input
                  type="number"
                  inputMode="decimal"
                  min={100}
                  max={250}
                  value={cm}
                  onChange={(e) => setCm(e.target.value)}
                  placeholder="175"
                  className={inputClass}
                  aria-label="Height in centimeters"
                />
                <span className="text-xs text-text-faint">cm</span>
              </label>
            ) : (
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  inputMode="numeric"
                  min={3}
                  max={8}
                  value={ftIn.ft}
                  onChange={(e) => setFtIn((v) => ({ ...v, ft: e.target.value }))}
                  placeholder="5"
                  className={inputClass}
                  aria-label="Height feet"
                />
                <span className="text-xs text-text-faint">ft</span>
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
                  className={inputClass}
                  aria-label="Height inches"
                />
                <span className="text-xs text-text-faint">in</span>
              </div>
            )}
          </div>
          <div className="flex-1">
            <span className="mb-1 block text-xs text-text-muted">Units</span>
            <Segmented
              label="Units"
              value={units}
              options={[
                ["metric", "kg/cm"],
                ["imperial", "lb/ft"],
              ]}
              onChange={switchUnits}
            />
          </div>
        </div>

        <label>
          <span className="mb-1 block text-xs text-text-muted">Activity level</span>
          <select
            value={activity}
            onChange={(e) => setActivity(e.target.value as ActivityLevel)}
            className={`${inputClass} appearance-none`}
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
        </label>
      </div>

      {save.isError && (
        <p className="mt-3 text-xs text-alert">{save.error.message}</p>
      )}
      <button
        onClick={submit}
        disabled={!valid || save.isPending}
        className="mt-4 w-full rounded-control bg-accent-faint py-3 text-sm font-medium text-accent transition-transform active:scale-[0.98] disabled:opacity-50 disabled:active:scale-100"
      >
        {save.isPending
          ? "Saving…"
          : save.isSuccess
            ? "Saved ✓"
            : "Save profile"}
      </button>
    </section>
  );
}
