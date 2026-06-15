"use client";

// Inline "set today's value" input shared by weight / sleep / measurements.
// One number field + one action — large tap targets, single primary action
// per row (§8). Water uses its own quick-add buttons instead (it accumulates).

import { useState } from "react";
import type { BiometricValueType } from "@/lib/biometrics/types";
import { useLogBiometric } from "./hooks";

export function LogValueForm({
  type,
  date,
  unit,
  placeholder,
  cta = "Log",
  toStorage = (n) => n,
}: {
  type: BiometricValueType;
  date: string;
  unit: string;
  placeholder?: string;
  cta?: string;
  /** Map the entered (display-unit) number to the canonical stored value.
   *  Defaults to identity; weight passes lb→kg so storage stays in kg. */
  toStorage?: (entered: number) => number;
}) {
  const [value, setValue] = useState("");
  const log = useLogBiometric();

  const num = Number(value);
  const valid = value !== "" && Number.isFinite(num) && num > 0;

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!valid || log.isPending) return;
    log.mutate(
      { date, type, value: toStorage(num) },
      { onSuccess: () => setValue("") },
    );
  }

  return (
    <form onSubmit={submit} className="flex gap-2">
      <div className="relative flex-1">
        <input
          inputMode="decimal"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder={placeholder}
          aria-label={`${type} value`}
          className="h-11 w-full rounded-control border border-edge bg-base px-3 pr-10 text-sm tabular-nums text-text outline-none focus:border-accent-dim"
        />
        <span className="pointer-events-none absolute inset-y-0 right-3 grid place-items-center text-xs text-text-faint">
          {unit}
        </span>
      </div>
      <button
        type="submit"
        disabled={!valid || log.isPending}
        className="h-11 rounded-control bg-accent px-4 text-sm font-medium text-base transition-opacity disabled:opacity-30"
      >
        {log.isPending ? "…" : cta}
      </button>
    </form>
  );
}
