"use client";

// Onboarding: first run (/welcome) and "Update my goal" (/plan). One
// question per screen, tap-first, each answer reflected back in plain words,
// with the plan building live at the top. Ends on a short "your plan" reveal
// and a summary where any answer or macro can be changed before saving.
//
// All flow rules (branching, Back, edit-from-summary, resume) live in
// lib/goals/onboarding; all numbers in lib/goals/plan; all explainer copy in
// lib/goals/planCopy. This file renders them. Nothing is saved to the
// account until "Save my plan"; answers in progress are kept on the device
// so an interrupted onboarding picks up where it left off.

import { useEffect, useReducer, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/fetch-json";
import { todayLocal } from "@/lib/date";
import {
  editorBounds,
  GAIN_PACE,
  KG_PER_LB,
  LOSS_PACE,
  mainGoalForMode,
  MAINTENANCE_RANGE,
  planTargets,
  WEEKS_PER_MONTH,
  type Experience,
  type MainGoal,
  type Plan,
  type ProteinBase,
} from "@/lib/goals/plan";
import {
  capNote,
  ESTIMATE_NOTE,
  EXPERIENCE_LABEL,
  floorNote,
  guidanceNote,
  issueNote,
  leanShareWords,
  NOT_MEDICAL,
  paceCard,
  PROTEIN_BASE_LABEL,
  proteinCard,
  rangeWords,
  surplusWords,
  weightWords,
} from "@/lib/goals/planCopy";
import {
  canContinue,
  DRAFT_KEY,
  effectiveGoal,
  explainer,
  GOAL_LABEL,
  heightWords,
  initialState,
  isMinor,
  needsExperience,
  progress,
  reduce,
  reflect,
  restore,
  revealHeadline,
  revealSummary,
  serialize,
  stepperDefaults,
  stepsFor,
  toPlanInput,
  withDefaults,
  type Answers,
  type FlowState,
  type StepId,
  type Variant,
} from "@/lib/goals/onboarding";
import type { GoalDTO, MacroTargets, ProfileDTO } from "@/lib/goals/types";
import { fmt } from "@/components/log/format";
import { ACTIVITY_OPTIONS } from "@/components/goals/ProfileCard";
import { ICON_STROKE, Segmented } from "@/components/goals/form";
import a from "@/components/ui/flow.module.css";
import p from "./plan.module.css";
import o from "./onboarding.module.css";
import { ChoiceList, Chips, Stepper } from "./controls";
import { PlanPreview } from "./PlanPreview";
import { MacroLegend, PlanRing } from "./PlanRing";
import { ProjectionChart } from "./ProjectionChart";
import { ProteinPicker } from "./ProteinPicker";
import { TargetsEditor } from "./TargetsEditor";
import { WhySheet } from "./WhyNumbers";

export type PlannerVariant = Variant;

export interface PlannerInitial {
  profile: ProfileDTO | null;
  latestWeightKg: number | null;
  goal: GoalDTO | null;
}

/** Per-device answers the server doesn't store (cleared on sign out with every "ht:" key). */
const PREFILL_KEY = "ht:plan:inputs";
const NAME_KEY = "ht:profile:name";
interface Prefill {
  goal?: MainGoal;
  liftDays?: number;
  experience?: Experience;
  proteinBase?: ProteinBase | null;
  proteinGPerLb?: number | null;
  maintenanceKcal?: number | null;
}

function readJSON<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function write(key: string, value: string | null) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    // Storage blocked: resuming and prefill are niceties.
  }
}

