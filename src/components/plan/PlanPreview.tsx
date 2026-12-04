"use client";

// The live preview at the top of each question: the calorie ring (split by
// macro), the three macro amounts and, once there's a goal, a small
// projection line. It starts as an empty track and builds up as answers come
// in, so each answer visibly changes the plan.

import type { Plan } from "@/lib/goals/plan";
import { fmt } from "@/components/log/format";
import { MACRO_COLOR, PlanRing } from "./PlanRing";
import o from "./onboarding.module.css";

function Spark({ plan }: { plan: Plan }) {
  const pts = plan.projection;
  if (pts.length < 2) return null;
  const W = 56;
  const H = 34;
  const all = pts.flatMap((p) => [p.slowKg, p.fastKg, p.kg]);
  const lo = Math.min(...all);
  const hi = Math.max(...all);
  const span = hi - lo || 1;
  const last = pts.at(-1)!.week || 1;
  const x = (w: number) => 2 + (w / last) * (W - 4);
  const y = (kg: number) => 3 + (1 - (kg - lo) / span) * (H - 6);
  const line = pts.map((p, i) => `${i ? "L" : "M"}${x(p.week).toFixed(1)},${y(p.kg).toFixed(1)}`).join(" ");
  const band =
    pts.map((p, i) => `${i ? "L" : "M"}${x(p.week).toFixed(1)},${y(p.fastKg).toFixed(1)}`).join(" ") +
    [...pts].reverse().map((p) => ` L${x(p.week).toFixed(1)},${y(p.slowKg).toFixed(1)}`).join("") +
    " Z";
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} aria-hidden className={o.spark}>
      <path d={band} fill="rgb(154 219 228 / 0.18)" />
      <path d={line} fill="none" stroke="#fff" strokeWidth={1.6} strokeLinecap="round" />
      <circle cx={x(pts.at(-1)!.week)} cy={y(pts.at(-1)!.kg)} r={2.6} fill="#9adbe4" />
    </svg>
  );
}

export function PlanPreview({ plan, targetsOverride }: { plan: Plan | null; targetsOverride?: Plan["targets"] | null }) {
  const t = targetsOverride ?? plan?.targets ?? null;
  return (
    <div className={o.dock} aria-live="polite" aria-atomic="true">
      <span className="sr-only">
        {t
          ? `Your plan so far: ${fmt(t.kcal)} calories, ${fmt(t.protein_g)} grams protein, ${fmt(t.carbs_g)} carbs, ${fmt(t.fat_g)} fat.`
          : "Your plan builds as you answer."}
      </span>
      <PlanRing targets={t} size={68} stroke={3.5} compact />
      <div aria-hidden className="min-w-0 flex-1">
        <p className="text-[12px] text-white/55">{t ? "Your plan so far" : "Your plan builds as you answer"}</p>
        <div className="mt-1 flex gap-2.5 text-[14px]">
          {(
            [
              ["protein", "P", t?.protein_g],
              ["carbs", "C", t?.carbs_g],
              ["fat", "F", t?.fat_g],
            ] as const
          ).map(([m, k, g]) => (
            <span key={m} className="flex items-center gap-1 text-white/85">
              <span className="inline-block h-1.5 w-1.5 rounded-full" style={{ background: MACRO_COLOR[m], opacity: t ? 1 : 0.35 }} />
              <span className="text-white/50">{k}</span>
              <span className="num">{g != null ? fmt(g) : "—"}</span>
            </span>
          ))}
        </div>
      </div>
      {plan && <Spark plan={plan} />}
    </div>
  );
}
