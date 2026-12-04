"use client";

import type { Macro } from "@/lib/rewards/criteria";
import { fmt } from "@/components/log/format";
import { useCountUp } from "@/components/ui/useCountUp";
import s from "./today.module.css";

// Macros as one quiet row (design-refs/ANALYSIS.md obs. 17-18): no card, no
// rings. Each column: the name, the grams with the target beside them, and a
// 2px line that fills from the left. White while open; the one accent once a
// macro is met (protein >= 100%; carbs and fat within 100-110%). Past that
// band the line stays full and the copy states the fact, never a colour.

const NAME: Record<Macro, string> = { protein: "Protein", carbs: "Carbs", fat: "Fat" };
const ORDER: readonly Macro[] = ["protein", "carbs", "fat"];
/** Carbs/fat within this share of target still count as met. */
const MET_BAND = 1.1;
const FILL_MS = 1100;

export interface MacroValue {
  value: number;
  target: number;
}

export function MacroLines({
  macros,
  pulse,
  className = "",
}: {
  macros: Record<Macro, MacroValue>;
  /** Per-macro one-time glow along the line (the macro-hit moment). */
  pulse?: Partial<Record<Macro, boolean>>;
  className?: string;
}) {
  return (
    <ul aria-label="Macros" className={`grid grid-cols-3 gap-6 ${className}`}>
      {ORDER.map((m) => (
        <li key={m}>
          <MacroLine macro={m} {...macros[m]} pulse={pulse?.[m] ?? false} />
        </li>
      ))}
    </ul>
  );
}

function MacroLine({
  macro,
  value,
  target,
  pulse,
}: MacroValue & { macro: Macro; pulse: boolean }) {
  const pct = target > 0 ? value / target : 0;
  const met = macro === "protein" ? pct >= 1 : pct >= 1 && pct <= MET_BAND;
  const overBy = macro !== "protein" && pct > MET_BAND ? Math.round(value - target) : 0;
  const shownValue = Math.round(useCountUp(Math.max(value, 0), FILL_MS));
  const shownFill = Math.min(useCountUp(Math.max(pct, 0), FILL_MS), 1);

  const spoken = `${NAME[macro]}: ${fmt(Math.round(value))} of ${fmt(target)} grams${
    met ? ", met" : overBy > 0 ? `, ${fmt(overBy)} grams over` : ""
  }`;

  return (
    <div role="img" aria-label={spoken}>
      <p className={s.macroName}>{NAME[macro]}</p>
      <p className="mt-1.5 whitespace-nowrap">
        <span className={`num ${s.macroValue}`}>{fmt(shownValue)}</span>
        <span className={`num ${s.macroOf}`}>
          {overBy > 0 ? ` · ${fmt(overBy)} over` : ` / ${fmt(target)} g`}
        </span>
      </p>
      <div className={s.line}>
        <div
          className={s.lineFill}
          data-met={met}
          style={{ transform: `scaleX(${shownFill})` }}
        />
        <span className={s.lineGlow} data-pulse={pulse} />
      </div>
    </div>
  );
}
