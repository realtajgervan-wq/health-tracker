"use client";

import type { CSSProperties } from "react";
import type { NutrientProfile } from "@/lib/food/types";
import { useCountUp } from "@/components/ui/useCountUp";
import { fmt } from "./format";
import s from "./log.module.css";

// The day's running totals as four soft pills in the metric hues (DESIGN-v2):
// kcal in accent, protein / carbs / fat in their own hues. Numbers are calm
// Geist Sans with tabular figures and count up over 400ms on change (instant
// under reduced motion, via useCountUp).

export const HUE = {
  kcal: "var(--color-accent)",
  protein: "var(--color-protein)",
  carbs: "var(--color-carbs)",
  fat: "var(--color-fat)",
} as const;

export function MacroPill({
  hue,
  label,
  value,
  unit,
}: {
  hue: string;
  label: string;
  value: string;
  unit?: string;
}) {
  return (
    <div className={s.pill} style={{ "--hue": hue } as CSSProperties}>
      {/* dt before dd for valid markup; `order-last` puts the label below. */}
      <dt className={`order-last font-mono text-micro uppercase tracking-[0.08em] ${s.pillLabel}`}>
        {label}
      </dt>
      <dd className="num text-h2 font-medium leading-none text-text">
        {value}
        {unit && <span className="ml-0.5 text-label font-normal text-text-muted">{unit}</span>}
      </dd>
    </div>
  );
}

function CountPill(props: { hue: string; label: string; value: number | null; unit?: string }) {
  const shown = useCountUp(props.value ?? 0);
  return <MacroPill {...props} value={fmt(Math.round(shown))} />;
}

export function TotalsBar({ totals }: { totals: NutrientProfile }) {
  return (
    <dl className="grid grid-cols-4 gap-2" aria-label="Day totals">
      <CountPill hue={HUE.kcal} label="kcal" value={totals.energy_kcal} />
      <CountPill hue={HUE.protein} label="protein" value={totals.protein_g} unit="g" />
      <CountPill hue={HUE.carbs} label="carbs" value={totals.carbs_g} unit="g" />
      <CountPill hue={HUE.fat} label="fat" value={totals.fat_g} unit="g" />
    </dl>
  );
}
