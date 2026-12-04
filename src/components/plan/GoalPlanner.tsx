"use client";

// The goal planner: first run (/welcome) and "Update my goal" (/plan).
// Questions one at a time on the scenery: you (age, sex), body (units,
// height, weight), activity (or "I know my maintenance"), training, goal,
// goal weight and pace, then targets you can make your own. Every number
// comes from lib/goals/plan, which also holds the guardrails; the explainer
// copy comes from lib/goals/planCopy. Nothing is saved until the last step.

import { useState, type CSSProperties, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/fetch-json";
import { todayLocal } from "@/lib/date";
import {
  ADULT_AGE,
  editorBounds,
  goalModeFor,
  goalTypeFor,
  MAINTENANCE_RANGE,
  PACE,
  planTargets,
  presetFor,
  storedRate,
  type GoalType,
  type LiftFreq,
  type PaceId,
  type PlanInput,
} from "@/lib/goals/plan";
import {
  capNote,
  durationWords,
  ESTIMATE_NOTE,
  floorNote,
  fuelCard,
  issueNote,
  NOT_MEDICAL,
  paceCard,
  proteinCard,
} from "@/lib/goals/planCopy";
import type { ActivityLevel, GoalDTO, MacroTargets, ProfileDTO, Sex, UnitsPref } from "@/lib/goals/types";
import { KG_PER_LB } from "@/lib/weight";
import { fmt } from "@/components/log/format";
import { ACTIVITY_OPTIONS, CM_PER_IN } from "@/components/goals/ProfileCard";
import { ICON_STROKE, Segmented } from "@/components/goals/form";
import a from "@/components/ui/flow.module.css";
import p from "./plan.module.css";
import { ProjectionChart } from "./ProjectionChart";
import { TargetsEditor } from "./TargetsEditor";

export type PlannerVariant = "first-run" | "update";

type Step = "about" | "body" | "activity" | "training" | "goal" | "pace" | "targets";

/** Per-device prefill for answers the server doesn't store (cleared on sign out). */
const PREFILL_KEY = "ht:plan:inputs";
interface Prefill {
  lifts?: LiftFreq;
  maintenanceKcal?: number | null;
}
function readPrefill(): Prefill {
  try {
    return JSON.parse(localStorage.getItem(PREFILL_KEY) ?? "{}") as Prefill;
  } catch {
    return {};
  }
}

const LIFT_OPTIONS: Array<[LiftFreq, string, string]> = [
  ["none", "Not right now", "No regular resistance training"],
  ["1-2", "1-2 days a week", "Some lifting or resistance work"],
  ["3-4", "3-4 days a week", "A regular training routine"],
  ["5+", "5+ days a week", "Training most days"],
];

const GOAL_OPTIONS: Array<[GoalType, string, string]> = [
  ["lose", "Lose weight", "A gradual, sustainable change"],
  ["maintain", "Maintain", "Fuel the body you have"],
  ["gain", "Gain weight", "Build, ideally alongside training"],
];

const PACE_LABEL: Record<PaceId, string> = { slow: "Slow", moderate: "Moderate", fast: "Fast" };

function Rise({ i, children, className = "" }: { i: number; children: ReactNode; className?: string }) {
  return (
    <div className={`${a.rise} ${className}`} style={{ "--i": i } as CSSProperties}>
      {children}
    </div>
  );
}

function Card({ title, body, swapKey }: { title?: string; body: string; swapKey?: string }) {
  return (
    <div className={p.card}>
      <div key={swapKey} className={swapKey ? p.swap : undefined}>
        {title && <p className={p.cardTitle}>{title}</p>}
        <p className={title ? p.cardBody : `${p.cardBody} !mt-0`}>{body}</p>
      </div>
    </div>
  );
}

export interface PlannerInitial {
  profile: ProfileDTO | null;
  latestWeightKg: number | null;
  goal: GoalDTO | null;
}

const toFtIn = (cm: number) => {
  const total = cm / CM_PER_IN;
  let ft = Math.floor(total / 12);
  let inch = Math.round(total - ft * 12);
  if (inch === 12) {
    ft += 1;
    inch = 0;
  }
  return { ft: String(ft), inch: String(inch) };
};
const round1 = (n: number) => String(Math.round(n * 10) / 10);

export function GoalPlanner({ variant, initial }: { variant: PlannerVariant; initial: PlannerInitial }) {
  const router = useRouter();
  const qc = useQueryClient();
  const [prefill] = useState(readPrefill);
  const prof = initial.profile;
  const imperial0 = prof?.units === "imperial";

  const [step, setStep] = useState<Step>("about");
  const [age, setAge] = useState(prof ? String(prof.age) : "");
  const [sex, setSex] = useState<Sex | "">(prof?.sex ?? "");
  const [units, setUnits] = useState<UnitsPref>(prof?.units ?? "metric");
  const [cm, setCm] = useState(prof ? String(prof.heightCm) : "");
  const [ftIn, setFtIn] = useState(() => (prof ? toFtIn(prof.heightCm) : { ft: "", inch: "" }));
  const [weight, setWeight] = useState(() =>
    initial.latestWeightKg == null ? "" : round1(imperial0 ? initial.latestWeightKg / KG_PER_LB : initial.latestWeightKg),
  );
  const [activity, setActivity] = useState<ActivityLevel | "">(prof?.activityLevel ?? "");
  const [ownOn, setOwnOn] = useState(prefill.maintenanceKcal != null);
  const [own, setOwn] = useState(prefill.maintenanceKcal != null ? String(prefill.maintenanceKcal) : "");
  const [lifts, setLifts] = useState<LiftFreq | "">(prefill.lifts ?? "");
  const [goal, setGoal] = useState<GoalType>(initial.goal ? goalTypeFor(initial.goal.mode) : "maintain");
  const [goalWeight, setGoalWeight] = useState(() =>
    initial.goal?.weightTargetKg == null ? "" : round1(imperial0 ? initial.goal.weightTargetKg / KG_PER_LB : initial.goal.weightTargetKg),
  );
  const [pace, setPace] = useState<Record<"lose" | "gain", number>>(() => ({
    lose: initial.goal?.mode === "cut" && initial.goal.targetRate ? initial.goal.targetRate : PACE.lose.presets.moderate,
    gain: initial.goal?.mode === "lean_bulk" && initial.goal.targetRate ? initial.goal.targetRate : PACE.gain.presets.moderate,
  }));
  const [edited, setEdited] = useState<{ key: string; targets: MacroTargets } | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // ---- parse ----
  const toKg = (v: string) => (units === "imperial" ? Number(v) * KG_PER_LB : Number(v));
  const fromKg = (kg: number) => (units === "imperial" ? kg / KG_PER_LB : kg);
  const wUnit = units === "imperial" ? "lb" : "kg";
  const parsedAge = Number(age);
  const ageOk = age !== "" && Number.isInteger(parsedAge) && parsedAge >= 13 && parsedAge <= 120;
  const minor = ageOk && parsedAge < ADULT_AGE;
  const heightCm =
    units === "metric" ? Number(cm) : Number(ftIn.ft) * 12 * CM_PER_IN + Number(ftIn.inch || 0) * CM_PER_IN;
  const heightOk =
    (units === "metric" ? cm !== "" : ftIn.ft !== "") && Number.isFinite(heightCm) && heightCm >= 100 && heightCm <= 250;
  const weightKg = toKg(weight);
  const weightOk = weight !== "" && Number.isFinite(weightKg) && weightKg > 20 && weightKg < 400;
  const ownKcal = Number(own);
  const ownOk = !ownOn || (own !== "" && ownKcal >= MAINTENANCE_RANGE.min && ownKcal <= MAINTENANCE_RANGE.max);
  const goalWeightKg = goalWeight === "" ? null : toKg(goalWeight);
  const goalWeightOk = goalWeight === "" || (Number.isFinite(goalWeightKg) && (goalWeightKg as number) > 20 && (goalWeightKg as number) < 400);
  const chosenGoal: GoalType = minor ? "maintain" : goal;

  const input: PlanInput | null =
    ageOk && sex && heightOk && weightOk && activity
      ? {
          age: parsedAge,
          sex,
          heightCm,
          weightKg,
          activityLevel: activity,
          lifts: lifts || "none",
          goal: chosenGoal,
          goalWeightKg: chosenGoal === "maintain" || !goalWeightOk ? null : goalWeightKg,
          pacePct: chosenGoal === "maintain" ? null : pace[chosenGoal],
          maintenanceKcal: ownOn && ownOk ? ownKcal : null,
        }
      : null;
  const plan = input ? planTargets(input) : null;
  const recKey = plan ? JSON.stringify(plan.targets) : "";
  const yours = edited && edited.key === recKey ? edited.targets : plan?.targets ?? null;

  // ---- steps ----
  const needsPace = chosenGoal !== "maintain";
  const steps: Step[] = ["about", "body", "activity", "training", "goal", ...(needsPace ? (["pace"] as Step[]) : []), "targets"];
  const index = steps.indexOf(step);
  const blockingIssue =
    step === "goal"
      ? plan?.issue === "low_bmi_now" && goal === "lose"
      : step === "pace"
        ? plan?.issue === "goal_wrong_side" || plan?.issue === "goal_below_healthy" || !goalWeightOk
        : false;
  const canNext =
    step === "about"
      ? ageOk && sex !== ""
      : step === "body"
        ? heightOk && weightOk
        : step === "activity"
          ? activity !== "" && ownOk
          : step === "training"
            ? lifts !== ""
            : !blockingIssue;

  function go(delta: number) {
    const next = steps[Math.min(Math.max(index + delta, 0), steps.length - 1)];
    setStep(next);
    setError(null);
    window.scrollTo({ top: 0 });
  }

  function switchUnits(next: UnitsPref) {
    if (next === units) return;
    if (next === "imperial" && cm !== "") setFtIn(toFtIn(Number(cm)));
    if (next === "metric" && ftIn.ft !== "") setCm(String(Math.round(heightCm)));
    const conv = (v: string) =>
      v === "" ? v : round1(next === "imperial" ? Number(v) / KG_PER_LB : Number(v) * KG_PER_LB);
    setWeight(conv(weight));
    setGoalWeight(conv(goalWeight));
    setUnits(next);
  }

  function leave() {
    router.replace(variant === "update" ? "/goals" : "/");
  }

  async function save() {
    if (!input || !plan || !yours || saving) return;
    setSaving(true);
    setError(null);
    try {
      const profile: ProfileDTO = {
        age: input.age,
        sex: input.sex,
        heightCm: Math.round(heightCm * 10) / 10,
        activityLevel: input.activityLevel,
        units,
      };
      await api("/api/profile", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(profile),
      });
      const prev = initial.latestWeightKg;
      if (prev == null || Math.abs(prev - weightKg) > 0.05) {
        await api("/api/biometrics", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ date: todayLocal(), type: "weight", value: Math.round(weightKg * 100) / 100 }),
        });
      }
      await api("/api/goals", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          macroTargets: yours,
          mode: goalModeFor(plan.goal),
          targetRate: storedRate(plan),
          weightTargetKg: plan.goalWeightKg == null ? null : Math.round(plan.goalWeightKg * 10) / 10,
        }),
      });
      try {
        localStorage.setItem(
          PREFILL_KEY,
          JSON.stringify({ lifts: input.lifts, maintenanceKcal: input.maintenanceKcal } satisfies Prefill),
        );
      } catch {
        // storage blocked: prefill is a nicety
      }
      await qc.invalidateQueries();
      leave();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't save. Try again.");
      setSaving(false);
    }
  }

  const issue = plan ? issueNote(plan, units) : null;
  const paceNow = chosenGoal === "maintain" ? 0 : pace[chosenGoal];
  const pc = plan ? paceCard(plan.goal, paceNow) : null;
  const floor = plan ? floorNote(plan) : null;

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
          <span className={a.brand}>{variant === "update" ? "Update my goal" : "Health Tracker"}</span>
        )}
        <div aria-label={`Step ${index + 1} of ${steps.length}`} role="img" className="flex gap-1.5">
          {steps.map((s, i) => (
            <span
              key={s}
              className="h-1 w-5 rounded-full transition-colors duration-300"
              style={{ background: i <= index ? "#fff" : "rgb(255 255 255 / 0.22)" }}
            />
          ))}
        </div>
      </div>

      <div key={step} className="mt-auto pt-8">
        {step === "about" && (
          <>
            <Rise i={0}>
              <h1 className={a.title}>{variant === "update" ? "Let's update your plan" : "Let's get you set up"}</h1>
              <p className={a.lede}>A few questions so your targets fit your goal. About two minutes.</p>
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

        {step === "body" && (
          <>
            <Rise i={0}>
              <h1 className={a.title}>About your body</h1>
              <p className={a.lede}>Used only to estimate how much energy you use.</p>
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
                <p className={a.label}>Height</p>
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
                      value={ftIn.ft}
                      onChange={(e) => setFtIn((v) => ({ ...v, ft: e.target.value }))}
                      placeholder="5"
                      aria-label="Height feet"
                      className={`${a.input} num`}
                    />
                    <span className={a.label}>ft</span>
                    <input
                      type="number"
                      inputMode="numeric"
                      value={ftIn.inch}
                      onChange={(e) => setFtIn((v) => ({ ...v, inch: e.target.value }))}
                      placeholder="9"
                      aria-label="Height inches"
                      className={`${a.input} num`}
                    />
                    <span className={a.label}>in</span>
                  </div>
                )}
              </Rise>
              <Rise i={3}>
                <p className={a.label}>Current weight</p>
                <label className="flex items-center gap-3">
                  <input
                    type="number"
                    inputMode="decimal"
                    value={weight}
                    onChange={(e) => setWeight(e.target.value)}
                    placeholder={units === "imperial" ? "165" : "75"}
                    aria-label={`Current weight in ${units === "imperial" ? "pounds" : "kilograms"}`}
                    className={`${a.input} num`}
                  />
                  <span className={a.label}>{wUnit}</span>
                </label>
                {weight !== "" && !weightOk && (
                  <p className={`${a.error} mt-2`}>That doesn&apos;t look right. Check the number and units.</p>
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
                return (
                  <Rise key={key} i={1 + i}>
                    <button
                      type="button"
                      role="radio"
                      aria-checked={activity === key}
                      onClick={() => setActivity(key)}
                      className={p.choice}
                    >
                      <span className="text-[16px] text-white">{name}</span>
                      {detail && <span className="text-[13px] text-white/55">{detail}</span>}
                    </button>
                  </Rise>
                );
              })}
              <Rise i={7}>
                <button
                  type="button"
                  aria-expanded={ownOn}
                  onClick={() => setOwnOn((v) => !v)}
                  className="mt-1 inline-flex min-h-11 items-center text-[15px] font-medium text-white/80 hover:text-white"
                >
                  {ownOn ? "Use the estimate instead" : "I know my maintenance calories"}
                </button>
                {ownOn && (
                  <label className="mt-1 flex items-center gap-3">
                    <input
                      type="number"
                      inputMode="numeric"
                      value={own}
                      onChange={(e) => setOwn(e.target.value)}
                      placeholder="2400"
                      aria-label="Your maintenance calories"
                      className={`${a.input} num`}
                    />
                    <span className={a.label}>kcal</span>
                  </label>
                )}
                {ownOn && own !== "" && !ownOk && (
                  <p className={`${a.error} mt-2`}>
                    Enter a number between {fmt(MAINTENANCE_RANGE.min)} and {fmt(MAINTENANCE_RANGE.max)}.
                  </p>
                )}
              </Rise>
            </div>
          </>
        )}

        {step === "training" && (
          <>
            <Rise i={0}>
              <h1 className={a.title}>Do you lift weights?</h1>
              <p className={a.lede}>Resistance training changes how much protein helps.</p>
            </Rise>
            <div role="radiogroup" aria-label="Lifting" className={`${a.form} !gap-2`}>
              {LIFT_OPTIONS.map(([key, name, detail], i) => (
                <Rise key={key} i={1 + i}>
                  <button
                    type="button"
                    role="radio"
                    aria-checked={lifts === key}
                    onClick={() => setLifts(key)}
                    className={p.choice}
                  >
                    <span className="text-[16px] text-white">{name}</span>
                    <span className="text-[13px] text-white/55">{detail}</span>
                  </button>
                </Rise>
              ))}
            </div>
          </>
        )}

        {step === "goal" && (
          <>
            <Rise i={0}>
              <h1 className={a.title}>What&apos;s your goal?</h1>
            </Rise>
            <div role="radiogroup" aria-label="Goal" className={`${a.form} !gap-2`}>
              {GOAL_OPTIONS.map(([key, name, detail], i) => (
                <Rise key={key} i={1 + i}>
                  <button
                    type="button"
                    role="radio"
                    aria-checked={chosenGoal === key}
                    disabled={minor && key !== "maintain"}
                    onClick={() => setGoal(key)}
                    className={p.choice}
                  >
                    <span className="text-[16px] text-white">{name}</span>
                    <span className="text-[13px] text-white/55">{detail}</span>
                  </button>
                </Rise>
              ))}
              {plan && (plan.issue === "minor" || (plan.issue === "low_bmi_now" && goal === "lose")) && issue && (
                <Rise i={5}>
                  <Card body={issue} />
                </Rise>
              )}
            </div>
          </>
        )}

        {step === "pace" && plan && chosenGoal !== "maintain" && (
          <>
            <Rise i={0}>
              <h1 className={a.title}>Your goal and pace</h1>
            </Rise>
            <div className={a.form}>
              <Rise i={1}>
                <p className={a.label}>Goal weight (optional)</p>
                <label className="flex items-center gap-3">
                  <input
                    type="number"
                    inputMode="decimal"
                    value={goalWeight}
                    onChange={(e) => setGoalWeight(e.target.value)}
                    placeholder={round1(fromKg(weightKg * (chosenGoal === "lose" ? 0.92 : 1.05)))}
                    aria-label={`Goal weight in ${units === "imperial" ? "pounds" : "kilograms"}`}
                    className={`${a.input} num`}
                  />
                  <span className={a.label}>{wUnit}</span>
                </label>
                {issue && (plan.issue === "goal_below_healthy" || plan.issue === "goal_wrong_side") && (
                  <div className="mt-3">
                    <Card body={issue} />
                    {plan.issue === "goal_below_healthy" && (
                      <button
                        type="button"
                        onClick={() => setGoalWeight(round1(fromKg(plan.minHealthyKg)))}
                        className="mt-2 inline-flex min-h-11 items-center rounded-full bg-white/[0.14] px-5 text-[14px] font-medium text-white"
                      >
                        Use {fmt(Number(round1(fromKg(plan.minHealthyKg))), 1)} {wUnit}
                      </button>
                    )}
                  </div>
                )}
              </Rise>

              <Rise i={2}>
                <p className={a.label}>Pace</p>
                <Segmented
                  label="Pace"
                  value={presetFor(chosenGoal, paceNow) ?? ""}
                  options={(Object.keys(PACE_LABEL) as PaceId[]).map((id) => [id, PACE_LABEL[id]] as const)}
                  onChange={(id) => setPace((v) => ({ ...v, [chosenGoal]: PACE[chosenGoal].presets[id] }))}
                />
                <input
                  type="range"
                  min={PACE[chosenGoal].min}
                  max={PACE[chosenGoal].max}
                  step={PACE[chosenGoal].step}
                  value={paceNow}
                  onChange={(e) => setPace((v) => ({ ...v, [chosenGoal]: Number(e.target.value) }))}
                  aria-label="Pace, percent of bodyweight per week"
                  aria-valuetext={`${paceNow}% a week`}
                  className={`${p.slider} mt-2`}
                  style={
                    {
                      "--fill": `${((paceNow - PACE[chosenGoal].min) / (PACE[chosenGoal].max - PACE[chosenGoal].min)) * 100}%`,
                    } as CSSProperties
                  }
                />
                <p className="num flex justify-between text-[14px] text-white/80">
                  <span>
                    {fmt(paceNow, 2)}% a week
                  </span>
                  <span className="text-white/60">
                    about {fmt(fromKg(Math.abs(plan.kgPerWeek)), 2)} {wUnit} a week
                  </span>
                </p>
                <p className="mt-1 text-[12px] leading-relaxed text-white/50">{capNote(chosenGoal)}</p>
              </Rise>

              {pc && (
                <Rise i={3}>
                  <Card title={pc.title} body={pc.body} swapKey={pc.title} />
                </Rise>
              )}
              {floor && (
                <Rise i={4}>
                  <Card body={floor} />
                </Rise>
              )}

              {plan.weeksToGoal != null && plan.projection.length > 1 && (
                <Rise i={5}>
                  <div className="mt-2">
                    <p className="text-[22px] font-light text-white">{durationWords(plan.weeksToGoal)}</p>
                    <div className="mt-3">
                      <ProjectionChart
                        points={plan.projection}
                        weeksToGoal={plan.weeksToGoal}
                        toDisplay={fromKg}
                        unit={wUnit}
                      />
                    </div>
                    <p className="mt-3 text-[12px] leading-relaxed text-white/50">{ESTIMATE_NOTE}</p>
                  </div>
                </Rise>
              )}
            </div>
          </>
        )}

        {step === "targets" && plan && yours && input && (
          <>
            <Rise i={0}>
              <h1 className={a.title}>Your daily targets</h1>
              <p className={a.lede}>
                {plan.goal === "maintain"
                  ? "Enough to fuel the body you have. Make them yours if you like."
                  : plan.goal === "lose"
                    ? "Built around your pace, with plenty of protein. Make them yours if you like."
                    : "Built around your pace to support training. Make them yours if you like."}
              </p>
              <p className="mt-2 text-[13px] text-white/55">
                Maintenance about <span className="num text-white/80">{fmt(Math.round(plan.maintenance / 10) * 10)}</span> kcal
                {plan.maintenanceSource === "yours" ? " (your number)" : " (estimated)"}
              </p>
            </Rise>
            <Rise i={2} className="mt-6">
              <TargetsEditor
                yours={yours}
                recommended={plan.targets}
                bounds={editorBounds(plan, weightKg)}
                floor={plan.floor}
                onChange={(t) => setEdited({ key: recKey, targets: t })}
              />
            </Rise>
            <div className="mt-6 space-y-2">
              <Rise i={3}>
                <Card {...proteinCard(plan, input.lifts, units, weightKg)} />
              </Rise>
              <Rise i={4}>
                <Card {...fuelCard(plan)} />
              </Rise>
              {floor && (
                <Rise i={5}>
                  <Card body={floor} />
                </Rise>
              )}
            </div>
            <Rise i={6}>
              <p className="mt-5 text-[12px] leading-relaxed text-white/45">{NOT_MEDICAL}</p>
            </Rise>
          </>
        )}

        <div aria-live="polite" className="mt-4 min-h-5">
          {error && <p className={a.error}>{error}</p>}
        </div>

        <Rise i={8}>
          {step !== "targets" ? (
            <button type="button" disabled={!canNext} onClick={() => go(1)} className={a.primary}>
              Continue
            </button>
          ) : (
            <button type="button" disabled={saving || !plan} onClick={save} className={a.primary}>
              {saving ? "Saving…" : "Save my targets"}
            </button>
          )}
        </Rise>
        <p className={a.switch}>
          <button
            type="button"
            onClick={leave}
            className="inline-flex min-h-11 items-center px-1 text-white/70 hover:text-white"
          >
            {variant === "update" ? "Cancel" : "Skip setup for now"}
          </button>
        </p>
      </div>
    </main>
  );
}
