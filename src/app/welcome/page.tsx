"use client";

// First run, straight after sign-up: a few quick questions (age, sex, height
// and units, activity, an optional weight), then suggested daily targets from
// the same logic Settings uses (lib/goals/suggest: Mifflin-St Jeor ×
// activity, 1.6 g/kg protein). Suggestions are for MAINTENANCE: fuel for the
// body you have. No goal weight, no deficit, no pushing; changing goals is a
// choice made later in Settings. Every step is skippable back to Today, and
// nothing is saved until the end.

import { useState, type CSSProperties, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/fetch-json";
import { todayLocal } from "@/lib/date";
import { DEFAULT_MACRO_TARGETS } from "@/lib/goals/defaults";
import { suggestMacros } from "@/lib/goals/suggest";
import type { ActivityLevel, MacroTargets, ProfileDTO, Sex, UnitsPref } from "@/lib/goals/types";
import { KG_PER_LB } from "@/lib/weight";
import { fmt } from "@/components/log/format";
import { ACTIVITY_OPTIONS, CM_PER_IN } from "@/components/goals/ProfileCard";
import { ICON_STROKE, Segmented } from "@/components/goals/form";
import a from "../(auth)/auth.module.css";

type Step = "about" | "height" | "activity" | "weight" | "targets";
const STEPS: Step[] = ["about", "height", "activity", "weight", "targets"];

function Rise({ i, children, className = "" }: { i: number; children: ReactNode; className?: string }) {
  return (
    <div className={`${a.rise} ${className}`} style={{ "--i": i } as CSSProperties}>
      {children}
    </div>
  );
}

export default function WelcomePage() {
  const router = useRouter();
  const qc = useQueryClient();
  const [step, setStep] = useState<Step>("about");

  const [age, setAge] = useState("");
  const [sex, setSex] = useState<Sex | "">("");
  const [units, setUnits] = useState<UnitsPref>("metric");
  const [cm, setCm] = useState("");
  const [ft, setFt] = useState("");
  const [inch, setInch] = useState("");
  const [activity, setActivity] = useState<ActivityLevel | "">("");
  const [weight, setWeight] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const parsedAge = Number(age);
  const ageOk = age !== "" && Number.isInteger(parsedAge) && parsedAge >= 13 && parsedAge <= 120;
  const heightCm =
    units === "metric" ? Number(cm) : Number(ft) * 12 * CM_PER_IN + Number(inch || 0) * CM_PER_IN;
  const heightOk =
    (units === "metric" ? cm !== "" : ft !== "") &&
    Number.isFinite(heightCm) &&
    heightCm >= 100 &&
    heightCm <= 250;
  const weightKg = units === "imperial" ? Number(weight) * KG_PER_LB : Number(weight);
  const weightOk = weight !== "" && Number.isFinite(weightKg) && weightKg > 20 && weightKg < 400;

  const profile: ProfileDTO | null =
    ageOk && sex && heightOk && activity
      ? {
          age: parsedAge,
          sex,
          heightCm: Math.round(heightCm * 10) / 10,
          activityLevel: activity,
          units,
        }
      : null;

  const suggestion = profile && weightOk ? suggestMacros(profile, weightKg) : null;
  const targets: MacroTargets = suggestion
    ? { kcal: suggestion.kcal, protein_g: suggestion.protein_g, carbs_g: suggestion.carbs_g, fat_g: suggestion.fat_g }
    : DEFAULT_MACRO_TARGETS;

  const index = STEPS.indexOf(step);
  const canNext =
    step === "about" ? ageOk && sex !== "" : step === "height" ? heightOk : step === "activity" ? activity !== "" : step === "weight" ? weight === "" || weightOk : true;

  function go(delta: number) {
    const next = STEPS[Math.min(Math.max(index + delta, 0), STEPS.length - 1)];
    setStep(next);
    setError(null);
  }

  async function finish(useSuggested: boolean) {
    if (!profile || saving) return;
    setSaving(true);
    setError(null);
    try {
      await api("/api/profile", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(profile),
      });
      if (weightOk) {
        await api("/api/biometrics", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ date: todayLocal(), type: "weight", value: Math.round(weightKg * 100) / 100 }),
        });
      }
      if (useSuggested && suggestion) {
        await api("/api/goals", {
          method: "PUT",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ macroTargets: targets }),
        });
      }
      await qc.invalidateQueries();
      router.replace("/");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't save. Try again.");
      setSaving(false);
    }
  }

  function switchUnits(next: UnitsPref) {
    if (next === units) return;
    if (next === "imperial" && cm !== "") {
      const total = Number(cm) / CM_PER_IN;
      let f = Math.floor(total / 12);
      let i = Math.round(total - f * 12);
      if (i === 12) {
        f += 1;
        i = 0;
      }
      setFt(String(f));
      setInch(String(i));
    }
    if (next === "metric" && ft !== "") setCm(String(Math.round(heightCm)));
    if (weight !== "") {
      const w = Number(weight);
      setWeight(String(Math.round((next === "imperial" ? w / KG_PER_LB : w * KG_PER_LB) * 10) / 10));
    }
    setUnits(next);
  }

  return (
    <main className={a.screen}>
      <div className="flex items-center justify-between">
        {index > 0 ? (
          <button
            type="button"
            onClick={() => go(-1)}
            aria-label="Back"
            className="-ml-2.5 grid h-11 w-11 place-items-center rounded-full text-white/70 hover:text-white active:bg-white/[0.06]"
          >
            <ChevronLeft aria-hidden size={22} strokeWidth={ICON_STROKE} />
          </button>
        ) : (
          <span className={a.brand}>Health Tracker</span>
        )}
        <div aria-label={`Step ${index + 1} of ${STEPS.length}`} role="img" className="flex gap-1.5">
          {STEPS.map((s, i) => (
            <span
              key={s}
              className="h-1 w-6 rounded-full transition-colors duration-300"
              style={{ background: i <= index ? "#fff" : "rgb(255 255 255 / 0.22)" }}
            />
          ))}
        </div>
      </div>

      <div key={step} className="mt-auto">
        {step === "about" && (
          <>
            <Rise i={0}>
              <h1 className={a.title}>Let&apos;s get you set up</h1>
              <p className={a.lede}>A few quick questions so your targets fit you. About a minute.</p>
            </Rise>
            <div className={a.form}>
              <Rise i={2}>
                <label htmlFor="age" className={a.label}>
                  Age
                </label>
                <input
                  id="age"
                  type="number"
                  inputMode="numeric"
                  min={13}
                  max={120}
                  value={age}
                  onChange={(e) => setAge(e.target.value)}
                  placeholder="30"
                  className={`${a.input} num`}
                />
                {age !== "" && !ageOk && <p className={`${a.error} mt-2`}>Enter an age between 13 and 120.</p>}
              </Rise>
              <Rise i={3}>
                <p className={a.label}>Sex (for energy and nutrient reference values)</p>
                <Segmented
                  label="Sex"
                  value={sex}
                  options={[
                    ["female", "Female"],
                    ["male", "Male"],
                  ]}
                  onChange={setSex}
                />
              </Rise>
            </div>
          </>
        )}

        {step === "height" && (
          <>
            <Rise i={0}>
              <h1 className={a.title}>How tall are you?</h1>
            </Rise>
            <div className={a.form}>
              <Rise i={1}>
                <p className={a.label}>Units</p>
                <Segmented
                  label="Units"
                  value={units}
                  options={[
                    ["metric", "kg / cm"],
                    ["imperial", "lb / ft"],
                  ]}
                  onChange={switchUnits}
                />
              </Rise>
              <Rise i={2}>
                {units === "metric" ? (
                  <label className="flex items-center gap-3">
                    <input
                      type="number"
                      inputMode="decimal"
                      value={cm}
                      onChange={(e) => setCm(e.target.value)}
                      placeholder="175"
                      aria-label="Height in centimeters"
                      className={`${a.input} num`}
                    />
                    <span className={a.label}>cm</span>
                  </label>
                ) : (
                  <div className="flex items-center gap-3">
                    <input
                      type="number"
                      inputMode="numeric"
                      value={ft}
                      onChange={(e) => setFt(e.target.value)}
                      placeholder="5"
                      aria-label="Height feet"
                      className={`${a.input} num`}
                    />
                    <span className={a.label}>ft</span>
                    <input
                      type="number"
                      inputMode="numeric"
                      value={inch}
                      onChange={(e) => setInch(e.target.value)}
                      placeholder="9"
                      aria-label="Height inches"
                      className={`${a.input} num`}
                    />
                    <span className={a.label}>in</span>
                  </div>
                )}
              </Rise>
            </div>
          </>
        )}

        {step === "activity" && (
          <>
            <Rise i={0}>
              <h1 className={a.title}>How active is a usual week?</h1>
            </Rise>
            <div role="radiogroup" aria-label="Activity level" className={`${a.form} !gap-2`}>
              {ACTIVITY_OPTIONS.map(([key, text], i) => {
                const [name, detail] = text.split(": ");
                const on = activity === key;
                return (
                  <Rise key={key} i={1 + i}>
                    <button
                      type="button"
                      role="radio"
                      aria-checked={on}
                      onClick={() => setActivity(key)}
                      className={`${a.input} flex !min-h-14 flex-col items-start justify-center text-left`}
                      style={on ? { boxShadow: "inset 0 0 0 1.5px rgb(255 255 255 / 0.85)" } : undefined}
                    >
                      <span className="text-[16px] text-white">{name}</span>
                      {detail && <span className="text-[13px] text-white/55">{detail}</span>}
                    </button>
                  </Rise>
                );
              })}
            </div>
          </>
        )}

        {step === "weight" && (
          <>
            <Rise i={0}>
              <h1 className={a.title}>Your current weight</h1>
              <p className={a.lede}>
                Optional. It&apos;s only used to size your energy and protein. Skip it and you&apos;ll start with
                general targets.
              </p>
            </Rise>
            <div className={a.form}>
              <Rise i={2}>
                <label className="flex items-center gap-3">
                  <input
                    type="number"
                    inputMode="decimal"
                    value={weight}
                    onChange={(e) => setWeight(e.target.value)}
                    placeholder={units === "imperial" ? "165" : "75"}
                    aria-label={`Weight in ${units === "imperial" ? "pounds" : "kilograms"}`}
                    className={`${a.input} num`}
                  />
                  <span className={a.label}>{units === "imperial" ? "lb" : "kg"}</span>
                </label>
                {weight !== "" && !weightOk && <p className={`${a.error} mt-2`}>That doesn&apos;t look right. Check the number and units.</p>}
              </Rise>
            </div>
          </>
        )}

        {step === "targets" && (
          <>
            <Rise i={0}>
              <h1 className={a.title}>{suggestion ? "Your starting targets" : "A place to start"}</h1>
              <p className={a.lede}>
                {suggestion
                  ? "Enough to fuel the body you have today. Adjust any time in Settings."
                  : "General targets for now. Add a weigh-in on Body later and Settings can tailor them."}
              </p>
            </Rise>
            <Rise i={2} className="mt-8">
              <p className="num flex items-baseline text-[56px] font-extralight leading-none tracking-[-0.03em] text-white">
                {fmt(targets.kcal)}
                <span className="ml-2 text-[17px] font-normal tracking-normal text-white/60">kcal a day</span>
              </p>
            </Rise>
            <Rise i={3} className="mt-6 grid grid-cols-3 gap-3">
              {(
                [
                  ["Protein", targets.protein_g],
                  ["Carbs", targets.carbs_g],
                  ["Fat", targets.fat_g],
                ] as const
              ).map(([label, g]) => (
                <div key={label}>
                  <p className="num text-[24px] font-light text-white">
                    {fmt(g)}
                    <span className="ml-0.5 text-[14px] text-white/55">g</span>
                  </p>
                  <p className="text-[13px] text-white/60">{label}</p>
                </div>
              ))}
            </Rise>
            <Rise i={4}>
              <p className="mt-6 text-[12px] leading-relaxed text-white/45">
                General guidance, not medical advice. If you have a health condition, are pregnant, or have a history
                of disordered eating, check with a professional.
              </p>
            </Rise>
          </>
        )}

        <div aria-live="polite" className="mt-4 min-h-5">
          {error && <p className={a.error}>{error}</p>}
        </div>

        <Rise i={6}>
          {step !== "targets" ? (
            <button type="button" disabled={!canNext} onClick={() => go(1)} className={a.primary}>
              {step === "weight" && weight === "" ? "Skip" : "Continue"}
            </button>
          ) : (
            <button
              type="button"
              disabled={saving || !profile}
              onClick={() => finish(true)}
              className={a.primary}
            >
              {saving ? "Saving…" : suggestion ? "Use these targets" : "Start tracking"}
            </button>
          )}
        </Rise>
        <p className={a.switch}>
          <button
            type="button"
            onClick={() => router.replace("/")}
            className="inline-flex min-h-11 items-center px-1 text-white/70 hover:text-white"
          >
            Skip setup for now
          </button>
        </p>
      </div>
    </main>
  );
}
