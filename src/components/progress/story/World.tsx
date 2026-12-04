"use client";

// The story's backdrop: the tab's own landscape (src/components/scenes), seen
// through a slow "camera". Each slide hands in a framing (a focal point and a
// zoom) and the camera glides there, so a story feels like moving through one
// place rather than flipping colour cards. A breathing drift, pointer
// parallax and drifting motes keep it alive. Transform and opacity only;
// reduced motion gets the still photo.

import { useEffect, useRef, type CSSProperties } from "react";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { SCENES, sceneFor } from "@/components/scenes/Scenery";
import { useReducedMotion } from "@/components/motion/useReducedMotion";
import s from "./story.module.css";

/** A framing on the photo: focal point (0..1) and zoom (≥ 1). */
export interface Camera {
  x: number;
  y: number;
  zoom: number;
}

export const WIDE: Camera = { x: 0.5, y: 0.45, zoom: 1.06 };

/** Framings the story moves through, in order; stories wrap around. */
export const CAMERA_PATH: readonly Camera[] = [
  { x: 0.5, y: 0.32, zoom: 1.2 },
  { x: 0.24, y: 0.42, zoom: 1.34 },
  { x: 0.74, y: 0.58, zoom: 1.28 },
  { x: 0.42, y: 0.78, zoom: 1.4 },
  { x: 0.82, y: 0.28, zoom: 1.32 },
  { x: 0.18, y: 0.66, zoom: 1.3 },
  { x: 0.6, y: 0.2, zoom: 1.36 },
];

export function cameraAt(i: number): Camera {
  return CAMERA_PATH[i % CAMERA_PATH.length];
}

/** Zoom about the centre, then shift so (x, y) moves toward the middle while
 *  the photo still covers every edge. */
function cameraTransform(c: Camera): string {
  const k = c.zoom - 1;
  return `translate3d(${(0.5 - c.x) * k * 100}%, ${(0.5 - c.y) * k * 100}%, 0) scale(${c.zoom})`;
}

function hash(i: number, k: number): number {
  const v = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453;
  return v - Math.floor(v);
}

const MOTES = 16;

export function World({ camera = WIDE }: { camera?: Camera }) {
  const pathname = usePathname();
  const scene = SCENES[sceneFor(pathname) ?? "mountain"];
  const reduced = useReducedMotion();
  const parallaxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (reduced) return;
    let raf = 0;
    function onMove(e: PointerEvent) {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const el = parallaxRef.current;
        if (!el) return;
        el.style.setProperty("--px", String((e.clientX / window.innerWidth - 0.5) * 2));
        el.style.setProperty("--py", String((e.clientY / window.innerHeight - 0.5) * 2));
      });
    }
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("pointermove", onMove);
    };
  }, [reduced]);

  return (
    <div aria-hidden className={s.world}>
      <div ref={parallaxRef} className={s.parallax}>
        <div className={s.camera} style={{ transform: cameraTransform(camera) }}>
          <div className={s.drift}>
            <Image
              src={scene}
              alt=""
              fill
              sizes="100vw"
              quality={80}
              placeholder="blur"
              className={s.worldPhoto}
            />
          </div>
        </div>
      </div>
      <span className={s.dim} />
      <span className={s.vignette} />
      <div className={s.motes}>
        {Array.from({ length: MOTES }, (_, i) => (
          <span
            key={i}
            className={s.mote}
            style={
              {
                left: `${hash(i, 1) * 100}%`,
                "--s": `${2 + Math.round(hash(i, 2) * 3)}px`,
                "--o": (0.25 + hash(i, 3) * 0.45).toFixed(2),
                "--dur": `${14 + Math.round(hash(i, 4) * 12)}s`,
                "--delay": `${-Math.round(hash(i, 5) * 20)}s`,
                "--sway": `${Math.round((hash(i, 6) - 0.5) * 60)}px`,
              } as CSSProperties
            }
          />
        ))}
      </div>
    </div>
  );
}
