"use client";

import { Utensils, type LucideIcon } from "lucide-react";
import s from "./foodIcon.module.css";

// A food's icon in a thin glass circle (the Oura look: thin stroke, lit glass,
// no fill colour). Decorative: the food's name is always next to it.

export function FoodIcon({
  icon: Icon = Utensils,
  size = 36,
  kind,
  className = "",
}: {
  icon?: LucideIcon;
  size?: number;
  kind?: "quick";
  className?: string;
}) {
  return (
    <span
      aria-hidden
      data-kind={kind}
      className={`${s.circle} ${className}`}
      style={{ "--size": `${size}px` } as React.CSSProperties}
    >
      <Icon size={Math.round(size * 0.47)} strokeWidth={1.5} />
    </span>
  );
}
