"use client";

import { useRef, useState } from "react";
import type { NutrientKey } from "@/lib/food/types";
import type { MicroTargets } from "@/lib/goals/types";
import { OVERRIDABLE_KEYS } from "@/lib/goals/parse";
import { fmtMicro, MICRO_LABELS } from "@/components/log/format";
import { capitalize, MICRO_DISPLAY, microDisplay } from "@/lib/home/microDisplay";
import { RotateCcw } from "lucide-react";
import { GlassCard } from "@/components/ui/Glass";
import { useUpdateGoal } from "./hooks";
import { CardHeader, CardNote, ErrorNote, ICON_STROKE, FieldLabel, fieldClass } from "./form";

// Per-nutrient target overrides (Phase 4, SPEC.md §6). Each row edits the
// nutrient's adequacy min — except sodium, which is a ceiling and edits its
// max. Committing a value equal to the derived default clears the override;
// the ✕ button resets explicitly. Overridden nutrients ignore preset nudges
// (override > preset, locked by resolve.test.ts).

/** Same names as the Today contributors card ("Vitamin C"), falling back to the
 *  log's short labels for anything that list doesn't cover. */
function labelFor(key: NutrientKey): [string, string] {
  if (MICRO_DISPLAY[key]) {
    const [label, unit] = microDisplay(key);
    return [capitalize(label), unit];
  }
  const row = MICRO_LABELS.find(([k]) => k === key);
  return row ? [capitalize(row[1]), row[2]] : [key, ""];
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
  // The row keeps its identity across saves and resets (so focus survives);
  // pick up a new saved value by adjusting state during render.
  const [seen, setSeen] = useState(effective);
  if (effective !== seen) {
    setSeen(effective);
    setDraft(String(effective));
  }
  const inputRef = useRef<HTMLInputElement>(null);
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
    <li className="flex items-center justify-between gap-3 py-2">
      <span className="min-w-0">
        <span className="flex items-center gap-2 text-body text-text">
          {emphasized && (
            <span
              role="img"
              aria-label="Preset focus"
              className="h-1.5 w-1.5 shrink-0 rounded-full bg-accent shadow-[0_0_6px_var(--color-accent)]"
            />
          )}
          <span className="truncate">{label}</span>
          {isCeiling && <FieldLabel className="text-text-muted">limit</FieldLabel>}
        </span>
        {overridden && (
          <span className="num mt-0.5 block text-label text-text-muted">
            Yours · default {fallback === undefined ? "—" : fmtMicro(fallback)}{" "}
            {unit}
          </span>
        )}
      </span>
      <span className="flex shrink-0 items-center gap-1.5">
        <input
          ref={inputRef}
          type="number"
          inputMode="decimal"
          min={0}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
          className={`${fieldClass} w-[5.5rem] px-2.5 text-right ${
            overridden ? "text-accent" : ""
          }`}
          aria-label={`${label} ${isCeiling ? "ceiling" : "target"}`}
        />
        <FieldLabel className="w-8">{unit}</FieldLabel>
        {overridden ? (
          <button
            type="button"
            onClick={() => {
              // The reset button disappears once reset: land on the value.
              inputRef.current?.focus();
              onReset();
            }}
            aria-label={`Reset ${label} to default`}
            className="grid h-11 w-11 place-items-center rounded-full text-text-muted transition-colors duration-[var(--dur-micro)] hover:text-text active:bg-white/[0.06]"
          >
            <RotateCcw size={16} strokeWidth={ICON_STROKE} aria-hidden />
          </button>
        ) : (
          <span aria-hidden className="w-11" />
        )}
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
    <GlassCard as="section" aria-labelledby="micro-title">
      <CardHeader id="micro-title" title="Micronutrient targets" meta={`${keys.length} tracked`} />
      <CardNote className="mt-1.5">
        Defaults are RDA/AI reference values for your profile
        {emphasized.length > 0 && (
          <>
            ;{" "}
            <span
              aria-hidden
              className="inline-block h-1.5 w-1.5 translate-y-[-1px] rounded-full bg-accent align-middle"
            />{" "}
            marks preset-emphasized nutrients
          </>
        )}
        . Edit a value to override it; your overrides stick even when presets
        change.
      </CardNote>

      <ul className="mt-3 flex flex-col divide-y divide-white/[0.06]">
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
              key={key}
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
        <ErrorNote className="mt-4">{updateGoal.error.message}</ErrorNote>
      )}
    </GlassCard>
  );
}
