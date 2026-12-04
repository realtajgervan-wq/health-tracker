"use client";

// Adaptive coaching v2 (SPEC §13 Part B), the Weekly Wrapped's coach slide.
// It shows the why first: what you ate against what your body used, as two
// bars that grow, then the gap in plain words. Then an honest confidence
// read, three choices (Gentle / Suggested / Keep current) with a live
// preview, and Apply. Nothing changes until Apply. Every option sits inside
// the coach's own caps and floors (lib/progress/coachOptions).
//
// Guardrails: a suggestion only, rate and floor warnings unchanged, the
// lean-bulk training note, "not medical advice". No praise for a deficit.

import type { CSSProperties } from "react";
import type { GoalDTO, MacroTargets } from "@/lib/goals/types";
import type { MacroSuggestion } from "@/lib/progress/coach";
import type { CoachConfidence, CoachOption, CoachOptionId } from "@/lib/progress/coachOptions";
import { fmt } from "@/components/log/format";
import { useCountUp } from "@/components/ui/useCountUp";
import { Rise, SlideHeading, signedText, Unit } from "../parts";
import ps from "../story.module.css";
import t from "./templates.module.css";

const MODE_LABEL: Record<string, string> = { cut: "cut", maintain: "maintenance", lean_bulk: "lean bulk" };
const KCAL_PER_LB = 3500;

export interface CoachState {
  choice: CoachOptionId;
  onChoose: (id: CoachOptionId) => void;
  applied: MacroTargets | null;
  kept: boolean;
  isPending: boolean;
  isError: boolean;
  onApply: (option: CoachOption) => void;
}

function Morph({ value }: { value: number }) {
  const v = useCountUp(value, 500);
  return <>{fmt(Math.abs(v - value) < 1e-6 ? value : v)}</>;
}

function Confidence({ c }: { c: CoachConfidence }) {
  return (
    <p className="flex items-center gap-2.5 text-[13px] text-white/60">
      <span aria-hidden className="flex items-end gap-[3px]">
        {[1, 2, 3].map((n) => (
          <span key={n} className={t.confBar} style={{ height: 4 + n * 4 }} data-on={n <= c.level} />
        ))}
      </span>
      <span>
        <span className="text-white/85">{c.label} confidence</span> · {c.basis}
      </span>
    </p>
  );
}

