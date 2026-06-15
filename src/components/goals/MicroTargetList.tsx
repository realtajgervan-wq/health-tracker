"use client";

import { useState } from "react";
import type { NutrientKey } from "@/lib/food/types";
import type { MicroTargets } from "@/lib/goals/types";
import { OVERRIDABLE_KEYS } from "@/lib/goals/parse";
import { fmtMicro, MICRO_LABELS } from "@/components/log/format";
import { useUpdateGoal } from "./hooks";

// Per-nutrient target overrides (Phase 4, SPEC.md §6). Each row edits the
// nutrient's adequacy min — except sodium, which is a ceiling and edits its
// max. Committing a value equal to the derived default clears the override;
// the ✕ button resets explicitly. Overridden nutrients ignore preset nudges
// (override > preset, locked by resolve.test.ts).

function labelFor(key: NutrientKey): [string, string] {
  const row = MICRO_LABELS.find(([k]) => k === key);
  return row ? [row[1], row[2]] : [key, ""];
}

function Row({
  nutrientKey,
  effective,
  fallback,
  overridden,
  emphasized,
  onCommit,
  onReset,
}: {
  nutrientKey: NutrientKey;
  effective: number;
  fallback: number | undefined;
  overridden: boolean;
  emphasized: boolean;
  onCommit: (value: number) => void;
  onReset: () => void;
}) {
  const [draft, setDraft] = useState(String(effective));
  const [label, unit] = labelFor(nutrientKey);
  const isCeiling = nutrientKey === "sodium_mg";

  function commit() {
    const value = Number(draft);
    if (draft === "" || !Number.isFinite(value) || value <= 0) {
      setDraft(String(effective)); // revert invalid input
      return;
    }
    if (value !== effective) onCommit(value);
  }

  return (
    <li className="flex items-center justify-between gap-3 py-1">
      <span className="min-w-0">
        <span className="flex items-center gap-1.5 text-xs text-text-muted">
          {emphasized && (
            <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-accent" />
          )}
          {label}
          {isCeiling && <span className="text-text-faint"> · ceiling</span>}
        </span>
        {overridden && (
          <span className="block text-[11px] tabular-nums text-text-faint">
            yours · default {fallback === undefined ? "—" : fmtMicro(fallback)}{" "}
            {unit}
          </span>
        )}
      </span>
      <span className="flex items-center gap-1.5">
        <input
          type="number"
          inputMode="decimal"
          min={0}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
          className={`w-20 rounded-control border bg-surface px-2 py-1.5 text-right text-xs tabular-nums outline-none focus:border-accent-dim ${
            overridden ? "border-accent-dim text-accent" : "border-edge"
          }`}
          aria-label={`${label} ${isCeiling ? "ceiling" : "target"}`}
        />
        <span className="w-8 text-[11px] text-text-faint">{unit}</span>
        <button
          onClick={onReset}
          disabled={!overridden}
          aria-label={`Reset ${label} to default`}
          className={`grid h-7 w-7 place-items-center rounded-control border text-xs ${
            overridden
              ? "border-edge text-text-muted active:bg-surface-raised"
              : "border-transparent text-transparent"
          }`}
        >
          ✕
        </button>
      </span>
    </li>
  );
}

export function MicroTargetList({
  defaults,
  overrides,
  emphasized,
}: {
  defaults: MicroTargets;
  overrides: MicroTargets;
  emphasized: NutrientKey[];
}) {
  const updateGoal = useUpdateGoal();

  const keys = OVERRIDABLE_KEYS.filter(
    (key) => defaults[key] !== undefined || overrides[key] !== undefined,
  );

  function commitOverride(key: NutrientKey, value: number | null) {
    const next: MicroTargets = { ...overrides };
    const fallback =
      key === "sodium_mg" ? defaults[key]?.max : defaults[key]?.min;
    if (value === null || value === fallback) {
      delete next[key];
    } else {
      next[key] = key === "sodium_mg" ? { max: value } : { min: value };
    }
    updateGoal.mutate({ microOverrides: next });
  }

  return (
    <section className="rounded-panel border border-edge bg-surface p-5">
      <h2 className="font-mono text-label uppercase tracking-[0.18em] text-text-faint">
        Micronutrient targets
      </h2>
      <p className="mt-1.5 text-xs text-text-faint">
        Defaults are RDA/AI reference values for your profile
        {emphasized.length > 0 && (
          <>
            ; <span className="text-accent">·</span> marks preset-emphasized
            nutrients
          </>
        )}
        . Edit a value to override it; your overrides stick even when presets
        change.
      </p>

      <ul className="mt-3 flex flex-col">
        {keys.map((key) => {
          const isCeiling = key === "sodium_mg";
          const target = overrides[key]
            ? { ...defaults[key], ...overrides[key] }
            : defaults[key]!;
          const effective = isCeiling ? target.max : target.min;
          if (effective === undefined) return null;
          const fallback = isCeiling ? defaults[key]?.max : defaults[key]?.min;
          return (
            <Row
              key={`${key}:${effective}:${overrides[key] !== undefined}`}
              nutrientKey={key}
              effective={effective}
              fallback={fallback}
              overridden={overrides[key] !== undefined}
              emphasized={emphasized.includes(key)}
              onCommit={(value) => commitOverride(key, value)}
              onReset={() => commitOverride(key, null)}
            />
          );
        })}
      </ul>

      {updateGoal.isError && (
        <p className="mt-3 text-xs text-alert">{updateGoal.error.message}</p>
      )}
    </section>
  );
}
