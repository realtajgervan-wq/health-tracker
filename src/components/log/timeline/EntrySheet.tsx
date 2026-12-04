"use client";

import { useState, type ReactNode } from "react";
import { ArrowLeft, CalendarClock, Copy, Repeat2, Trash2, type LucideIcon } from "lucide-react";
import { addDays, dayLabel } from "@/lib/date";
import { scaleProfile } from "@/lib/food/scale";
import { clockOf, dayOf, formatClock, nowLocal } from "@/lib/log/time";
import type { LogEntryDTO } from "@/lib/log/types";
import { Sheet } from "@/components/ui/Sheet";
import { FoodIcon } from "@/components/food/FoodIcon";
import { ErrorNote, ICON_STROKE, tonalClass } from "@/components/goals/form";
import { fmt } from "@/components/log/format";
import { useAddEntry, useCopyEntries, useDeleteEntry, useUpdateEntry } from "@/components/log/hooks";
import { canLogAgain } from "@/components/log/LogAgainButton";
import { useAddFlow } from "@/components/log/AddFlow";
import { DayTimePicker, TimeField } from "@/components/log/when";
import { draftFrom, draftValues, QuickFields, type QuickDraft } from "@/components/log/QuickAdd";

// One logged food: change the amount or the time, move it (another time or
// day), copy it (to another time or day), log it again now, or delete it.

/** Keeps the last non-null value, so a closing sheet still has its content. */
export function useLast<T>(value: T | null): T | null {
  const [last, setLast] = useState(value);
  if (value !== null && value !== last) setLast(value);
  return value ?? last;
}

/** "6:30 pm" (same day as `fromDay`) / "Tomorrow at 6:30 pm" / "Tue, Dec 1 at 8:00 am" */
export function destination(time: string, fromDay?: string): string {
  const clock = formatClock(time);
  return dayOf(time) === fromDay ? clock : `${dayLabel(dayOf(time))} at ${clock}`;
}

export function EntrySheet({ entry, onClose }: { entry: LogEntryDTO | null; onClose: () => void }) {
  const shown = useLast(entry);
  return (
    <Sheet open={entry !== null} onClose={onClose} title={shown?.food.name ?? "Food"}>
      {shown && <EntryBody key={shown.id} entry={shown} onClose={onClose} />}
    </Sheet>
  );
}

type View = "main" | "move" | "copy";

