"use client";

import { useState } from "react";
import type { NutrientProfile } from "@/lib/food/types";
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
import { capitalize, microDisplay } from "@/lib/home/microDisplay";
import {
  collapsedContributors,
  contributorState,
  sortContributors,
  type ContributorState,
} from "@/lib/home/contributors";
import { fmt, fmtMicro } from "@/components/log/format";
import { GlassCard } from "@/components/ui/Glass";
import s from "./feed.module.css";

// Micronutrients as "contributors" (DESIGN-v2 §Home item 7), replacing the
// old MicroPanel with the same data and rules: soft pill bars with a gentle
// state word, unknown ≠ 0%, sodium as a real ceiling, preset emphasis, the
// K:Na ratio and soft ceilings kept out of the score. Warn/alert are never
// shown by color alone: each carries its word. State words stay gentle.

const WORD: Record<ContributorState, string> = {
  over: "Over limit",
  high: "Above guidance",
  open: "Open",
  almost: "Almost",
  ok: "Within limit",
  met: "Met",
  unknown: "No data",
};

const WORD_CLASS: Record<ContributorState, string> = {
  over: "text-alert",
  high: "text-warn",
  open: "text-text",
  almost: "text-accent",
  ok: "text-text-muted",
  met: "text-good",
  unknown: "text-text-faint",
};

const FILL: Record<ContributorState, string> = {
  over: "var(--color-alert)",
  high: "var(--color-warn)",
  open: "linear-gradient(90deg, var(--color-accent-dim), var(--color-accent))",
  almost: "linear-gradient(90deg, var(--color-accent-dim), var(--color-accent))",
  ok: "var(--color-accent-dim)",
  met: "linear-gradient(90deg, #1f9e78, var(--color-good))",
  unknown: "transparent",
};

function Row({ micro, emphasized }: { micro: MicroScore; emphasized: boolean }) {
  const [label, unit] = microDisplay(micro.key);
  const state = contributorState(micro);
  const isCeiling = micro.min === undefined;
  const target = isCeiling ? micro.max : micro.min;
  const width = micro.pct === null ? 0 : Math.min(micro.pct, 1) * 100;

  return (
    <li>
      <div className="flex items-baseline justify-between gap-3">
        <span className="flex min-w-0 items-center gap-1.5 text-body text-text">
          {emphasized && (
            <span
              aria-label="Focus"
              role="img"
              className="h-1.5 w-1.5 shrink-0 rounded-full bg-accent"
            />
          )}
          <span className="truncate">{capitalize(label)}</span>
        </span>
        <span className="flex shrink-0 items-baseline gap-2.5">
          <span className="num text-label text-text-muted">
            {micro.value === null ? (
              <span className="text-text-faint">
                {isCeiling ? "limit" : "target"} {fmt(target ?? null, 1)} {unit}
              </span>
            ) : (
              <>
                <span className="text-text">{fmtMicro(micro.value)}</span> /{" "}
                {fmt(target ?? null, 1)} {unit}
              </>
            )}
          </span>
          <span className={`w-[6.5rem] text-right text-label font-medium ${WORD_CLASS[state]}`}>
            {WORD[state]}
          </span>
        </span>
      </div>
      <div className={`${s.track} mt-2`} data-unknown={state === "unknown"}>
        {width > 0 && (
          <div className={s.fill} style={{ width: `${width}%`, background: FILL[state] }} />
        )}
      </div>
    </li>
  );
}

/** Compact "value / target unit" stat for the preset focus strip. */
function focusStat(micro: MicroScore | undefined): string | null {
  if (!micro) return null;
  const [label, unit] = microDisplay(micro.key);
  const target = micro.min ?? micro.max;
  return `${capitalize(label)} ${micro.value === null ? "—" : fmtMicro(micro.value)} / ${fmt(
    target ?? null,
    1,
  )} ${unit}`;
}

