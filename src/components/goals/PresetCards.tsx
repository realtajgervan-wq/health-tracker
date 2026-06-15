"use client";

import { PRESETS } from "@/lib/goals/presets";
import type { PresetId } from "@/lib/goals/types";
import { useUpdateGoal } from "./hooks";

// Looksmaxx preset toggles (SPEC.md §7). Toggling persists immediately —
// the dashboard re-resolves targets and emphasis on the next render.

export function PresetCards({ active }: { active: PresetId[] }) {
  const updateGoal = useUpdateGoal();

  function toggle(id: PresetId) {
    if (updateGoal.isPending) return;
    const next = active.includes(id)
      ? active.filter((p) => p !== id)
      : [...active, id];
    updateGoal.mutate({ activePresets: next });
  }

  return (
    <section className="rounded-panel border border-edge bg-surface p-5">
      <h2 className="font-mono text-label uppercase tracking-[0.18em] text-text-faint">
        Goal presets
      </h2>
      <p className="mt-1.5 text-xs text-text-faint">
        Templates that shift emphasis and nudge targets within healthy
        RDA-based ranges. Your own overrides always win over a preset.
      </p>

      <div className="mt-4 flex flex-col gap-2">
        {PRESETS.map((preset) => {
          const isActive = active.includes(preset.id);
          return (
            <button
              key={preset.id}
              onClick={() => toggle(preset.id)}
              aria-pressed={isActive}
              className={`rounded-control border p-3.5 text-left transition-colors ${
                isActive
                  ? "border-accent-dim bg-accent-faint/30"
                  : "border-edge active:bg-surface-raised"
              }`}
            >
              <span className="flex items-center justify-between">
                <span
                  className={`text-sm font-medium ${
                    isActive ? "text-accent" : "text-text"
                  }`}
                >
                  {preset.name}
                </span>
                <span
                  aria-hidden
                  className={`h-2 w-2 rounded-full ${
                    isActive ? "glow-accent bg-accent" : "border border-edge"
                  }`}
                />
              </span>
              <span className="mt-1 block text-xs leading-relaxed text-text-muted">
                {preset.description}
              </span>
            </button>
          );
        })}
      </div>

      {updateGoal.isError && (
        <p className="mt-3 text-xs text-alert">{updateGoal.error.message}</p>
      )}
    </section>
  );
}
