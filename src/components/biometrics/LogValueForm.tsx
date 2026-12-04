"use client";

// Inline "set today's value" input shared by weight / sleep / measurements and
// the Today weigh-in prompt. One inset number field + one quiet accent action,
// both 44px. The button reads "Logged" after a save until the field is edited
// again: factual feedback, no judgment of the value. Water uses its own
// quick-add buttons instead (it accumulates).

import { useState } from "react";
import type { BiometricValueType } from "@/lib/biometrics/types";
import { ErrorNote, FieldLabel, fieldClass, tonalClass } from "@/components/goals/form";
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
  const [justLogged, setJustLogged] = useState(false);
  const log = useLogBiometric();

  const num = Number(value);
  const valid = value !== "" && Number.isFinite(num) && num > 0;

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!valid || log.isPending) return;
    log.mutate(
      { date, type, value: toStorage(num) },
      {
        onSuccess: () => {
          setValue("");
          setJustLogged(true);
        },
      },
    );
  }

  return (
    <form onSubmit={submit}>
      <div className="flex gap-2">
        <label className="relative min-w-0 flex-1">
          <input
            inputMode="decimal"
            value={value}
            onChange={(e) => {
              setValue(e.target.value);
              setJustLogged(false);
            }}
            placeholder={placeholder}
            aria-label={`${placeholder ?? type} (${unit})`}
            className={`${fieldClass} w-full pr-12`}
          />
          <FieldLabel className="pointer-events-none absolute inset-y-0 right-3.5 grid place-items-center">
            {unit}
          </FieldLabel>
        </label>
        <button
          type="submit"
          disabled={!valid || log.isPending}
          className={`${tonalClass} min-w-24 ${justLogged && !valid ? "disabled:opacity-100" : ""}`}
        >
          {log.isPending ? "Saving…" : justLogged && !valid ? "Logged" : cta}
        </button>
      </div>
      {log.isError && (
        <ErrorNote className="mt-2">Couldn&apos;t save that. Check the connection and try again.</ErrorNote>
      )}
    </form>
  );
}
