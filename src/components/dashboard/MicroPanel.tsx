"use client";

import type { NutrientKey, NutrientProfile } from "@/lib/food/types";
import {
  activeRatioTargets,
  activeSoftCeilings,
  emphasizedKeys,
  presetById,
  presetSurfaces,
} from "@/lib/goals/presets";
import { computeRatio, evaluateSoftCeiling } from "@/lib/goals/derived";
import type { DayScore, MicroScore } from "@/lib/goals/score";
import type { PresetId } from "@/lib/goals/types";
import { fmt, fmtMicro } from "@/components/log/format";
import { useCountUp } from "@/components/ui/useCountUp";

// Micronutrient completeness (§6): slim horizontal bars per tracked micro,
// gaps surfaced first, unknown ≠ 0%, sodium rendered as a ceiling. The warn
// color is reserved for over-ceiling / over-guidance only. Active presets
// (§7) re-weight emphasis: emphasized micros sort first in their group and
// carry an accent dot; the completeness formula itself is unchanged.

const MICRO_DISPLAY: Partial<Record<NutrientKey, [label: string, unit: string]>> = {
  fiber_g: ["fiber", "g"],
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

function MicroRow({
  micro,
  emphasized,
}: {
  micro: MicroScore;
  emphasized: boolean;
}) {
  const [label, unit] = display(micro.key);
  const isCeiling = micro.min === undefined;
  const target = isCeiling ? micro.max : micro.min;
  const over = micro.status === "over";
  const width = micro.pct === null ? 0 : Math.min(micro.pct, 1) * 100;

  return (
    <li>
      <div className="flex items-baseline justify-between gap-2">
        <span
          className={`flex items-center gap-1.5 text-xs ${
            micro.status === "low" ? "text-text" : "text-text-muted"
          }`}
        >
          {emphasized && (
            <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-accent" />
          )}
          {label}
          {isCeiling && <span className="text-text-faint"> · ceiling</span>}
          {micro.status === "high" && <span className="text-warn"> · high</span>}
          {over && <span className="text-alert"> · over</span>}
        </span>
        <span
          className={`font-mono text-xs tabular-nums ${
            over ? "text-alert" : micro.status === "low" ? "text-text" : "text-text-muted"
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
                ? "bg-alert"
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

function Group({
  title,
  micros,
  emphasized,
}: {
  title: string;
  micros: MicroScore[];
  emphasized: NutrientKey[];
}) {
  if (micros.length === 0) return null;
  return (
    <section>
      <h3 className="mb-2.5 text-[11px] uppercase tracking-[0.15em] text-text-faint">
        {title}
      </h3>
      <ul className="space-y-3">
        {micros.map((m) => (
          <MicroRow key={m.key} micro={m} emphasized={emphasized.includes(m.key)} />
        ))}
      </ul>
    </section>
  );
}

/** Compact "value / target unit" stat for the preset focus strip. */
function focusStat(micro: MicroScore | undefined): string | null {
  if (!micro) return null;
  const [label, unit] = display(micro.key);
  const target = micro.min ?? micro.max;
  return `${label} ${micro.value === null ? "—" : fmtMicro(micro.value)} / ${fmt(
    target ?? null,
    1,
  )} ${unit}`;
}

export function MicroPanel({
  score,
  totals,
  hasEntries,
  activePresets = [],
}: {
  score: DayScore;
  /** The day's summed totals — feeds the focus-strip ratio + soft ceilings,
   *  which are surfaced but deliberately kept out of the completeness score. */
  totals: NutrientProfile;
  hasEntries: boolean;
  activePresets?: PresetId[];
}) {
  const completenessPct = Math.round(useCountUp(Math.round(score.completeness * 100)));
  const emphasized = emphasizedKeys(activePresets);
  // Emphasized micros first within each group, original order otherwise.
  const rank = (m: MicroScore) => {
    const i = emphasized.indexOf(m.key);
    return i === -1 ? emphasized.length : i;
  };
  const byEmphasis = (a: MicroScore, b: MicroScore) => rank(a) - rank(b);

  const gaps = score.micros
    .filter((m) => m.status === "low")
    .sort((a, b) => (a.pct ?? 0) - (b.pct ?? 0))
    .sort(byEmphasis);
  const met = score.micros
    .filter((m) => m.status === "met" || m.status === "high")
    .sort(byEmphasis);
  const ceiling = score.micros.filter((m) => m.status === "ok" || m.status === "over");
  const unknown = score.micros
    .filter((m) => m.status === "unknown")
    .sort(byEmphasis);

  // Debloat surfaces its sodium ceiling + fiber state up top (§7).
  const debloatStats = activePresets.includes("debloat")
    ? [
        focusStat(score.micros.find((m) => m.key === "sodium_mg")),
        focusStat(score.micros.find((m) => m.key === "fiber_g")),
      ].filter((s): s is string => s !== null)
    : [];
  const surfaceNotes = presetSurfaces(activePresets);

  // Ratio targets (e.g. K:Na) and soft ceilings (e.g. sugar) — surfaced here,
  // never folded into the completeness score (§12).
  const ratios = activeRatioTargets(activePresets).map((t) =>
    computeRatio(totals, t),
  );
  const softFlags = activeSoftCeilings(activePresets)
    .map((c) => evaluateSoftCeiling(totals, c))
    .filter((r) => r.over === true);

  return (
    <div className="rounded-panel border border-edge bg-surface p-5">
      <div className="flex items-baseline justify-between">
        <h2 className="font-mono text-label uppercase tracking-[0.18em] text-text-faint">
          Micronutrients
        </h2>
        <p className="font-mono text-micro tabular-nums text-text-muted">
          {score.metCount} of {score.trackedCount} met
        </p>
      </div>

      <p className="mt-2 flex items-baseline gap-2">
        <span className="font-mono text-readout font-semibold tabular-nums text-accent">
          {completenessPct}
          <span className="text-h2 text-text-muted">%</span>
        </span>
        <span className="text-body text-text-muted">profile complete</span>
      </p>

      {!hasEntries ? (
        <p className="mt-1 text-xs text-text-faint">
          Nothing logged this day. Completeness starts at 0.
        </p>
      ) : (
        score.coverage < 0.6 && (
          <p className="mt-1 text-xs text-text-faint">
            Low micro data coverage: only {Math.round(score.coverage * 100)}% of
            tracked micros have data, so the score may understate intake rather than
            reflect it.
          </p>
        )
      )}

      {activePresets.length > 0 && (
        <div className="mt-3 rounded-control border border-edge bg-surface-raised/40 p-3">
          <p className="text-[11px] uppercase tracking-[0.15em] text-text-faint">
            Focus ·{" "}
            {activePresets.map((id) => presetById(id).name.toLowerCase()).join(" + ")}
          </p>

          {ratios.map((r) => (
            <div
              key={r.target.id}
              className="mt-2 flex items-baseline justify-between gap-2"
            >
              <span className="text-xs text-text-muted">
                {r.target.label}
                <span className="text-text-faint"> · target ≥ {fmt(r.target.min, 1)}</span>
              </span>
              {r.ratio === null ? (
                <span className="text-sm tabular-nums text-text-faint">unknown</span>
              ) : (
                <span
                  className={`font-mono text-sm tabular-nums ${
                    r.met ? "text-good" : "text-text"
                  }`}
                >
                  {fmt(r.ratio, 2)}
                  {r.met ? " ✓" : " ✗"}
                </span>
              )}
            </div>
          ))}

          {debloatStats.length > 0 && (
            <p className="mt-1.5 text-xs tabular-nums text-text-muted">
              {debloatStats.join(" · ")}
            </p>
          )}
          {softFlags.map((r) => (
            <p key={r.ceiling.key} className="mt-1.5 text-[11px] text-text-muted">
              {r.ceiling.note}
            </p>
          ))}
          {surfaceNotes.map((note) => (
            <p key={note} className="mt-1 text-[11px] text-text-faint">
              {note}
            </p>
          ))}
        </div>
      )}

      <div className="mt-5 space-y-6">
        <Group title="Gaps" micros={gaps} emphasized={emphasized} />
        <Group title="Ceiling" micros={ceiling} emphasized={emphasized} />
        <Group title="Met" micros={met} emphasized={emphasized} />
        <Group title="No data" micros={unknown} emphasized={emphasized} />
      </div>
    </div>
  );
}
