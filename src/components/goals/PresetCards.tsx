"use client";

import { PRESETS } from "@/lib/goals/presets";
import type { PresetId } from "@/lib/goals/types";
import { Check } from "lucide-react";
import { GlassCard } from "@/components/ui/Glass";
import { useUpdateGoal } from "./hooks";
import { CardHeader, CardNote, ErrorNote } from "./form";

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
    <GlassCard as="section" aria-labelledby="presets-title">
      <CardHeader
        id="presets-title"
        title="Goal presets"
        meta={active.length > 0 ? `${active.length} on` : undefined}
      />
      <CardNote className="mt-1.5">
        Templates that shift emphasis and nudge targets within healthy
        RDA-based ranges. Your own overrides always win over a preset.
      </CardNote>

      <div className="mt-4 flex flex-col gap-2.5">
        {PRESETS.map((preset) => {
          const isActive = active.includes(preset.id);
          return (
            <button
              key={preset.id}
              type="button"
              onClick={() => toggle(preset.id)}
              aria-pressed={isActive}
              className={`flex min-h-11 items-start gap-3 rounded-control p-4 text-left transition-[background-color,box-shadow] duration-[var(--dur-micro)] ease-out active:scale-[0.99] ${
                isActive
                  ? "bg-accent/[0.08] shadow-[inset_0_0_0_1px_rgb(45_230_214/0.3)]"
                  : "bg-white/[0.03] shadow-[inset_0_0_0_1px_rgb(255_255_255/0.06)] hover:bg-white/[0.05]"
              }`}
            >
              <span className="min-w-0 flex-1">
                <span className="block text-body font-medium text-text">
                  {preset.name}
                </span>
                <span className="mt-1 block text-label leading-relaxed text-text-muted">
                  {preset.description}
                </span>
              </span>
              <span
                aria-hidden
                className={`mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full transition-colors duration-[var(--dur-micro)] ${
                  isActive
                    ? "glow-accent bg-accent text-bg"
                    : "shadow-[inset_0_0_0_1.5px_rgb(255_255_255/0.18)]"
                }`}
              >
                {isActive && <Check size={14} strokeWidth={2.5} />}
              </span>
            </button>
          );
        })}
      </div>

      {updateGoal.isError && (
        <ErrorNote className="mt-4">{updateGoal.error.message}</ErrorNote>
      )}
    </GlassCard>
  );
}