function prefillAnswers(variant: Variant, initial: PlannerInitial): Partial<Answers> {
  const pre = readJSON<Prefill>(PREFILL_KEY, {});
  const prof = initial.profile;
  const g = initial.goal;
  let name = "";
  try {
    name = localStorage.getItem(NAME_KEY) ?? "";
  } catch {
    // ignore
  }
  const modeGoal = g && variant === "update" ? mainGoalForMode(g.mode) : null;
  return {
    name,
    goal: modeGoal === "track" && pre.goal === "recomp" ? "recomp" : modeGoal,
    age: prof?.age ?? null,
    sex: prof?.sex ?? null,
    units: prof?.units ?? "metric",
    heightCm: prof?.heightCm ?? null,
    weightKg: initial.latestWeightKg,
    activity: prof?.activityLevel ?? null,
    maintenanceKcal: pre.maintenanceKcal ?? null,
    liftDays: pre.liftDays ?? null,
    experience: pre.experience ?? null,
    goalWeightKg: g?.weightTargetKg ?? null,
    pace: {
      lose: g?.mode === "cut" && g.targetRate ? g.targetRate : null,
      build: g?.mode === "lean_bulk" && g.targetRate ? Math.round(g.targetRate * WEEKS_PER_MONTH * 20) / 20 : null,
    },
    proteinBase: pre.proteinBase ?? null,
    proteinGPerLb: pre.proteinGPerLb ?? null,
  };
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

const GOAL_OPTIONS: ReadonlyArray<{ id: MainGoal; title: string; detail: string }> = [
  { id: "build", title: "Build muscle", detail: "Gain steadily while you train" },
  { id: "lose", title: "Lose fat", detail: "Lower body fat, keep your muscle" },
  { id: "recomp", title: "Recomp", detail: "Hold your weight while training changes what it's made of" },
  { id: "track", title: "Just track", detail: "See what you eat, nothing to chase" },
];

const QUESTION: Record<StepId, (a: Answers) => { title: string; hint?: string }> = {
  goal: () => ({ title: "What's your main goal?", hint: "You can change it any time." }),
  name: (x) => ({
    title: "What should we call you?",
    hint: x.goal ? "A first name or nickname. It stays on this device." : undefined,
  }),
  age: (x) => ({ title: x.name.trim() ? `How old are you, ${x.name.trim()}?` : "How old are you?" }),
  sex: () => ({ title: "Which should we use for your energy estimate?", hint: "The equations differ by sex." }),
  body: () => ({ title: "Your height and weight", hint: "Used only to estimate your energy needs." }),
  activity: () => ({ title: "Outside of lifting, how active is a usual week?" }),
  training: (x) => ({
    title: "Do you lift weights?",
    hint:
      effectiveGoal(x) === "build" || effectiveGoal(x) === "recomp"
        ? "Days a week, and how long you've been training consistently."
        : "Any resistance training counts.",
  }),
  goalWeight: (x) => ({
    title: effectiveGoal(x) === "build" ? "Where would you like to get to?" : "What would you like to aim for?",
  }),
  pace: (x) => ({
    title: effectiveGoal(x) === "build" ? "How fast would you like to build?" : "Pick a pace",
  }),
  protein: () => ({ title: "Your protein", hint: "A range, not one magic number. Pick what suits you." }),
  reveal: (x) => ({ title: revealHeadline(x) }),
  summary: (x) => ({ title: x.name.trim() ? `Look good, ${x.name.trim()}?` : "Look good?", hint: "Tap anything to change it." }),
};

export function Onboarding({ variant, initial }: { variant: Variant; initial: PlannerInitial }) {
  const router = useRouter();
  const qc = useQueryClient();
  const [state, dispatch] = useReducer(reduce, undefined, (): FlowState => {
    let raw: string | null = null;
    try {
      raw = localStorage.getItem(DRAFT_KEY[variant]);
    } catch {
      // ignore
    }
    return restore(raw) ?? initialState(prefillAnswers(variant, initial));
  });
  const [whyOpen, setWhyOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const done = useRef(false);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const first = useRef(true);

  const { step, answers } = state;
  const units = answers.units;
  const input = toPlanInput(answers);
  const plan: Plan | null = input ? planTargets(input) : null;
  const recKey = plan ? JSON.stringify(plan.targets) : "";
  const yours: MacroTargets | null =
    answers.macros && answers.macros.from === recKey ? answers.macros.targets : plan?.targets ?? null;
  const goal = effectiveGoal(answers);
  const steps = stepsFor(answers);
  const set = (patch: Partial<Answers>) => dispatch({ type: "set", patch });
  const next = () => {
    setError(null);
    dispatch({ type: "next", plan });
  };

  // Keep the draft on the device as they go (dropped once saved).
  useEffect(() => {
    if (done.current) return;
    if (answers.goal == null && step === "goal") return;
    write(DRAFT_KEY[variant], serialize(state));
  }, [state, answers.goal, step, variant]);

  // Steppers that shape the plan commit their default on arrival, so the
  // preview and the reflection are live before anything is touched.
  useEffect(() => {
    if (step === "goalWeight" || step === "body") {
      const d = withDefaults(step, answers);
      if (Object.keys(d).length) dispatch({ type: "set", patch: d });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step]);

  // New screen: top of the page, and focus on the question for screen readers.
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    window.scrollTo({ top: 0 });
    headingRef.current?.focus({ preventScroll: true });
  }, [step]);

  const ready = canContinue(step, { ...answers, ...withDefaults(step, answers) }, plan);
  const showBack = step !== "goal" || state.returnTo !== null;
  const q = QUESTION[step](answers);
  const reflection = reflect(step, answers, plan);
  const explain = explainer(step, answers);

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
        heightCm: Math.round(input.heightCm * 10) / 10,
        activityLevel: input.activityLevel,
        units,
      };
      await api("/api/profile", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(profile),
      });
      const prev = initial.latestWeightKg;
      if (prev == null || Math.abs(prev - input.weightKg) > 0.05) {
        await api("/api/biometrics", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ date: todayLocal(), type: "weight", value: Math.round(input.weightKg * 100) / 100 }),
        });
      }
      await api("/api/goals", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          macroTargets: yours,
          mode: plan.mode,
          targetRate: plan.storedRate,
          weightTargetKg: plan.goalWeightKg == null ? null : Math.round(plan.goalWeightKg * 10) / 10,
        }),
      });
      done.current = true;
      write(DRAFT_KEY[variant], null);
      write(NAME_KEY, answers.name.trim() || null);
      write(
        PREFILL_KEY,
        JSON.stringify({
          goal: answers.goal ?? undefined,
          liftDays: input.liftDays,
          experience: input.experience,
          proteinBase: answers.proteinBase,
          proteinGPerLb: answers.proteinGPerLb,
          maintenanceKcal: answers.maintenanceKcal,
        } satisfies Prefill),
      );
      await qc.invalidateQueries();
      leave();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't save. Try again.");
      setSaving(false);
    }
  }

  function startOver() {
    write(DRAFT_KEY[variant], null);
    dispatch({ type: "restart", answers: prefillAnswers(variant, initial) });
  }

  const toUnit = (kg: number) => (units === "imperial" ? kg / KG_PER_LB : kg);
  const fromUnit = (v: number) => (units === "imperial" ? v * KG_PER_LB : v);
  const wUnit = units === "imperial" ? "lb" : "kg";
  const defaults = stepperDefaults(answers);

  const weightStepper = (kg: number, onKg: (kg: number) => void, label: string) =>
    units === "imperial" ? (
      <Stepper
        label={label}
        value={Math.round(toUnit(kg))}
        min={60}
        max={700}
        step={1}
        unit="lb"
        onChange={(v) => onKg(fromUnit(v))}
      />
    ) : (
      <Stepper label={label} value={Math.round(kg * 2) / 2} min={27} max={320} step={0.5} decimals={1} unit="kg" onChange={onKg} />
    );

  // ------------------------------------------------------------ screens

  function controls(): ReactNode {
    switch (step) {
      case "goal":
        return <ChoiceList label="Main goal" value={answers.goal} options={GOAL_OPTIONS} onChange={(goal) => set({ goal })} />;

      case "name":
        return (
          <input
            type="text"
            autoComplete="given-name"
            enterKeyHint="next"
            maxLength={40}
            value={answers.name}
            placeholder="Your name"
            aria-label="First name or nickname"
            onChange={(e) => set({ name: e.target.value })}
            onKeyDown={(e) => {
              if (e.key === "Enter") next();
            }}
            className={o.nameInput}
          />
        );

      case "age":
        return (
          <Stepper label="Age" value={answers.age ?? defaults.age} min={13} max={100} step={1} unit="years" onChange={(age) => set({ age })} />
        );

      case "sex":
        return (
          <ChoiceList
            label="Sex"
            value={answers.sex}
            options={[
              { id: "female", title: "Female" },
              { id: "male", title: "Male" },
            ]}
            onChange={(sex) => set({ sex })}
          />
        );

      case "body": {
        const cm = answers.heightCm ?? defaults.heightCm;
        const totalIn = Math.round(cm / 2.54);
        const ft = Math.floor(totalIn / 12);
        const inch = totalIn % 12;
        const setFtIn = (f: number, i: number) => set({ heightCm: Math.round((f * 12 + i) * 2.54 * 10) / 10 });
        return (
          <div className="flex flex-col gap-4">
            <Segmented
              label="Units"
              value={units}
              options={[
                ["imperial", "lb / ft"],
                ["metric", "kg / cm"],
              ]}
              onChange={(u) => set({ units: u })}
            />
            <div>
              <p className={a.label}>Height</p>
              {units === "metric" ? (
                <Stepper label="Height in centimeters" value={Math.round(cm)} min={120} max={230} step={1} unit="cm" size="md" onChange={(v) => set({ heightCm: v })} />
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  <Stepper label="Height feet" value={ft} min={4} max={7} step={1} unit="ft" size="sm" onChange={(f) => setFtIn(f, inch)} />
                  <Stepper label="Height inches" value={inch} min={0} max={11} step={1} unit="in" size="sm" onChange={(i) => setFtIn(ft, i)} />
                </div>
              )}
            </div>
            <div>
              <p className={a.label}>Weight</p>
              {weightStepper(answers.weightKg ?? defaults.weightKg, (weightKg) => set({ weightKg }), `Weight in ${units === "imperial" ? "pounds" : "kilograms"}`)}
            </div>
          </div>
        );
      }

      case "activity": {
        const own = answers.maintenanceKcal != null;
        return (
          <div className="flex flex-col gap-2">
            <ChoiceList
              label="Activity level"
              value={answers.activity}
              options={ACTIVITY_OPTIONS.map(([id, text]) => {
                const [title, detail] = text.split(": ");
                return { id, title, detail };
              })}
              onChange={(activity) => set({ activity })}
            />
            <button
              type="button"
              aria-pressed={own}
              onClick={() =>
                set({
                  maintenanceKcal: own ? null : plan ? Math.round(plan.maintenance / 50) * 50 : defaults.maintenanceKcal,
                })
              }
              className="mt-1 inline-flex min-h-11 items-center self-start text-[15px] font-medium text-white/80 hover:text-white"
            >
              {own ? "Use the estimate instead" : "I know my maintenance calories"}
            </button>
            {own && (
              <Stepper
                label="Your maintenance calories"
                value={answers.maintenanceKcal!}
                min={MAINTENANCE_RANGE.min}
                max={MAINTENANCE_RANGE.max}
                step={50}
                unit="kcal"
                size="md"
                onChange={(maintenanceKcal) => set({ maintenanceKcal })}
              />
            )}
          </div>
        );
      }

      case "training":
        return (
          <div className="flex flex-col gap-5">
            <div>
              <p className={a.label}>Lifting days a week</p>
              <Chips
                label="Lifting days a week"
                big
                value={answers.liftDays}
                options={[0, 1, 2, 3, 4, 5, 6].map((d) => [d, d === 6 ? "6+" : String(d)] as const)}
                onChange={(liftDays) => set({ liftDays })}
              />
            </div>
            {needsExperience(answers) && (
              <div className={o.inFwd}>
                <p className={a.label}>How long have you been lifting consistently?</p>
                <ChoiceList
                  label="Training experience"
                  value={answers.experience}
                  options={(Object.keys(EXPERIENCE_LABEL) as Experience[]).map((id) => ({
                    id,
                    title: EXPERIENCE_LABEL[id],
                    detail: { new: "Muscle comes fastest now", some: "Steady progress", seasoned: "Slower, patient gains" }[id],
                  }))}
                  onChange={(experience) => set({ experience })}
                />
              </div>
            )}
          </div>
        );

      case "goalWeight": {
        const kg = answers.goalWeightKg ?? defaults.goalWeightKg;
        const issue = plan && (plan.issue === "goal_below_healthy" || plan.issue === "goal_wrong_side") ? issueNote(plan, units) : null;
        return (
          <div className="flex flex-col gap-3">
            {!answers.noGoalWeight && weightStepper(kg, (goalWeightKg) => set({ goalWeightKg }), `Goal weight in ${units === "imperial" ? "pounds" : "kilograms"}`)}
            <div className={p.chips}>
              <button
                type="button"
                aria-pressed={answers.noGoalWeight}
                onClick={() => set({ noGoalWeight: !answers.noGoalWeight })}
                className={p.chip}
              >
                No target weight, just a direction
              </button>
            </div>
            {issue && plan && (
              <div>
                <Card body={issue} />
                {plan.issue === "goal_below_healthy" && (
                  <button
                    type="button"
                    onClick={() => set({ goalWeightKg: Math.ceil(toUnit(plan.minHealthyKg)) * (units === "imperial" ? KG_PER_LB : 1) })}
                    className="mt-2 inline-flex min-h-11 items-center rounded-full bg-white/[0.14] px-5 text-[14px] font-medium text-white"
                  >
                    Use {weightWords(Math.ceil(toUnit(plan.minHealthyKg)) * (units === "imperial" ? KG_PER_LB : 1), units)}
                  </button>
                )}
              </div>
            )}
            {plan && !issue && plan.projection.length > 1 && (
              <ProjectionChart
                points={plan.projection}
                goalKg={plan.goalWeightKg}
                weeksToGoal={plan.weeksToGoal}
                range={plan.weeksRange}
                toDisplay={toUnit}
                unit={wUnit}
                compact
              />
            )}
          </div>
        );
      }

      case "pace": {
        if (!plan || !plan.pace.unit) return null;
        const experience = answers.experience ?? "new";
        const presets: Array<[string, number]> =
          goal === "build"
            ? [
                ["Slower", GAIN_PACE[experience].min],
                ["Typical for you", GAIN_PACE[experience].default],
                ["Faster", GAIN_PACE[experience].max],
              ]
            : [
                ["Slow", LOSS_PACE.presets.slow],
                ["Moderate", LOSS_PACE.presets.moderate],
                ["Faster", LOSS_PACE.presets.fast],
              ];
        const setPace = (v: number) => set({ pace: goal === "build" ? { ...answers.pace, build: v } : { ...answers.pace, lose: v } });
        const pc = paceCard(plan);
        const floor = floorNote(plan);
        return (
          <div className="flex flex-col gap-3">
            <div role="radiogroup" aria-label="Pace" className={p.chips}>
              {presets.map(([label, v]) => (
                <button
                  key={label}
                  type="button"
                  role="radio"
                  aria-checked={Math.abs(plan.pace.value - v) < 0.001}
                  onClick={() => setPace(v)}
                  className={p.chip}
                >
                  {label}
                </button>
              ))}
            </div>
            <div>
              <input
                type="range"
                min={plan.pace.min}
                max={plan.pace.max}
                step={0.05}
                value={plan.pace.value}
                onChange={(e) => setPace(Number(e.target.value))}
                aria-label={`Pace, percent of bodyweight per ${plan.pace.unit}`}
                aria-valuetext={`${fmt(plan.pace.value, 2)}% a ${plan.pace.unit}`}
                className={p.slider}
                style={{ "--fill": `${((plan.pace.value - plan.pace.min) / (plan.pace.max - plan.pace.min)) * 100}%` } as CSSProperties}
              />
              {surplusWords(plan) && <p className="text-[14px] text-white/85">{surplusWords(plan)}</p>}
              {guidanceNote(plan, experience) && (
                <p className="mt-1 text-[13px] leading-relaxed text-white/60">{guidanceNote(plan, experience)}</p>
              )}
              <p className="mt-1 text-[12px] leading-relaxed text-white/50">{capNote(plan.goal)}</p>
            </div>
            {pc && <Card title={pc.title} body={pc.body} swapKey={pc.title} />}
            {floor && <Card body={floor} />}
            {plan.projection.length > 1 && (
              <div className="mt-1">
                {plan.weeksRange && <p className="text-[22px] font-light text-white">{rangeWords(plan.weeksRange)}</p>}
                {leanShareWords(plan) && <p className="mt-1 text-[13px] leading-relaxed text-white/60">{leanShareWords(plan)}</p>}
                <div className="mt-3">
                  <ProjectionChart
                    points={plan.projection}
                    goalKg={plan.goalWeightKg}
                    weeksToGoal={plan.weeksToGoal}
                    range={plan.weeksRange}
                    toDisplay={toUnit}
                    unit={wUnit}
                  />
                </div>
                <p className="mt-3 text-[12px] leading-relaxed text-white/50">{ESTIMATE_NOTE}</p>
              </div>
            )}
          </div>
        );
      }

      case "protein":
        if (!plan) return null;
        return (
          <div className="flex flex-col gap-4">
            <ProteinPicker
              plan={plan}
              units={units}
              hasGoalWeight={plan.goalWeightKg != null}
              onRate={(proteinGPerLb) => set({ proteinGPerLb })}
              onBase={(proteinBase) => set({ proteinBase })}
            />
            <Card {...proteinCard(plan, units, answers.liftDays ?? 0)} />
          </div>
        );

      default:
        return null;
    }
  }

  function reveal(): ReactNode {
    if (!plan || !yours) return null;
    const floor = floorNote(plan);
    const minorNote = plan.issue === "minor" ? issueNote(plan, units) : null;
    const delay = (i: number) => ({ "--i": i }) as CSSProperties;
    return (
      <div className={o.reveal}>
        <div className={o.ringStage} style={delay(1)}>
          <PlanRing targets={yours} size={232} />
        </div>
        <MacroLegend targets={yours} className="mt-2" />
        <p className="mt-5 text-[16px] leading-relaxed text-white/85" style={delay(3)}>
          {revealSummary(answers, plan)}
        </p>
        {minorNote && (
          <div className="mt-3" style={delay(4)}>
            <Card body={minorNote} />
          </div>
        )}
        {floor && (
          <div className="mt-3" style={delay(4)}>
            <Card body={floor} />
          </div>
        )}
        {plan.projection.length > 1 && (
          <div className="mt-5" style={delay(4)}>
            {plan.weeksRange && plan.goalWeightKg != null && (
              <p className="text-[20px] font-light text-white">
                {rangeWords(plan.weeksRange)} to {weightWords(plan.goalWeightKg, units)}
              </p>
            )}
            <div className="mt-2">
              <ProjectionChart
                points={plan.projection}
                goalKg={plan.goalWeightKg}
                weeksToGoal={plan.weeksToGoal}
                range={plan.weeksRange}
                toDisplay={toUnit}
                unit={wUnit}
              />
            </div>
            <p className="mt-2 text-[12px] leading-relaxed text-white/50">{ESTIMATE_NOTE}</p>
          </div>
        )}
        <div style={delay(5)}>
          <WhyButton onClick={() => setWhyOpen(true)} />
        </div>
      </div>
    );
  }

  function summary(): ReactNode {
    if (!plan || !yours || !input) return null;
    const minor = isMinor(answers);
    const rows: Array<[StepId, string, string]> = [
      ["goal", "Goal", minor ? "Maintenance (under 18)" : GOAL_LABEL[goal ?? "track"]],
      ["name", "Name", answers.name.trim() || "Not set"],
      ["age", "Age", `${input.age}`],
      ["sex", "Sex", input.sex === "male" ? "Male" : "Female"],
      ["body", "Height and weight", `${heightWords(input.heightCm, units)} · ${weightWords(input.weightKg, units)}`],
      [
        "activity",
        "Activity",
        answers.maintenanceKcal != null
          ? `Your maintenance, ${fmt(answers.maintenanceKcal)} kcal`
          : (ACTIVITY_OPTIONS.find(([id]) => id === input.activityLevel)?.[1].split(": ")[0] ?? ""),
      ],
      [
        "training",
        "Training",
        input.liftDays === 0
          ? "Not lifting right now"
          : `${input.liftDays === 6 ? "6+" : input.liftDays} days a week${needsExperience(answers) ? ` · ${EXPERIENCE_LABEL[input.experience]}` : ""}`,
      ],
    ];
    if (steps.includes("goalWeight")) rows.push(["goalWeight", "Goal weight", plan.goalWeightKg != null ? weightWords(plan.goalWeightKg, units) : "No target"]);
    if (steps.includes("pace") && plan.pace.unit) rows.push(["pace", "Pace", `${fmt(plan.pace.value, 2)}% a ${plan.pace.unit}`]);
    if (steps.includes("protein"))
      rows.push(["protein", "Protein", `${fmt(plan.protein.grams)} g · ${PROTEIN_BASE_LABEL[plan.protein.base].toLowerCase()}`]);

    return (
      <div className="flex flex-col gap-6">
        <div className={o.rows}>
          {rows.map(([id, label, value]) => (
            <button key={id} type="button" onClick={() => dispatch({ type: "edit", step: id })} aria-label={`Change ${label.toLowerCase()}: ${value}`} className={o.row}>
              <span className="min-w-0">
                <span className="block text-[12px] text-white/50">{label}</span>
                <span className="block truncate text-[15px] text-white">{value}</span>
              </span>
              <ChevronRight aria-hidden size={18} strokeWidth={ICON_STROKE} className="shrink-0 text-white/45" />
            </button>
          ))}
        </div>
        <div>
          <p className="mb-3 text-[17px] font-medium text-white">Your daily targets</p>
          <TargetsEditor
            yours={yours}
            recommended={plan.targets}
            bounds={editorBounds(plan)}
            floor={plan.energy.floor}
            onChange={(t) => set({ macros: { from: recKey, targets: t } })}
          />
        </div>
        <div>
          <WhyButton onClick={() => setWhyOpen(true)} />
          <p className="mt-3 text-[12px] leading-relaxed text-white/45">{NOT_MEDICAL}</p>
        </div>
      </div>
    );
  }

  // ------------------------------------------------------------ layout

  const primaryLabel =
    step === "summary" ? (saving ? "Saving…" : "Save my plan") : step === "reveal" ? "Review and save" : step === "name" && !answers.name.trim() ? "Skip" : state.returnTo ? "Done" : "Continue";

  return (
    <main className={o.screen}>
      <div className={o.header}>
        {showBack ? (
          <button
            type="button"
            onClick={() => dispatch({ type: "back" })}
            aria-label={state.returnTo ? "Back to summary" : "Back"}
            className="-ml-2.5 grid h-11 w-11 shrink-0 place-items-center rounded-full text-white/75 hover:text-white active:bg-white/[0.06]"
          >
            <ChevronLeft aria-hidden size={22} strokeWidth={ICON_STROKE} />
          </button>
        ) : (
          <span className={`${a.brand} shrink-0 pr-2`}>{variant === "update" ? "Update my goal" : "Welcome"}</span>
        )}
        <div
          className={o.progress}
          role="progressbar"
          aria-label="Setup progress"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(progress(state) * 100)}
        >
          <span style={{ transform: `scaleX(${Math.max(0.03, progress(state))})` }} />
        </div>
      </div>

      {state.resumed && (
        <div className={o.resume}>
          <span>Welcome back{answers.name.trim() ? `, ${answers.name.trim()}` : ""}. Picked up where you left off.</span>
          <button type="button" onClick={startOver} className="inline-flex min-h-11 shrink-0 items-center px-1 font-medium text-white">
            Start over
          </button>
        </div>
      )}

      {step !== "reveal" && step !== "summary" && <PlanPreview plan={plan} />}

      <div key={step} className={`${o.body} ${state.direction > 0 ? o.inFwd : o.inBack}`}>
        <h1 ref={headingRef} tabIndex={-1} className={o.question}>
          {q.title}
        </h1>
        {q.hint && <p className={o.hint}>{q.hint}</p>}
        {reflection && (
          <p key={reflection} className={o.reflect} aria-live="polite">
            {reflection}
          </p>
        )}

        <div className={o.controls}>{step === "reveal" ? reveal() : step === "summary" ? summary() : controls()}</div>

        {explain && (
          <div className="mt-4">
            <Card body={explain} />
          </div>
        )}

        <div aria-live="polite" className="mt-3 min-h-5">
          {error && <p className={a.error}>{error}</p>}
        </div>

        <div className={o.footer}>
          <button
            type="button"
            disabled={step === "summary" ? saving || !plan : !ready}
            onClick={step === "summary" ? save : next}
            className={a.primary}
          >
            {primaryLabel}
          </button>
          {!state.returnTo && (
            <p className={o.secondary}>
              <button type="button" onClick={leave} className="inline-flex min-h-11 items-center px-2 text-[15px] text-white/65 hover:text-white">
                {variant === "update" ? "Cancel" : "Skip setup for now"}
              </button>
            </p>
          )}
        </div>
      </div>

      {plan && <WhySheet open={whyOpen} onClose={() => setWhyOpen(false)} plan={plan} experience={answers.experience ?? "new"} />}
    </main>
  );
}

function WhyButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="mt-4 inline-flex min-h-11 items-center gap-1 text-[15px] font-medium text-white/85 underline decoration-white/30 underline-offset-4 hover:text-white"
    >
      Why these numbers
    </button>
  );
}
