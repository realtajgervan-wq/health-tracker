"use client";

// Logging for Body in one place: a bottom sheet with one large number field
// for the chosen metric (weight, sleep, a measurement), or quick adds for
// water. Replaces the inline input boxes each card used to carry. Logs to
// today; values are neutral data (DESIGN-v2: no judgment of the number).

import { useState } from "react";
import { METRICS, type BiometricValueType } from "@/lib/biometrics/types";
import { lbToKg } from "@/lib/weight";
import { fmt } from "@/components/log/format";
import { ErrorNote, tonalClass } from "@/components/goals/form";
import { Sheet } from "@/components/ui/Sheet";
import { useLogBiometric } from "./hooks";

const WATER_STEPS = [250, 500, 750] as const;

/** Display unit per metric (weight is entered in lb, stored in kg). */
export function displayUnit(type: BiometricValueType): string {
  return type === "weight" ? "lb" : METRICS[type].unit;
}

export function LogSheet({
  type,
  date,
  onClose,
}: {
  /** The metric being logged; null = closed. */
  type: BiometricValueType | null;
  date: string;
  onClose: () => void;
}) {
  const name = type ? METRICS[type].label.toLowerCase() : "";
  return (
    <Sheet open={type !== null} onClose={onClose} title={type ? `Log ${name}` : "Log"}>
      {type === "water_ml" ? (
        <WaterAdd date={date} onDone={onClose} />
      ) : type ? (
        <ValueForm key={type} type={type} date={date} onDone={onClose} />
      ) : null}
    </Sheet>
  );
}

function ValueForm({
  type,
  date,
  onDone,
}: {
  type: BiometricValueType;
  date: string;
  onDone: () => void;
}) {
  const [value, setValue] = useState("");
  const log = useLogBiometric();
  const unit = displayUnit(type);
  const num = Number(value);
  const valid = value !== "" && Number.isFinite(num) && num > 0;

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (!valid || log.isPending) return;
        const stored = type === "weight" ? lbToKg(num) : num;
        log.mutate({ date, type, value: stored }, { onSuccess: onDone });
      }}
    >
      <label className="flex items-baseline justify-center gap-2 py-6">
        <span className="sr-only">
          {METRICS[type].label} in {unit}
        </span>
        <input
          inputMode="decimal"
          data-autofocus
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder="0"
          className="num w-[5.5ch] border-b border-white/20 bg-transparent pb-1 text-right text-[56px] font-extralight leading-none tracking-[-0.03em] text-white outline-none transition-colors focus:border-white/60 focus-visible:outline-none placeholder:text-white/25 [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
        />
        <span className="text-[17px] text-white/55">{unit}</span>
      </label>
      <button type="submit" disabled={!valid || log.isPending} className={`${tonalClass} w-full`}>
        {log.isPending ? "Saving…" : "Save"}
      </button>
      {log.isError && (
        <ErrorNote className="mt-3 justify-center">Couldn&apos;t save that. Check the connection and try again.</ErrorNote>
      )}
    </form>
  );
}

function WaterAdd({ date, onDone }: { date: string; onDone: () => void }) {
  const log = useLogBiometric();
  const [custom, setCustom] = useState("");
  const num = Number(custom);
  const valid = custom !== "" && Number.isFinite(num) && num > 0;
  const add = (amount: number) =>
    log.mutate({ date, type: "water_ml", value: amount, op: "add" }, { onSuccess: onDone });

  return (
    <div className="pt-4">
      <div className="grid grid-cols-3 gap-2">
        {WATER_STEPS.map((amt) => (
          <button
            key={amt}
            type="button"
            disabled={log.isPending}
            onClick={() => add(amt)}
            className="num min-h-14 rounded-2xl bg-white/[0.08] text-[17px] font-light text-white transition-transform duration-150 active:scale-[0.97] disabled:opacity-40 motion-reduce:transition-none"
          >
            +{fmt(amt)} <span className="text-[13px] text-white/55">ml</span>
          </button>
        ))}
      </div>
      <form
        className="mt-3 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (valid && !log.isPending) add(num);
        }}
      >
        <input
          inputMode="numeric"
          value={custom}
          onChange={(e) => setCustom(e.target.value)}
          placeholder="Other amount (ml)"
          aria-label="Other amount in ml"
          className="num h-12 min-w-0 flex-1 rounded-full bg-white/[0.06] px-4 text-[16px] text-white outline-none placeholder:text-white/40 focus:bg-white/[0.09]"
        />
        <button type="submit" disabled={!valid || log.isPending} className={tonalClass}>
          Add
        </button>
      </form>
      {log.isError && (
        <ErrorNote className="mt-3 justify-center">Couldn&apos;t add that. Check the connection and try again.</ErrorNote>
      )}
    </div>
  );
}
