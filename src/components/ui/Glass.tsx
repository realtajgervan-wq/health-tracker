import type { ComponentPropsWithoutRef, ElementType } from "react";

// Glass surfaces (DESIGN-v2 §Shape, space, depth). GlassCard is the default
// container for feed content: fake glass (lit gradient fill, gradient border,
// top highlight, accent under-glow) with no backdrop-filter. `blur` opts into
// real backdrop blur, reserved for surfaces over moving content (budget: 3 on
// screen). Reduced-transparency fallbacks live in globals.css.

type Padding = "none" | "md" | "lg";

const PAD: Record<Padding, string> = {
  none: "",
  md: "p-5", // 20px
  lg: "p-6", // 24px
};

type GlassOwnProps<T extends ElementType> = {
  as?: T;
  /** Real backdrop blur (glass-blur). Use sparingly. */
  blur?: boolean;
  padding?: Padding;
  className?: string;
};

type GlassProps<T extends ElementType> = GlassOwnProps<T> &
  Omit<ComponentPropsWithoutRef<T>, keyof GlassOwnProps<T>>;

/** Rounded 24px glass card. Renders a <div> unless `as` says otherwise. */
export function GlassCard<T extends ElementType = "div">({
  as,
  blur = false,
  padding = "md",
  className = "",
  ...rest
}: GlassProps<T>) {
  const Tag: ElementType = as ?? "div";
  return (
    <Tag
      className={`${blur ? "glass-blur" : "glass"} ${PAD[padding]} ${className}`}
      {...rest}
    />
  );
}

/** Fully rounded glass pill for compact readouts and chips. */
export function GlassPill<T extends ElementType = "span">({
  as,
  blur = false,
  className = "",
  ...rest
}: Omit<GlassOwnProps<T>, "padding"> &
  Omit<ComponentPropsWithoutRef<T>, keyof GlassOwnProps<T>>) {
  const Tag: ElementType = as ?? "span";
  return (
    <Tag
      className={`${blur ? "glass-blur" : "glass"} inline-flex items-center gap-2 px-4 py-2 [--glass-radius:9999px] ${className}`}
      {...rest}
    />
  );
}
