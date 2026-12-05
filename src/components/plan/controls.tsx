"use client";

// Tap-first inputs for the onboarding: a big number stepper (− / +, hold to
// repeat, or tap the number to type), large choice rows and chips. Every
// target is at least 44px; the number field uses 16px+ text so iOS Safari
// never zooms.

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Minus, Plus } from "lucide-react";
import { fmt } from "@/components/log/format";
import o from "./onboarding.module.css";
import p from "./plan.module.css";

const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));

export function Stepper({
  value,
  onChange,
  min,
  max,
  step,
  unit,
  label,
  decimals = 0,
  size = "lg",
}: {
  value: number;
  onChange: (v: number) => void;
  min: number;
  max: number;
  step: number;
  unit?: string;
  label: string;
  decimals?: number;
  size?: "lg" | "md" | "sm";
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const latest = useRef({ value, onChange });
  useEffect(() => {
    latest.current = { value, onChange };
  });
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const repeated = useRef(false);

  const roundTo = (n: number) => Math.round(n / step) * step;
  const bump = (dir: 1 | -1) => {
    const { value: v, onChange: set } = latest.current;
    set(clamp(Number(roundTo(v + dir * step).toFixed(4)), min, max));
  };
  const stop = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  };
  const start = (dir: 1 | -1) => {
    repeated.current = false;
    stop();
    const tick = (delay: number) => {
      timer.current = setTimeout(() => {
        repeated.current = true;
        bump(dir);
        tick(Math.max(45, delay * 0.82));
      }, delay);
    };
    tick(420);
  };
  useEffect(() => stop, []);

  const shown = draft ?? fmt(value, decimals).replace(/,/g, "");
  const button = (dir: 1 | -1) => (
    <button
      type="button"
      aria-label={`${dir > 0 ? "Increase" : "Decrease"} ${label.toLowerCase()}`}
      disabled={dir > 0 ? value >= max : value <= min}
      onPointerDown={() => start(dir)}
      onPointerUp={stop}
      onPointerLeave={stop}
      onPointerCancel={stop}
      onClick={() => {
        if (repeated.current) {
          repeated.current = false;
          return;
        }
        bump(dir);
      }}
      className={o.stepBtn}
    >
      {dir > 0 ? <Plus aria-hidden size={22} strokeWidth={1.75} /> : <Minus aria-hidden size={22} strokeWidth={1.75} />}
    </button>
  );

  return (
    <div className={`${o.stepper} ${size === "md" ? o.stepperMd : size === "sm" ? o.stepperSm : ""}`}>
      {button(-1)}
      <label className={`flex min-w-0 flex-1 items-baseline justify-center ${size === "sm" ? "gap-1" : "gap-2"}`}>
        <input
          type="text"
          inputMode={decimals ? "decimal" : "numeric"}
          aria-label={label}
          value={shown}
          onFocus={(e) => e.currentTarget.select()}
          onChange={(e) => {
            const t = e.target.value.replace(/[^\d.]/g, "");
            setDraft(t);
            const n = Number(t);
            if (t !== "" && Number.isFinite(n) && n >= min && n <= max) onChange(n);
          }}
          onBlur={() => setDraft(null)}
          className={`num ${o.stepValue}`}
          style={{ width: `${Math.max(2, shown.length) + 0.6}ch` }}
        />
        {unit && <span className={`${size === "sm" ? "text-[14px]" : "text-[16px]"} text-white/60`}>{unit}</span>}
      </label>
      {button(1)}
    </div>
  );
}

export function ChoiceList<T extends string>({
  label,
  value,
  options,
  onChange,
  disabled,
}: {
  label: string;
  value: T | null;
  options: ReadonlyArray<{ id: T; title: string; detail?: string; icon?: ReactNode }>;
  onChange: (v: T) => void;
  disabled?: (id: T) => boolean;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-col gap-2">
      {options.map((opt) => (
        <button
          key={opt.id}
          type="button"
          role="radio"
          aria-checked={value === opt.id}
          disabled={disabled?.(opt.id)}
          onClick={() => onChange(opt.id)}
          className={`${p.choice} ${o.choice}`}
        >
          <span className="flex items-center gap-3">
            {opt.icon && <span aria-hidden className="grid h-8 w-8 place-items-center text-white/80">{opt.icon}</span>}
            <span className="flex flex-col">
              <span className="text-[17px] text-white">{opt.title}</span>
              {opt.detail && <span className="text-[13px] text-white/55">{opt.detail}</span>}
            </span>
          </span>
        </button>
      ))}
    </div>
  );
}

export function Chips<T extends string | number>({
  label,
  value,
  options,
  onChange,
  big = false,
}: {
  label: string;
  value: T | null;
  options: ReadonlyArray<readonly [T, string]>;
  onChange: (v: T) => void;
  big?: boolean;
}) {
  return (
    <div role="radiogroup" aria-label={label} className={p.chips}>
      {options.map(([id, text]) => (
        <button
          key={String(id)}
          type="button"
          role="radio"
          aria-checked={value === id}
          onClick={() => onChange(id)}
          className={`${p.chip} ${big ? o.chipBig : ""}`}
        >
          {text}
        </button>
      ))}
    </div>
  );
}
