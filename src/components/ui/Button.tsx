"use client";

import type { ButtonHTMLAttributes } from "react";

// Shared action button in the instrument language. `primary` is the one accent
// action (solid cyan, dark text); `secondary` is a hairline surface; `ghost` is
// text-only. The Save → "Saved ✓" feedback stays in each caller (driven by its
// mutation), this just keeps the look and the active press consistent.

type Variant = "primary" | "secondary" | "ghost";

const VARIANTS: Record<Variant, string> = {
  primary: "bg-accent text-base hover:bg-accent-press disabled:hover:bg-accent",
  secondary: "border border-edge bg-surface-raised text-text hover:border-text-faint",
  ghost: "text-text-muted hover:text-text",
};

export function Button({
  variant = "primary",
  className = "",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  return (
    <button
      className={`inline-flex h-11 items-center justify-center gap-2 rounded-control px-4 text-sm font-medium transition-[transform,background-color,border-color,color] active:scale-[0.98] disabled:opacity-50 disabled:active:scale-100 ${VARIANTS[variant]} ${className}`}
      {...props}
    />
  );
}
