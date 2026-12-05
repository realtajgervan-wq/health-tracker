"use client";

// "Yours" vs "Recommended": calories and each macro on a slider. Moving a
// macro re-sums the calories live; moving calories moves carbs. A small
// accent tick marks the recommended value on each track, and Reset brings
// everything back. Bounds come from the plan (lib/goals/plan editorBounds),
// so editing can't cross the calorie floor or the protein and fat floors.

import type { CSSProperties } from "react";
import { RotateCcw } from "lucide-react";
import type { MacroTargets } from "@/lib/goals/types";
import { editTargets } from "@/lib/goals/plan";
import { fmt } from "@/components/log/format";
import p from "./plan.module.css";

type Bounds = Record<"kcal" | "protein" | "fat" | "carbs", { min: number; max: number }>;

const ROWS: Array<{ key: keyof MacroTargets; bound: keyof Bounds; label: string; unit: string; step: number }> = [
  { key: "protein_g", bound: "protein", label: "Protein", unit: "g", step: 5 },
  { key: "carbs_g", bound: "carbs", label: "Carbs", unit: "g", step: 5 },
  { key: "fat_g", bound: "fat", label: "Fat", unit: "g", step: 1 },
];

function pct(v: number, min: number, max: number) {
  return `${Math.min(100, Math.max(0, ((v - min) / (max - min || 1)) * 100))}%`;
}

function Slider({
  value,
  min,
  max,
  step,
  recommended,
  label,
  onChange,
}: {
  value: number;
  min: number;
  max: number;
  step: number;
  recommended: number;
  label: string;
  onChange: (v: number) => void;
}) {
  return (
    <div className={p.sliderWrap}>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={Math.min(max, Math.max(min, value))}
        onChange={(e) => onChange(Number(e.target.value))}
        aria-label={label}
        className={p.slider}
        style={{ "--fill": pct(value, min, max) } as CSSProperties}
      />
      <span aria-hidden className={p.tick} style={{ left: `calc(13px + (100% - 26px) * ${parseFloat(pct(recommended, min, max)) / 100})` }} />
    </div>
  );
}

export function TargetsEditor({
  yours,
  recommended,
  bounds,
  floor,
  onChange,
}: {
  yours: MacroTargets;
  recommended: MacroTargets;
  bounds: Bounds;
  floor: number;
  onChange: (next: MacroTargets) => void;
}) {
  const edited =
    yours.kcal !== recommended.kcal ||
    yours.protein_g !== recommended.protein_g ||
    yours.carbs_g !== recommended.carbs_g ||
    yours.fat_g !== recommended.fat_g;

  return (
    <div>
      <div className="flex items-end justify-between gap-3">
        <div>
          <p className="text-[13px] text-white/60">{edited ? "Yours" : "Your daily target"}</p>
          <p className="num flex items-baseline text-[52px] font-extralight leading-none tracking-[-0.03em] text-white">
            {fmt(yours.kcal)}
            <span className="ml-2 text-[16px] font-normal tracking-normal text-white/60">kcal</span>
          </p>
        </div>
        {edited && (
          <button
            type="button"
            onClick={() => onChange(recommended)}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-white/[0.12] px-4 text-[14px] font-medium text-white active:scale-[0.97]"
          >
            <RotateCcw aria-hidden size={15} strokeWidth={1.75} />
            Reset
          </button>
        )}
      </div>
      <p className="mt-1 text-[13px] text-white/55">
        Recommended <span className="num text-white/80">{fmt(recommended.kcal)}</span>
      </p>
      <Slider
        value={yours.kcal}
        min={bounds.kcal.min}
        max={bounds.kcal.max}
        step={10}
        recommended={recommended.kcal}
        label="Daily calories"
        onChange={(v) => onChange(editTargets(yours, "kcal", v, floor))}
      />

      <div className="mt-4 space-y-3">
        {ROWS.map((row) => {
          const b = bounds[row.bound];
          return (
            <div key={row.key}>
              <div className="flex items-baseline justify-between text-[15px]">
                <span className="text-white">{row.label}</span>
                <span className="num text-white">
                  {fmt(yours[row.key])}
                  <span className="text-white/55"> {row.unit}</span>
                  {yours[row.key] !== recommended[row.key] && (
                    <span className="ml-2 text-[13px] text-white/50">rec. {fmt(recommended[row.key])}</span>
                  )}
                </span>
              </div>
              <Slider
                value={yours[row.key]}
                min={b.min}
                max={b.max}
                step={row.step}
                recommended={recommended[row.key]}
                label={`${row.label} grams`}
                onChange={(v) => onChange(editTargets(yours, row.key, v, floor))}
              />
            </div>
          );
        })}
      </div>
      <p className="mt-1 flex items-center gap-2 text-[12px] text-white/45">
        <span aria-hidden className="inline-block h-2.5 w-[2px] rounded bg-accent" /> marks the recommended amount
      </p>
    </div>
  );
}