function EntryBody({ entry, onClose }: { entry: LogEntryDTO; onClose: () => void }) {
  const { notify, confirmLogged } = useAddFlow();
  const [view, setView] = useState<View>("main");
  const [grams, setGrams] = useState(String(entry.gramsConsumed));
  const [time, setTime] = useState(entry.loggedAt);
  const [target, setTarget] = useState(entry.loggedAt);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const isQuick = entry.food.source === "quick";
  const [quickStart] = useState(() => draftFrom(entry));
  const [quick, setQuick] = useState<QuickDraft>(quickStart);
  const quickValues = isQuick ? draftValues(quick) : null;
  const quickDirty = isQuick && JSON.stringify(quick) !== JSON.stringify(quickStart);

  const update = useUpdateEntry();
  const copy = useCopyEntries();
  const remove = useDeleteEntry(entry.date);
  const again = useAddEntry();
  const busy = update.isPending || copy.isPending || remove.isPending || again.isPending;
  const failed = update.isError || copy.isError || remove.isError || again.isError;

  const parsed = Number(grams);
  const gramsValid = Number.isFinite(parsed) && parsed > 0;
  const dirty =
    (!isQuick && gramsValid && parsed !== entry.gramsConsumed) || time !== entry.loggedAt || quickDirty;
  const canSave = isQuick ? quickValues !== null : gramsValid;
  const scaled = scaleProfile(entry.food.per100g, gramsValid ? parsed : entry.gramsConsumed);

  function save() {
    if (!dirty || !canSave) return;
    update.mutate(
      {
        entry,
        ...(!isQuick && parsed !== entry.gramsConsumed && { gramsConsumed: parsed }),
        ...(time !== entry.loggedAt && { loggedAt: time }),
        ...(quickDirty && quickValues && { quick: quickValues }),
      },
      { onSuccess: onClose },
    );
  }

  function openWhen(next: "move" | "copy") {
    // Copy defaults to the same time today (or tomorrow, from today); move
    // starts where the entry is.
    const today = dayOf(nowLocal());
    if (next === "copy") {
      const day = entry.date === today ? addDays(today, 1) : today;
      setTarget(`${day}T${clockOf(entry.loggedAt)}`);
    } else {
      setTarget(entry.loggedAt);
    }
    setView(next);
  }

  function confirmWhen() {
    if (view === "move") {
      update.mutate(
        { entry, loggedAt: target },
        {
          onSuccess: (moved) => {
            if (moved.date !== entry.date) notify(`Moved ${entry.food.name} to ${destination(target)}`);
            onClose();
          },
        },
      );
    } else {
      copy.mutate(
        { ids: [entry.id], loggedAt: target },
        {
          onSuccess: () => {
            notify(`Copied ${entry.food.name} to ${destination(target, entry.date)}`);
            onClose();
          },
        },
      );
    }
  }

  if (view !== "main") {
    return (
      <WhenView
        title={view === "move" ? "Move to" : "Copy to"}
        value={target}
        onChange={setTarget}
        onBack={() => setView("main")}
        busy={busy}
        failed={failed}
        action={`${view === "move" ? "Move" : "Copy"} to ${destination(target, entry.date)}`}
        onConfirm={confirmWhen}
        unchanged={view === "move" && target === entry.loggedAt}
      />
    );
  }

  return (
    <div className="pb-1">
      <div className="flex items-center gap-3">
        <FoodIcon food={entry.food} size={44} />
        <p className="num min-w-0 text-[14px] leading-snug text-white/60">
          {entry.food.brand && <span className="block truncate text-white/45">{entry.food.brand}</span>}
          {fmt(scaled.energy_kcal === null ? null : Math.round(scaled.energy_kcal))} kcal ·{" "}
          {fmt(scaled.protein_g, 0)} g protein · {fmt(scaled.carbs_g, 0)} g carbs · {fmt(scaled.fat_g, 0)} g fat
        </p>
      </div>

      {isQuick ? (
        <div className="mt-6">
          <QuickFields draft={quick} onChange={setQuick} onSubmit={save} />
        </div>
      ) : (
        <Section label="Amount">
          {entry.food.servingOptions.length > 0 && (
            <div className="-mx-5 mb-3 flex gap-2 overflow-x-auto px-5 [scrollbar-width:none]">
              {entry.food.servingOptions.map((o) => {
                const on = parsed === o.grams;
                return (
                  <button
                    key={o.label}
                    type="button"
                    aria-pressed={on}
                    onClick={() => setGrams(String(o.grams))}
                    className={`min-h-11 shrink-0 rounded-full px-4 text-[14px] transition-colors duration-[var(--dur-micro)] ${
                      on ? "bg-white/[0.16] text-white" : "bg-white/[0.05] text-white/70 hover:text-white"
                    }`}
                  >
                    {o.label}
                    {!/\d\s*g\b/.test(o.label) && <span className="num ml-1.5 text-white/50">{fmt(o.grams)} g</span>}
                  </button>
                );
              })}
            </div>
          )}
          <label className="flex items-center gap-3">
            <input
              type="number"
              inputMode="decimal"
              min={1}
              value={grams}
              onChange={(e) => setGrams(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && save()}
              aria-label={`Grams of ${entry.food.name}`}
              className="num h-11 w-28 rounded-control bg-white/[0.06] px-3.5 text-[16px] text-white [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none"
            />
            <span className="text-[13px] text-white/50">grams</span>
          </label>
        </Section>
      )}

      <Section label="Time">
        <TimeField day={entry.date} value={time} onChange={setTime} />
      </Section>

      {dirty && (
        <button type="button" onClick={save} disabled={busy || !canSave} className={`${tonalClass} mt-6 w-full`}>
          {update.isPending ? "Saving…" : "Save changes"}
        </button>
      )}

      <div className="mt-6 grid grid-cols-4 gap-2 border-t border-white/[0.08] pt-4">
        <Action icon={CalendarClock} label="Move" onClick={() => openWhen("move")} disabled={busy} />
        <Action icon={Copy} label="Copy" onClick={() => openWhen("copy")} disabled={busy} />
        {canLogAgain(entry.date) ? (
          <Action
            icon={Repeat2}
            label={again.isPending ? "Adding…" : "Log again"}
            disabled={busy}
            onClick={() =>
              again.mutate(
                { foodId: entry.food.id, gramsConsumed: entry.gramsConsumed, loggedAt: nowLocal() },
                {
                  onSuccess: (created) => {
                    confirmLogged(created);
                    onClose();
                  },
                },
              )
            }
          />
        ) : (
          <span />
        )}
        <Action
          icon={Trash2}
          label={confirmDelete ? "Tap to delete" : "Delete"}
          tone={confirmDelete ? "alert" : undefined}
          disabled={busy}
          onClick={() => {
            if (!confirmDelete) return setConfirmDelete(true);
            remove.mutate(entry.id, { onSuccess: onClose });
          }}
        />
      </div>
      {failed && <ErrorNote className="mt-3">Couldn&apos;t save that change. Try again.</ErrorNote>}
    </div>
  );
}

export function Section({ label, children }: { label: string; children: ReactNode }) {
  return (
    <section className="mt-6">
      <h3 className="mb-2.5 text-[13px] text-white/55">{label}</h3>
      {children}
    </section>
  );
}

export function Action({
  icon: Icon,
  label,
  onClick,
  disabled,
  tone,
}: {
  icon: LucideIcon;
  label: string;
  onClick: () => void;
  disabled?: boolean;
  tone?: "alert";
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`flex min-h-16 flex-col items-center justify-center gap-1.5 rounded-2xl text-[12px] transition-[transform,background-color,opacity] duration-[var(--dur-micro)] active:scale-[0.96] active:bg-white/[0.05] disabled:opacity-40 ${
        tone === "alert" ? "text-alert" : "text-white/75 hover:text-white"
      }`}
    >
      <span
        aria-hidden
        className={`grid h-10 w-10 place-items-center rounded-full ${
          tone === "alert" ? "bg-alert/15" : "bg-white/[0.07]"
        }`}
      >
        <Icon size={18} strokeWidth={ICON_STROKE} />
      </span>
      {label}
    </button>
  );
}

