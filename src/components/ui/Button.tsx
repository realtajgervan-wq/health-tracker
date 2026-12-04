"use client";

import type { ButtonHTMLAttributes } from "react";

// Shared action button (DESIGN-v2). `primary` is the one accent action: solid
// accent with a soft glow; `secondary` is a quiet raised surface with a
// hairline; `ghost` is text-only. 44px minimum height, 16px radius; focus ring
// comes from the global :focus-visible. Save → "Saved" feedback stays in each
// caller (driven by its mutation); this keeps the look and press consistent.

type Variant = "primary" | "secondary" | "ghost";

const VARIANTS: Record<Variant, string> = {
  primary:
    "bg-accent text-bg shadow-[0_8px_24px_-10px_rgb(154_219_228/0.55)] hover:bg-accent-press disabled:shadow-none disabled:hover:bg-accent",
  secondary: "border border-line bg-surface-raised text-text hover:border-white/15",
  ghost: "text-text-muted hover:text-text",
};

export function Button({
  variant = "primary",
  className = "",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  return (
    <button
      className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-control px-5 text-sm font-medium transition-[transform,background-color,border-color,color,box-shadow] duration-[var(--dur-micro)] ease-out active:scale-[0.98] disabled:opacity-50 disabled:active:scale-100 ${VARIANTS[variant]} ${className}`}
      {...props}
    />
  );
}
