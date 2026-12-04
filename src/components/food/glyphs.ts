import { createLucideIcon } from "lucide-react";

// Two food glyphs lucide doesn't have, drawn on lucide's 24-unit grid with
// the same round caps and joins so they sit with the rest at any stroke.

/** A potato: lumpy oval with three eyes. */
export const Potato = createLucideIcon({
  name: "potato",
  size: 24,
  node: [
    ["path", { d: "M6.2 7.4C8 4.4 12.6 3.4 16 4.9c3.6 1.6 5.2 5.4 3.8 9.1-1.5 4-5.9 6.6-10.3 5.8C5.6 19.1 3.4 15.9 4.1 12.4c.4-1.9 1.1-3.5 2.1-5Z", key: "body" }],
    ["path", { d: "M10 9h.01", key: "e1" }],
    ["path", { d: "M15 11h.01", key: "e2" }],
    ["path", { d: "M11 15h.01", key: "e3" }],
  ],
});

/** A raw cut: a slab with a fat edge and the grain showing (cooked beef is
 *  lucide's steak-with-bone). */
export const RawMeat = createLucideIcon({
  name: "raw-meat",
  size: 24,
  node: [
    ["path", { d: "M4.5 9.5C5.5 6 9 4 13 4c4.4 0 7.5 2.6 7.5 6.3 0 3.4-2.2 5.3-5 6.6-2.4 1.1-3.6 3.1-6.6 3.1C5.6 20 3.5 17 3.5 13.6c0-1.5.3-2.8 1-4.1Z", key: "slab" }],
    ["path", { d: "M15.6 5.4c2.4 1 3.7 2.9 3.6 5.1-.1 2-1.3 3.4-3.2 4.5", key: "fat" }],
    ["path", { d: "m7.5 12.5 3.5-3.5", key: "g1" }],
    ["path", { d: "m9.5 15.5 3.5-3.5", key: "g2" }],
  ],
});