/** The Move / Copy destination step: a day, a time, one confirm. */
export function WhenView({
  title,
  value,
  onChange,
  onBack,
  onConfirm,
  action,
  busy,
  failed,
  unchanged,
  children,
}: {
  title: string;
  value: string;
  onChange: (time: string) => void;
  onBack: () => void;
  onConfirm: () => void;
  action: string;
  busy: boolean;
  failed: boolean;
  unchanged?: boolean;
  children?: ReactNode;
}) {
  return (
    <div className="pb-1">
      <div className="-ml-2 flex items-center gap-1">
        <button
          type="button"
          onClick={onBack}
          aria-label="Back"
          className="grid h-11 w-11 place-items-center rounded-full text-white/60 hover:text-white active:bg-white/[0.06]"
        >
          <ArrowLeft aria-hidden size={18} strokeWidth={ICON_STROKE} />
        </button>
        <h3 className="text-[15px] font-medium text-white">{title}</h3>
      </div>
      {children}
      <div className="mt-3">
        <DayTimePicker value={value} onChange={onChange} />
      </div>
      <button
        type="button"
        onClick={onConfirm}
        disabled={busy || unchanged}
        className={`${tonalClass} mt-6 w-full`}
      >
        {busy ? "Saving…" : action}
      </button>
      {failed && <ErrorNote className="mt-3">That didn&apos;t go through. Try again.</ErrorNote>}
    </div>
  );
}
