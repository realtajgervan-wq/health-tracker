"use client";

import { Rocket, Utensils, type LucideIcon } from "lucide-react";
import type { FoodSource } from "@/lib/food/types";
import s from "./foodIcon.module.css";

// A food's icon in a thin glass circle (the Oura look: thin stroke, lit glass,
// no fill colour). Decorative: the food's name is always next to it. Quick
// adds get the rocket in the accent.

export interface IconFood {
  name: string;
  source?: FoodSource;
}

export function FoodIcon({
  food,
  icon,
  size = 36,
  className = "",
}: {
  food?: IconFood;
  /** Force a glyph (option tiles in the add sheet). */
  icon?: LucideIcon;
  size?: number;
  className?: string;
}) {
  const quick = food?.source === "quick";
  const Icon = icon ?? (quick ? Rocket : Utensils);
  return (
    <span
      aria-hidden
      data-kind={quick ? "quick" : undefined}
      className={`${s.circle} ${className}`}
      style={{ "--size": `${size}px` } as React.CSSProperties}
    >
      <Icon size={Math.round(size * 0.47)} strokeWidth={1.5} />
    </span>
  );
}
