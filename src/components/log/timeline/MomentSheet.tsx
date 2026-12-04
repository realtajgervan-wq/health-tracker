"use client";

import { useState } from "react";
import { CalendarClock, Copy, Repeat2 } from "lucide-react";
import { addDays } from "@/lib/date";
import { scaleProfile, sumProfiles } from "@/lib/food/scale";
import { MOMENT_WORD, type Moment } from "@/lib/log/moments";
import { clockOf, dayOf, formatClock, nowLocal } from "@/lib/log/time";
import type { LogEntryDTO } from "@/lib/log/types";
import { Sheet } from "@/components/ui/Sheet";
import { FoodIcon } from "@/components/food/FoodIcon";
import { ErrorNote } from "@/components/goals/form";
import { fmt } from "@/components/log/format";
import { useCopyEntries, useMoveEntries } from "@/components/log/hooks";
import { canLogAgain } from "@/components/log/LogAgainButton";
import { useAddFlow } from "@/components/log/AddFlow";
import { Action, destination, useLast, WhenView } from "./EntrySheet";

// A whole eating moment: copy it to another day or time ("the same breakfast
// tomorrow"), move it, or log it all again now. Copies keep the spacing
// between the moment's entries.

export function MomentSheet({
  moment,
  onClose,
}: {
  moment: Moment<LogEntryDTO> | null;
  onClose: () => void;
}) {
  const shown = useLast(moment);
  const title = shown ? `${MOMENT_WORD[shown.part]} · ${formatClock(shown.start)}` : "Meal";
  return (
    <Sheet open={moment !== null} onClose={onClose} title={title}>
      {shown && <MomentBody key={shown.key} moment={shown} onClose={onClose} />}
    </Sheet>
  );
}

function plural(n: number): string {
  return `${n} ${n === 1 ? "item" : "items"}`;
}

function MomentBody({ moment, onClose }: { moment: Moment<LogEntryDTO>; onClose: () => void }) {
  const { notify } = useAddFlow();
  const [view, setView] = useState<"main" | "move" | "copy">("main");
  const [target, setTarget] = useState(moment.start);
  const copy = useCopyEntries();
  const move = useMoveEntries();
  const busy = copy.isPending || move.isPending;
  const failed = copy.isError || move.isError;
  const ids = moment.entries.map((e) => e.id);
  const day = dayOf(moment.start);
  const n = plural(moment.entries.length);

  const totals = sumProfiles(moment.entries.map((e) => scaleProfile(e.food.per100g, e.gramsConsumed)));

  function openWhen(next: "move" | "copy") {
    const today = dayOf(nowLocal());
    setTarget(
      next === "copy"
        ? `${day === today ? addDays(today, 1) : today}T${clockOf(moment.start)}`
        : moment.start,
    );
    setView(next);
  }

  function copyTo(time: string, message: string) {
    copy.mutate(
      { ids, loggedAt: time },
      {
        onSuccess: () => {
          notify(message);
          onClose();
        },
      },
    );
  }

  if (view !== "main") {
    const isMove = view === "move";
    return (
      <WhenView
        title={isMove ? "Move this meal to" : "Copy this meal to"}
        value={target}
        onChange={setTarget}
        onBack={() => setView("main")}
        busy={busy}
        failed={failed}
        unchanged={isMove && target === moment.start}
        action={`${isMove ? "Move" : "Copy"} ${n} to ${destination(target, day)}`}
        onConfirm={() =>
          isMove
            ? move.mutate(
                { entries: moment.entries, loggedAt: target },
                {
                  onSuccess: () => {
                    if (dayOf(target) !== day) notify(`Moved ${n} to ${destination(target)}`);
                    onClose();
                  },
                },
              )
            : copyTo(target, `Copied ${n} to ${destination(target, day)}`)
        }
      >
        <p className="mt-1 text-[13px] text-white/50">
          {moment.entries.length > 1 ? "The items keep their spacing." : null}
        </p>
      </WhenView>
    );
  }

  return (
    <div className="pb-1">
      <ul className="-mx-2">
        {moment.entries.map((e) => {
          const kcal = scaleProfile(e.food.per100g, e.gramsConsumed).energy_kcal;
          return (
            <li key={e.id} className="flex min-h-14 items-center gap-3 px-2">
              <FoodIcon size={32} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[15px] text-white">{e.food.name}</span>
                <span className="num block text-[12px] text-white/45">
                  {formatClock(e.loggedAt)} · {fmt(Math.round(e.gramsConsumed))} g
                </span>
              </span>
              <span className="num text-[14px] text-white/70">{fmt(kcal === null ? null : Math.round(kcal))}</span>
            </li>
          );
        })}
      </ul>
      <p className="num mt-2 border-t border-white/[0.08] pt-3 text-[13px] text-white/55">
        {fmt(totals.energy_kcal === null ? null : Math.round(totals.energy_kcal))} kcal ·{" "}
        {fmt(totals.protein_g, 0)} g protein · {fmt(totals.carbs_g, 0)} g carbs · {fmt(totals.fat_g, 0)} g fat
      </p>

      <div className="mt-5 grid grid-cols-3 gap-2">
        <Action icon={Copy} label="Copy to…" onClick={() => openWhen("copy")} disabled={busy} />
        <Action icon={CalendarClock} label="Move to…" onClick={() => openWhen("move")} disabled={busy} />
        {canLogAgain(day) ? (
          <Action
            icon={Repeat2}
            label={copy.isPending ? "Adding…" : "Log again"}
            onClick={() => copyTo(nowLocal(), `Logged ${n} again`)}
            disabled={busy}
          />
        ) : (
          <span />
        )}
      </div>
      {failed && <ErrorNote className="mt-3">That didn&apos;t go through. Try again.</ErrorNote>}
    </div>
  );
}
