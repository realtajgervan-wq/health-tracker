"use client";

import {
  Apple,
  Avocado,
  Bacon,
  Banana,
  Bean,
  Beef,
  Beer,
  Blender,
  BowlChopsticks,
  CakeSlice,
  Candy,
  Carrot,
  Cheese,
  Cherry,
  ChocolateBar,
  Citrus,
  Coffee,
  Cookie,
  CookingPot,
  Croissant,
  CupSoda,
  Donut,
  Droplet,
  Drumstick,
  Egg,
  Fish,
  GlassWater,
  Grape,
  Ham,
  Hamburger,
  IceCreamCone,
  LeafyGreen,
  Martini,
  Milk,
  Nut,
  Pill,
  Pizza,
  Popcorn,
  Rocket,
  Salad,
  Sandwich,
  Shrimp,
  Soup,
  Utensils,
  Wheat,
  Wine,
  type LucideIcon,
} from "lucide-react";
import { iconKindFor, type IconInput, type IconKind } from "@/lib/food/icons";
import { Potato, RawMeat } from "./glyphs";
import s from "./foodIcon.module.css";

// A food's icon in a thin glass circle (the Oura look: thin stroke, lit glass,
// no fill colour). Decorative: the food's name is always next to it. Which
// icon comes from rules on the name and source category (lib/food/icons.ts);
// quick adds get the rocket in the accent.

export const ICONS: Record<IconKind, LucideIcon> = {
  quick: Rocket,
  chicken: Drumstick,
  "raw-meat": RawMeat,
  beef: Beef,
  pork: Ham,
  bacon: Bacon,
  fish: Fish,
  seafood: Shrimp,
  eggs: Egg,
  dairy: Milk,
  cheese: Cheese,
  rice: BowlChopsticks,
  pasta: CookingPot,
  bread: Croissant,
  sandwich: Sandwich,
  cereal: Wheat,
  fruit: Apple,
  banana: Banana,
  berries: Cherry,
  grapes: Grape,
  citrus: Citrus,
  avocado: Avocado,
  vegetables: Carrot,
  greens: LeafyGreen,
  salad: Salad,
  potato: Potato,
  beans: Bean,
  nuts: Nut,
  oil: Droplet,
  sweets: Candy,
  chocolate: ChocolateBar,
  cookie: Cookie,
  dessert: CakeSlice,
  donut: Donut,
  "ice-cream": IceCreamCone,
  snacks: Popcorn,
  "soft-drink": CupSoda,
  water: GlassWater,
  coffee: Coffee,
  wine: Wine,
  beer: Beer,
  spirits: Martini,
  shake: Blender,
  supplement: Pill,
  "fast-food": Hamburger,
  pizza: Pizza,
  soup: Soup,
  generic: Utensils,
};

export type IconFood = IconInput;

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
  const kind = food ? iconKindFor(food) : null;
  const Icon = icon ?? ICONS[kind ?? "generic"];
  return (
    <span
      aria-hidden
      data-kind={kind === "quick" ? "quick" : undefined}
      data-icon={kind ?? undefined}
      className={`${s.circle} ${className}`}
      style={{ "--size": `${size}px` } as React.CSSProperties}
    >
      <Icon size={Math.round(size * 0.47)} strokeWidth={1.5} />
    </span>
  );
}
