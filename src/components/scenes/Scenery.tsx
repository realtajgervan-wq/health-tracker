"use client";

import { useState } from "react";
import Image, { type StaticImageData } from "next/image";
import { usePathname } from "next/navigation";
import mountain from "./photos/mountain.jpg";
import river from "./photos/river.jpg";
import forest from "./photos/forest.jpg";
import ocean from "./photos/ocean.jpg";
import s from "./scenery.module.css";

// The app's backdrop: one real landscape photo per tab, fixed behind
// everything (photos/SOURCES.md). Switching tabs crossfades to the next
// scene; scrims over the photo keep the header readable at the top and the
// lists and tab bar calm at the bottom. Routes that aren't a tab (Log)
// keep the scene they were opened from.

export type SceneKey = "mountain" | "river" | "forest" | "ocean";

export const SCENES: Record<SceneKey, StaticImageData> = { mountain, river, forest, ocean };

/** Tab → scene. Matches TabBar's routes. */
export function sceneFor(pathname: string): SceneKey | null {
  if (pathname === "/") return "mountain";
  if (pathname.startsWith("/progress")) return "river";
  if (pathname.startsWith("/biometrics")) return "forest";
  if (pathname.startsWith("/goals")) return "ocean";
  return null;
}

export function Scenery() {
  const pathname = usePathname();
  const [last, setLast] = useState<SceneKey>(() => sceneFor(pathname) ?? "mountain");
  // Scenes already shown stay mounted, so going back is instant and the
  // crossfade has both images ready.
  const [seen, setSeen] = useState<SceneKey[]>(() => [last]);
  const active = sceneFor(pathname) ?? last;
  if (active !== last) setLast(active);
  if (!seen.includes(active)) setSeen([...seen, active]);

  return (
    <div aria-hidden className={s.scenery} data-scene={active}>
      {seen.map((key) => (
        <Image
          key={key}
          src={SCENES[key]}
          alt=""
          fill
          sizes="100vw"
          quality={75}
          placeholder="blur"
          loading="eager"
          fetchPriority={key === active ? "high" : "auto"}
          className={s.photo}
          data-on={key === active}
        />
      ))}
      <span className={s.top} />
      <span className={s.floor} />
      <span className={s.scroll} />
      <span className={s.grain} />
    </div>
  );
}
