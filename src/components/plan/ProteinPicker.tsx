"use client";

// Protein as a range, never one hard number: three presets (evidence
// minimum, recommended, high at 1 g/lb), a slider to make it yours, and
// which weight it's sized on (current, goal, or a lean estimate).

import type { CSSProperties } from "react";
import { KG_PER_LB, PROTEIN_G_PER_LB, type Plan, type ProteinBase } from "@/lib/goals/plan";
import { PROTEIN_BASE_LABEL, proteinPresets, proteinRateWords, type Units } from "@/lib/goals/planCopy";
import { fmt } from "@/components/log/format";
import p from "./plan.module.css";

export function ProteinPicker({
  plan,
  units,
  hasGoalWeight,
  onRate,
  onBase,
}: {
  plan: Plan;
  units: Units;
  hasGoalWeight: boolean;
  onRate: (gPerLb: number) => void;
  onBase: (base: ProteinBase) => void;
}) {
  const pr = plan.protein;
  const baseLb = pr.baseKg / KG_PER_LB;
  const min = pr.sliderMin;
  const max = PROTEIN_G_PER_LB.sliderMax;
  const fill = `${((pr.gPerLb - min) / (max - min)) * 100}%`;
  const presets = proteinPresets(plan);
  const lowG = Math.max(pr.floorG, Math.round(PROTEIN_G_PER_LB.evidenceMin * baseLb));
  const highG = Math.round(PROTEIN_G_PER_LB.high * baseLb);

  return (
    <div>
      <p className="num flex items-baseline text-[44px] font-extralight leading-none tracking-[-0.03em] text-white">
        {fmt(pr.grams)}
        <span className="ml-2 text-[16px] font-normal tracking-normal text-white/60">g protein a day</span>
      </p>
      <p className="mt-2 text-[13px] text-white/60">
        Evidence range on this weight: <span className="num text-white/85">{fmt(lowG)}–{fmt(highG)} g</span> ·{" "}
        {proteinRateWords(pr.gPerLb, units)}
      </p>

      <div role="radiogroup" aria-label="Protein preset" className={`${p.chips} mt-4`}>
        {presets.map((preset) => (
          <button
            key={preset.id}
            type="button"
            role="radio"
            aria-checked={Math.abs(pr.gPerLb - preset.gPerLb) < 0.005}
            onClick={() => onRate(preset.gPerLb)}
            className={p.chip}
          >
            {preset.label}
          </button>
        ))}
      </div>

      <input
        type="range"
        min={min}
        max={max}
        step={0.01}
        value={pr.gPerLb}
        onChange={(e) => onRate(Number(e.target.value))}
        aria-label="Protein, grams per pound"
        aria-valuetext={`${fmt(pr.grams)} grams a day, ${proteinRateWords(pr.gPerLb, units)}`}
        className={`${p.slider} mt-2`}
        style={{ "--fill": fill } as CSSProperties}
      />

      <p className="mt-2 text-[13px] text-white/60">Based on</p>
      <div role="radiogroup" aria-label="Protein based on" className={`${p.chips} mt-2`}>
        {(Object.keys(PROTEIN_BASE_LABEL) as ProteinBase[]).map((b) => (
          <button
            key={b}
            type="button"
            role="radio"
            aria-checked={pr.base === b}
            disabled={b === "goal" && !hasGoalWeight}
            onClick={() => onBase(b)}
            className={p.chip}
          >
            {PROTEIN_BASE_LABEL[b]}
          </button>
        ))}
      </div>
      {pr.floored && (
        <p className="mt-2 text-[12px] leading-relaxed text-white/50">
          Kept at least 1.6 g/kg of your bodyweight while you train toward a goal.
        </p>
      )}
    </div>
  );
}