export function CoachSlide({
  goal,
  suggestion,
  intake,
  confidence,
  options,
  state,
  needs,
}: {
  goal: GoalDTO;
  suggestion: MacroSuggestion;
  /** Average daily intake over the coach's window. */
  intake: number | null;
  confidence: CoachConfidence;
  options: CoachOption[];
  state: CoachState;
  /** Progress toward enough data, for the "soon" state. */
  needs: { label: string; have: number; need: number }[];
}) {
  const kicker = `Adaptive coaching · ${MODE_LABEL[goal.mode] ?? goal.mode}`;

  if (state.applied) {
    const a = state.applied;
    return (
      <div className={ps.ink}>
        <SlideHeading kicker={kicker} title="Your new targets are set" />
        <Rise i={3} className="mt-10 flex items-center gap-5">
          <svg viewBox="0 0 56 56" className={`${t.checkRing} ${t.check} h-14 w-14 shrink-0`} aria-hidden>
            <circle cx="28" cy="28" r="27" fill="rgb(255 255 255 / 0.14)" />
            <path d="M17 29l7 7 15-16" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <div>
            <p className="num text-[3rem] font-extralight leading-none text-white">
              {fmt(a.kcal)}
              <Unit>kcal</Unit>
            </p>
            <p className="num mt-1 text-[14px] text-white/60">
              {a.protein_g}p · {a.carbs_g}c · {a.fat_g}f
            </p>
          </div>
        </Rise>
        <Rise i={5} className="mt-8">
          <p className="max-w-[32ch] text-[17px] leading-relaxed text-white/75">
            Next week&apos;s Wrapped will show how your trend responds.
          </p>
        </Rise>
      </div>
    );
  }

  if (suggestion.status === "insufficient_data") {
    return (
      <div className={ps.ink}>
        <SlideHeading kicker={kicker} title="Your coach is getting to know you" />
        <Rise i={3} className="mt-6">
          <p className="max-w-[32ch] text-[17px] leading-relaxed text-white/75">
            A little more data and you&apos;ll get a suggestion tuned to your own body.
          </p>
        </Rise>
        <div className="mt-10 space-y-6">
          {needs.map((n, i) => (
            <Rise key={n.label} i={5 + i}>
              <div className="flex items-baseline justify-between text-[15px]">
                <span className="text-white/85">{n.label}</span>
                <span className="num text-white/60">
                  {Math.min(n.have, n.need)} of {n.need}
                </span>
              </div>
              <div className={`${t.track} mt-2 !h-[6px]`}>
                <div
                  className={t.fill}
                  style={{ transform: `scaleX(${Math.min(n.have / n.need, 1)})`, "--i": i } as CSSProperties}
                />
              </div>
            </Rise>
          ))}
        </div>
      </div>
    );
  }

  const s = suggestion;
  const chosen = options.find((o) => o.id === state.choice) ?? options[0];
  const used = s.estimatedTdee;
  const ate = intake ?? s.currentKcal;
  const max = Math.max(used, ate) * 1.08;
  const gap = used - ate;
  const lbWeek = Math.abs(gap * 7) / KCAL_PER_LB;
  const noChange = s.deltaKcal === 0;

  return (
    <div className={ps.ink}>
      <SlideHeading kicker={kicker} title={noChange ? "Your targets fit your trend" : "What your body told us"} />

      <Rise i={3} className="mt-4 space-y-2">
        <div>
          <div className="flex items-baseline justify-between text-[14px]">
            <span className="text-white/70">You ate about</span>
            <span className="num text-white">{fmt(Math.round(ate / 10) * 10)} a day</span>
          </div>
          <div className={`${t.energyBar} mt-1.5 bg-white/45`} style={{ width: `${(ate / max) * 100}%`, "--i": 0 } as CSSProperties} />
        </div>
        <div>
          <div className="flex items-baseline justify-between text-[14px]">
            <span className="text-white/70">Your body used about</span>
            <span className="num text-white">{fmt(Math.round(used / 10) * 10)} a day</span>
          </div>
          <div className={`${t.energyBar} mt-1.5 bg-white`} style={{ width: `${(used / max) * 100}%`, "--i": 1 } as CSSProperties} />
        </div>
        {Math.abs(gap) >= 50 && (
          <p className="text-[14px] text-white/60">
            A gap of about {fmt(Math.round(Math.abs(gap) / 10) * 10)} a day, roughly {fmt(lbWeek, 1)} lb a week.
          </p>
        )}
      </Rise>

      <Rise i={5} className="mt-4">
        <Confidence c={confidence} />
      </Rise>

      {!noChange && (
        <Rise i={6} className="mt-5">
          <div role="radiogroup" aria-label="Choose your targets" className="grid grid-flow-col gap-1 rounded-full bg-white/[0.1] p-1 backdrop-blur-md">
            {options.map((o) => (
              <button
                key={o.id}
                type="button"
                role="radio"
                aria-checked={o.id === chosen.id}
                onClick={() => state.onChoose(o.id)}
                className={t.option}
              >
                {o.label}
              </button>
            ))}
          </div>
          <p className="num mt-4 flex items-baseline text-[2.5rem] font-extralight leading-none text-white">
            <Morph value={chosen.targets.kcal} />
            <Unit>kcal</Unit>
            {chosen.deltaKcal !== 0 && (
              <span className="ml-3 text-[15px] font-normal text-white/60">{signedText(chosen.deltaKcal)}</span>
            )}
          </p>
          <p className="num mt-2 text-[14px] text-white/60">
            <Morph value={chosen.targets.protein_g} />p · <Morph value={chosen.targets.carbs_g} />c ·{" "}
            <Morph value={chosen.targets.fat_g} />f
            <span className="text-white/40"> · {s.proteinFloored ? "protein raised" : "protein kept"}</span>
          </p>
        </Rise>
      )}

      {(s.proteinFloored || goal.mode === "lean_bulk" || s.rateWarning || s.flooredByBmr || s.flooredByHardFloor) && (
        <Rise i={7} className="mt-5 space-y-2 text-[13px] leading-relaxed text-white/60">
          {s.proteinFloored && (
            <p>Protein goes up to ~{s.suggested.protein_g}g, the muscle-building minimum (~1.6 g/kg) for your bodyweight.</p>
          )}
          {goal.mode === "lean_bulk" && (
            <p>A surplus builds muscle only alongside progressive resistance training.</p>
          )}
          {s.rateWarning && <p className="text-warn">{s.rateWarning}</p>}
          {(s.flooredByBmr || s.flooredByHardFloor) && (
            <p>Held at a safe floor of {fmt(s.floor)} kcal. We won&apos;t suggest going lower.</p>
          )}
        </Rise>
      )}

      <Rise i={8} className="mt-5">
        {!noChange &&
          (state.kept ? (
            <p className="text-[15px] text-white/70">Kept as they are. Your targets are unchanged.</p>
          ) : (
            <button
              type="button"
              onClick={() => state.onApply(chosen)}
              disabled={state.isPending}
              className="inline-flex min-h-12 w-full items-center justify-center rounded-full bg-white px-6 text-[16px] font-medium text-[#0b0f14] transition-transform duration-150 active:scale-[0.97] disabled:opacity-60"
            >
              {state.isPending ? "Applying…" : chosen.id === "keep" ? "Keep my targets" : `Apply ${fmt(chosen.targets.kcal)} kcal`}
            </button>
          ))}
        {state.isError && <p className="mt-2 text-center text-[13px] text-alert">Couldn&apos;t apply. Try again.</p>}
        <p className="mt-4 text-[12px] leading-relaxed text-white/45">
          General guidance to support your chosen goal, not medical advice.
        </p>
      </Rise>
    </div>
  );
}