export function Contributors({
  score,
  totals,
  hasEntries,
  isToday = true,
  activePresets = [],
  className = "",
}: {
  score: DayScore;
  /** The day's summed totals: feeds the ratio + soft ceilings, which are
   *  surfaced but kept out of the completeness score. */
  totals: NutrientProfile;
  hasEntries: boolean;
  /** Copy says "today" vs "this day". */
  isToday?: boolean;
  activePresets?: PresetId[];
  className?: string;
}) {
  const [showAll, setShowAll] = useState(false);
  const emphasized = emphasizedKeys(activePresets);

  const sorted = sortContributors(score.micros, emphasized);
  const collapsed = collapsedContributors(score.micros, emphasized);
  const hiddenCount = sorted.length - collapsed.length;
  const visible = showAll ? sorted : collapsed;
  const dayWord = isToday ? "today" : "this day";

  const debloatStats = activePresets.includes("debloat")
    ? [
        focusStat(score.micros.find((m) => m.key === "sodium_mg")),
        focusStat(score.micros.find((m) => m.key === "fiber_g")),
      ].filter((x): x is string => x !== null)
    : [];
  const surfaceNotes = presetSurfaces(activePresets);
  const ratios = activeRatioTargets(activePresets).map((t) => computeRatio(totals, t));
  const softFlags = activeSoftCeilings(activePresets)
    .map((c) => evaluateSoftCeiling(totals, c))
    .filter((r) => r.over === true);

  return (
    <GlassCard as="section" aria-labelledby="contributors-title" className={className}>
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="contributors-title" className="text-body font-medium text-text">
          Contributors
        </h2>
        <p className="num text-label text-text-muted">Micronutrients</p>
      </div>

      <p className="mt-3 flex items-baseline gap-2">
        <span className="num text-readout font-light text-text">{score.metCount}</span>
        <span className="num text-body text-text-muted">of {score.trackedCount} met</span>
      </p>

      {!hasEntries ? (
        <p className="mt-1 text-label text-text-faint">
          {isToday ? "Nothing logged today yet." : "Nothing logged this day."}
        </p>
      ) : (
        score.coverage < 0.6 && (
          <p className="mt-1 text-label leading-relaxed text-text-faint">
            Only {Math.round(score.coverage * 100)}% of tracked micros have data {dayWord}, so
            this count may understate intake.
          </p>
        )
      )}

      {activePresets.length > 0 && (
        <div className="mt-4 rounded-control bg-white/[0.03] p-3.5 shadow-[inset_0_0_0_1px_rgb(255_255_255/0.06)]">
          <p className="text-label text-text-muted">
            Focus:{" "}
            <span className="text-text">
              {activePresets.map((id) => presetById(id).name).join(" + ")}
            </span>
          </p>

          {ratios.map((r) => (
            <div key={r.target.id} className="mt-2 flex items-baseline justify-between gap-2">
              <span className="text-label text-text-muted">
                {r.target.label}
                <span className="text-text-faint"> · target ≥ {fmt(r.target.min, 1)}</span>
              </span>
              {r.ratio === null ? (
                <span className="text-label text-text-faint">No data</span>
              ) : (
                <span className="num text-label">
                  <span className="text-text">{fmt(r.ratio, 2)}</span>{" "}
                  <span className={r.met ? "text-good" : "text-text-muted"}>
                    {r.met ? "Met" : "Open"}
                  </span>
                </span>
              )}
            </div>
          ))}

          {debloatStats.length > 0 && (
            <p className="num mt-1.5 text-label text-text-muted">{debloatStats.join(" · ")}</p>
          )}
          {softFlags.map((r) => (
            <p key={r.ceiling.key} className="mt-1.5 text-label text-text-muted">
              {r.ceiling.note}
            </p>
          ))}
          {surfaceNotes.map((note) => (
            <p key={note} className="mt-1 text-label leading-relaxed text-text-faint">
              {note}
            </p>
          ))}
        </div>
      )}

      {visible.length > 0 ? (
        <ul className="mt-5 space-y-4">
          {visible.map((m) => (
            <Row key={m.key} micro={m} emphasized={emphasized.includes(m.key)} />
          ))}
        </ul>
      ) : (
        hasEntries && (
        <p className="mt-5 text-body text-text-muted">
          {score.metCount === score.trackedCount && score.trackedCount > 0
            ? "Everything tracked is met."
            : `Nothing open with data ${dayWord}.`}
        </p>
        )
      )}

      {hiddenCount > 0 && hasEntries && (
        <button
          type="button"
          onClick={() => setShowAll((v) => !v)}
          aria-expanded={showAll}
          className="-mx-2 mt-3 inline-flex min-h-11 items-center rounded-control px-2 text-label font-medium text-accent hover:text-accent-press"
        >
          {showAll ? "Show fewer" : `Show ${hiddenCount} more`}
        </button>
      )}
    </GlassCard>
  );
}
