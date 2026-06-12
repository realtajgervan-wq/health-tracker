"use client";

import type { NutrientKey } from "@/lib/food/types";
import type { DayScore, MicroScore } from "@/lib/goals/score";
import { fmt, fmtMicro } from "@/components/log/format";

// Micronutrient completeness (§6): slim horizontal bars per tracked micro,
// gaps surfaced first, unknown ≠ 0%, sodium rendered as a ceiling. The warn
// color is reserved for over-ceiling / over-guidance only.

const MICRO_DISPLAY: Partial<Record<NutrientKey, [label: string, unit: string]>> = {
  vitamin_a_mcg: ["vitamin A", "mcg"],
  vitamin_c_mg: ["vitamin C", "mg"],
  vitamin_d_mcg: ["vitamin D", "mcg"],
  vitamin_e_mg: ["vitamin E", "mg"],
  vitamin_k_mcg: ["vitamin K", "mcg"],
  thiamin_mg: ["thiamin", "mg"],
  riboflavin_mg: ["riboflavin", "mg"],
  niacin_mg: ["niacin", "mg"],
  b6_mg: ["vitamin B6", "mg"],
  folate_mcg: ["folate", "mcg"],
  b12_mcg: ["vitamin B12", "mcg"],
  calcium_mg: ["calcium", "mg"],
  iron_mg: ["iron", "mg"],
  magnesium_mg: ["magnesium", "mg"],
  phosphorus_mg: ["phosphorus", "mg"],
  potassium_mg: ["potassium", "mg"],
  sodium_mg: ["sodium", "mg"],
  zinc_mg: ["zinc", "mg"],
  copper_mg: ["copper", "mg"],
  selenium_mcg: ["selenium", "mcg"],
  manganese_mg: ["manganese", "mg"],
  omega3_g: ["omega-3", "g"],
};

function display(key: NutrientKey): [string, string] {
  return MICRO_DISPLAY[key] ?? [key, ""];
}

function MicroRow({ micro }: { micro: MicroScore }) {
  const [label, unit] = display(micro.key);
  const isCeiling = micro.min === undefined;
  const target = isCeiling ? micro.max : micro.min;
  const over = micro.status === "over";
  const width = micro.pct === null ? 0 : Math.min(micro.pct, 1) * 100;

  return (
    <li>
      <div className="flex items-baseline justify-between gap-2">
        <span
          className={`text-xs ${
            micro.status === "low" ? "text-text" : "text-text-muted"
          }`}
        >
          {label}
          {isCeiling && <span className="text-text-faint"> · ceiling</span>}
          {micro.status === "high" && <span className="text-warn"> · high</span>}
          {over && <span className="text-warn"> · over</span>}
        </span>
        <span
          className={`text-xs tabular-nums ${
            over ? "text-warn" : micro.status === "low" ? "text-text" : "text-text-muted"
          }`}
        >
          {micro.value === null ? (
            <span className="text-text-faint">no data</span>
          ) : (
            <>
              {fmtMicro(micro.value)}
              <span className="text-text-faint">
                {" "}/ {fmt(target ?? null, 1)} {unit}
              </span>
            </>
          )}
        </span>
      </div>
      <div
        className={`mt-1.5 h-1 rounded-full ${
          micro.status === "unknown"
            ? "border border-dashed border-edge"
            : "bg-accent-faint/60"
        }`}
      >
        {width > 0 && (
          <div
            className={`h-full rounded-full transition-[width] duration-300 ease-out ${
              over
                ? "bg-warn"
                : micro.status === "low"
                  ? "bg-accent"
                  : "bg-accent-dim"
            }`}
            style={{ width: `${width}%` }}
          />
        )}
      </div>
    </li>
  );
}

function Group({ title, micros }: { title: string; micros: MicroScore[] }) {
  if (micros.length === 0) return null;
  return (
    <section>
      <h3 className="mb-2.5 text-[11px] uppercase tracking-[0.15em] text-text-faint">
        {title}
      </h3>
      <ul className="space-y-3">
        {micros.map((m) => (
          <MicroRow key={m.key} micro={m} />
        ))}
      </ul>
    </section>
  );
}

export function MicroPanel({
  score,
  hasEntries,
}: {
  score: DayScore;
  hasEntries: boolean;
}) {
  const gaps = score.micros
    .filter((m) => m.status === "low")
    .sort((a, b) => (a.pct ?? 0) - (b.pct ?? 0));
  const met = score.micros.filter((m) => m.status === "met" || m.status === "high");
  const ceiling = score.micros.filter((m) => m.status === "ok" || m.status === "over");
  const unknown = score.micros.filter((m) => m.status === "unknown");

  return (
    <div className="rounded-panel border border-edge bg-surface p-5">
      <div className="flex items-baseline justify-between">
        <h2 className="text-xs uppercase tracking-[0.2em] text-text-faint">
          Micronutrients
        </h2>
        <p className="text-xs tabular-nums text-text-muted">
          {score.metCount} of {score.trackedCount} met
        </p>
      </div>

      <p className="mt-2 text-3xl font-medium tabular-nums text-accent">
        {Math.round(score.completeness * 100)}
        <span className="text-base text-text-muted">%</span>
        <span className="ml-2 text-sm font-normal text-text-muted">
          profile completeness
        </span>
      </p>

      {!hasEntries ? (
        <p className="mt-1 text-xs text-text-faint">
          Nothing logged this day — completeness starts at 0.
        </p>
      ) : (
        score.coverage < 0.6 && (
          <p className="mt-1 text-xs text-text-faint">
            Low micro data coverage ({Math.round(score.coverage * 100)}% of tracked
            micros have data) — the score may understate, not reflect intake.
          </p>
        )
      )}

      <div className="mt-5 space-y-6">
        <Group title="Gaps" micros={gaps} />
        <Group title="Ceiling" micros={ceiling} />
        <Group title="Met" micros={met} />
        <Group title="No data" micros={unknown} />
      </div>
    </div>
  );
}
