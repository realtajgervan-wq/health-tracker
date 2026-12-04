"use client";

import type { ReactNode } from "react";
import { CircleAlert } from "lucide-react";

// Shared form vocabulary for Settings and Body (DESIGN-v2, restyled after
// design-refs/ANALYSIS.md): section headers, quiet sans field labels, inset
// fields, glass segmented pills and the error note. One typeface, no
// uppercase, no glow. Every control is at least 44px tall; keyboard focus uses the global
// :focus-visible ring (outlines follow each element's own radius).

/** Lucide stroke width used across the app (matches the tab bar). */
export const ICON_STROKE = 1.75;

/** Inset text field. 16px text so iOS Safari doesn't zoom on focus; number
 *  steppers hidden (they're tiny, sub-44px targets). No width: callers set it. */
export const fieldClass =
  "h-11 min-w-0 rounded-control [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none bg-white/[0.04] px-3.5 num text-[1rem] text-text shadow-[inset_0_0_0_1px_rgb(255_255_255/0.08),inset_0_1px_2px_rgb(0_0_0/0.3)] transition-shadow duration-[var(--dur-micro)] ease-out placeholder:text-text-muted focus:shadow-[inset_0_0_0_1px_rgb(255_255_255/0.32),inset_0_1px_2px_rgb(0_0_0/0.3)]";

/** The main action next to a field (Log, Suggest, Use these): a soft white
 *  pill, like the references' "Learn more". No tint, no glow. */
export const tonalClass =
  "inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-full bg-white/[0.14] px-5 text-sm font-medium text-white transition-[transform,background-color,opacity] duration-[var(--dur-micro)] ease-out hover:bg-white/[0.2] active:scale-[0.97] disabled:opacity-40 disabled:active:scale-100";

/** Neutral raised action (Add photo, Cancel, Delete). */
export const quietClass =
  "inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-full bg-white/[0.06] px-5 text-sm font-medium text-white/85 transition-[transform,background-color,opacity] duration-[var(--dur-micro)] ease-out hover:bg-white/[0.1] active:scale-[0.97] disabled:opacity-40 disabled:active:scale-100";

/** Quiet label for units and field names ("kg", "Age"): sans, sentence case. */
export function FieldLabel({
  children,
  className = "",
  as: Tag = "span",
}: {
  children: ReactNode;
  className?: string;
  as?: "span" | "p";
}) {
  return (
    <Tag
      className={`text-[13px] leading-tight text-white/55 ${className}`}
    >
      {children}
    </Tag>
  );
}

/** Section title row: calm sans title, optional quiet meta on the right. */
export function CardHeader({
  id,
  title,
  icon,
  meta,
  right,
}: {
  id?: string;
  title: string;
  icon?: ReactNode;
  meta?: ReactNode;
  right?: ReactNode;
}) {
  return (
    <div className="flex min-h-6 items-center justify-between gap-3">
      <h2 id={id} className="flex items-center gap-2 text-[17px] font-medium tracking-[-0.01em] text-white">
        {icon && (
          <span aria-hidden className="grid h-6 w-6 place-items-center text-text-muted">
            {icon}
          </span>
        )}
        {title}
      </h2>
      {right ?? (meta != null && <FieldLabel className="text-white/45">{meta}</FieldLabel>)}
    </div>
  );
}

/** Body copy under a card title. */
export function CardNote({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <p className={`text-[13px] leading-relaxed text-white/55 ${className}`}>{children}</p>;
}

/** Errors never rely on color alone: icon + words. */
export function ErrorNote({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <p role="alert" className={`flex items-start gap-1.5 text-label text-alert ${className}`}>
      <CircleAlert aria-hidden size={14} strokeWidth={ICON_STROKE} className="mt-px shrink-0" />
      <span>{children}</span>
    </p>
  );
}

/**
 * Glass segmented pill. `mode="radio"` for one-of-N choices (sex, units, goal
 * mode); `mode="pressed"` for view toggles (range, measurement). Each option
 * is a 44px target.
 */
export function Segmented<T extends string>({
  value,
  options,
  onChange,
  label,
  mode = "radio",
  className = "",
  optionClassName = "",
}: {
  value: T | "";
  options: ReadonlyArray<readonly [T, ReactNode]>;
  onChange: (next: T) => void;
  label: string;
  mode?: "radio" | "pressed";
  className?: string;
  optionClassName?: string;
}) {
  const radio = mode === "radio";
  return (
    <div
      role={radio ? "radiogroup" : "group"}
      aria-label={label}
      className={`glass flex gap-1 p-1 [--glass-radius:9999px] ${className}`}
    >
      {options.map(([key, text]) => {
        const on = value === key;
        return (
          <button
            key={key}
            type="button"
            {...(radio ? { role: "radio", "aria-checked": on } : { "aria-pressed": on })}
            onClick={() => onChange(key)}
            className={`min-h-11 min-w-11 flex-1 rounded-full px-3 text-[13px] font-medium transition-[background-color,color,box-shadow] duration-[var(--dur-micro)] ease-out ${
              on
                ? "bg-white/[0.09] text-text shadow-[inset_0_1px_0_rgb(255_255_255_/_0.12),0_0_0_1px_rgb(255_255_255_/_0.06)]"
                : "text-text-muted hover:text-text active:bg-white/[0.04]"
            } ${optionClassName}`}
          >
            {text}
          </button>
        );
      })}
    </div>
  );
}
