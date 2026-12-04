"use client";

// Full-screen story viewer for the Weekly Wrapped and the Goals story
// (DESIGN-v2 §Reward moments item 5). Presentation only: it knows nothing
// about the data.
//
// - Portalled to document.body at z-50 (above the tab bar), so no ancestor
//   transform can trap its fixed positioning. Safe-area padded.
// - One living backdrop (./World): the tab's landscape, and each slide moves
//   the camera to a new framing. No colour per slide.
// - Segmented progress bars on top. Slides with a `duration` advance on their
//   own (the segment fills in real time); interactive slides wait for you.
//   Press and hold anywhere to pause; the pause button does the same for
//   keyboards and assistive tech. Reduced motion: never auto-advances.
// - Tap the right two thirds to go forward, the left third to go back; or
//   swipe horizontally (40px). Taps on buttons inside a slide never navigate.
// - ArrowLeft / ArrowRight / Escape, listened for on the document so they
//   work wherever focus is. Tab is always handled here (focus cycles inside
//   the dialog, never leaks to the page behind it), and focus returns to
//   whatever opened the story.
// - Reduced motion: no slide or camera transitions (count-ups snap in their
//   own hook).

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type PointerEvent,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { ChevronLeft, ChevronRight, Pause, Play, X } from "lucide-react";
import { useReducedMotion } from "@/components/motion/useReducedMotion";
import { resolveGesture, step, type StoryMove } from "./storyNav";
import { cameraAt, World, type Camera } from "./World";
import s from "./story.module.css";

export interface StorySlide {
  key: string;
  /** Short name for assistive tech ("Wins"). */
  name: string;
  /** Where the backdrop's camera frames this slide (defaults to a path). */
  camera?: Camera;
  /** Auto-advance after this many ms; omit for slides the user paces. */
  duration?: number;
  body: ReactNode;
}

/** A press this long pauses instead of tapping. */
const HOLD_MS = 240;

/** Whether the page is hidden (app backgrounded, tab switched). */
function subscribeVisibility(cb: () => void) {
  document.addEventListener("visibilitychange", cb);
  return () => document.removeEventListener("visibilitychange", cb);
}
const isHidden = () => document.visibilityState === "hidden";

const FOCUSABLE =
  'button:not([disabled]), [href], input:not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"])';

function focusables(root: HTMLElement | null): HTMLElement[] {
  return Array.from(root?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? []).filter(
    (n) => n.getClientRects().length > 0,
  );
}
const INTERACTIVE = "button, a, input, select, textarea, label, [data-story-no-tap]";

// aria-disabled (not disabled) so a focused button that runs out of slides
// keeps focus; it fades out, and shows faintly while focused.
const NAV_BUTTON =
  "grid h-11 w-11 place-items-center rounded-full bg-white/[0.1] text-white backdrop-blur-md transition-opacity duration-[var(--dur-micro)] active:bg-white/[0.18] aria-disabled:cursor-default aria-disabled:opacity-0 aria-disabled:focus-visible:opacity-40";

interface Drag {
  id: number;
  x0: number;
  y0: number;
  horizontal: boolean;
}

export function StoryViewer({
  title,
  slides,
  status,
  onClose,
  resetSignal = 0,
}: {
  title: string;
  slides: StorySlide[];
  /** Change it to start the story over from the first slide. */
  resetSignal?: number;
  /** Shown instead of slides while loading or on error. */
  status?: ReactNode;
  onClose: () => void;
}) {
  const reduced = useReducedMotion();
  const [index, setIndex] = useState(0);
  const [dir, setDir] = useState<"next" | "prev">("next");
  const dialogRef = useRef<HTMLDivElement>(null);
  const slideRef = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag | null>(null);
  const holdTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [holding, setHolding] = useState(false);
  const [userPaused, setUserPaused] = useState(false);

  const [lastReset, setLastReset] = useState(resetSignal);
  if (resetSignal !== lastReset) {
    setLastReset(resetSignal);
    setIndex(0);
    setDir("prev");
  }

  const count = slides.length;
  const current = Math.min(index, Math.max(0, count - 1));

  const go = useCallback(
    (move: StoryMove) => {
      if (!move) return;
      setDir(move);
      setUserPaused(false);
      setIndex((i) => step(Math.min(i, Math.max(0, count - 1)), move, count));
    },
    [count],
  );

  // Open: remember the trigger, focus the dialog, lock page scroll. Close:
  // restore both.
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    const root = document.documentElement;
    const prevOverflow = root.style.overflow;
    root.style.overflow = "hidden";
    dialogRef.current?.focus({ preventScroll: true });
    return () => {
      root.style.overflow = prevOverflow;
      opener?.focus?.({ preventScroll: true });
    };
  }, []);

  // A slide change can unmount the focused control (Apply, Done...). Never
  // leave focus on <body>: pull it back to the dialog.
  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.contains(document.activeElement)) {
      dialog.focus({ preventScroll: true });
    }
  }, [current]);

  // Keys on the document, so they never depend on where focus is.
  const latest = useRef({ go, onClose });
  useEffect(() => {
    latest.current = { go, onClose };
  });
  useEffect(() => {
    function onKey(e: globalThis.KeyboardEvent) {
      if (e.defaultPrevented) return;
      const dialog = dialogRef.current;
      if (e.key === "Escape") {
        e.preventDefault();
        latest.current.onClose();
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        latest.current.go("next");
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        latest.current.go("prev");
      } else if (e.key === "Tab" && dialog) {
        // Always cycle focus ourselves: WebKit otherwise tabs from the dialog
        // itself into the page behind the modal.
        e.preventDefault();
        const nodes = focusables(dialog);
        if (nodes.length === 0) {
          dialog.focus({ preventScroll: true });
          return;
        }
        const idx = nodes.indexOf(document.activeElement as HTMLElement);
        const next =
          idx === -1
            ? e.shiftKey
              ? nodes.length - 1
              : 0
            : (idx + (e.shiftKey ? -1 : 1) + nodes.length) % nodes.length;
        nodes[next].focus();
      }
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  // ---- gestures --------------------------------------------------------

  function setOffset(dx: number | null) {
    const el = slideRef.current;
    if (!el) return;
    if (dx == null || reduced) {
      el.style.transform = "";
      el.style.opacity = "";
      return;
    }
    // Rubber-band against the ends.
    const atEdge = (dx > 0 && current === 0) || (dx < 0 && current === count - 1);
    const t = atEdge ? dx * 0.2 : dx * 0.6;
    el.style.transform = `translateX(${t}px)`;
    el.style.opacity = String(1 - Math.min(Math.abs(t) / 400, 0.35));
  }

  function onPointerDown(e: PointerEvent<HTMLDivElement>) {
    if (count === 0 || !e.isPrimary) return;
    if (e.pointerType === "mouse" && e.button !== 0) return;
    if ((e.target as HTMLElement).closest(INTERACTIVE)) return;
    drag.current = { id: e.pointerId, x0: e.clientX, y0: e.clientY, horizontal: false };
    if (holdTimer.current) clearTimeout(holdTimer.current);
    holdTimer.current = setTimeout(() => setHolding(true), HOLD_MS);
    // Keep receiving the gesture even if the pointer leaves the stage, so a
    // swipe released outside it still resolves (and never sticks mid-drag).
    e.currentTarget.setPointerCapture(e.pointerId);
  }

  function onPointerMove(e: PointerEvent<HTMLDivElement>) {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    const dx = e.clientX - d.x0;
    const dy = e.clientY - d.y0;
    if (!d.horizontal && Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(dy)) {
      d.horizontal = true;
      clearHold();
    }
    if (d.horizontal) setOffset(dx);
  }

  function clearHold(): boolean {
    if (holdTimer.current) clearTimeout(holdTimer.current);
    holdTimer.current = null;
    const was = holding;
    if (was) setHolding(false);
    return was;
  }

  function onPointerUp(e: PointerEvent<HTMLDivElement>) {
    const d = drag.current;
    drag.current = null;
    setOffset(null);
    // A hold was a pause, not a tap: release resumes without navigating.
    if (clearHold()) return;
    if (!d || d.id !== e.pointerId) return;
    const rect = e.currentTarget.getBoundingClientRect();
    go(
      resolveGesture({
        dx: e.clientX - d.x0,
        dy: e.clientY - d.y0,
        x: e.clientX - rect.left,
        width: rect.width,
      }),
    );
  }

  function onPointerCancel() {
    drag.current = null;
    setOffset(null);
    clearHold();
  }

  const slide = slides[current];
  const isLast = current === count - 1;
  const timed = !!slide?.duration && !reduced && !isLast;
  // A timed slide never runs out while nobody is looking.
  const hidden = useSyncExternalStore(subscribeVisibility, isHidden, () => false);
  const paused = holding || userPaused || hidden;

  return createPortal(
    <div
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-label={title}
      tabIndex={-1}
      className={`${s.root} fixed inset-0 z-50 flex flex-col overflow-hidden bg-bg outline-none`}
    >
      <World camera={slide ? (slide.camera ?? cameraAt(current)) : undefined} />

      {/* Top: progress segments, title, close. */}
      <div className="relative z-10 px-4 pt-[calc(env(safe-area-inset-top)+12px)]">
        {count > 0 && (
          <div className="flex gap-1.5" aria-hidden>
            {slides.map((sl, i) => (
              <span key={sl.key} className={s.segment}>
                <span
                  key={i === current ? `${sl.key}-on` : sl.key}
                  className={s.segmentFill}
                  data-state={i < current || (i === current && !timed) ? "done" : i === current ? "timed" : "off"}
                  data-paused={paused}
                  style={i === current && timed ? ({ "--dur": `${slide.duration}ms` } as CSSProperties) : undefined}
                  onAnimationEnd={i === current && timed ? () => go("next") : undefined}
                />
              </span>
            ))}
          </div>
        )}
        <div className="mt-2 flex items-center justify-between">
          <p className={`${s.ink} pl-1 text-[13px] font-medium text-white/70`}>{title}</p>
          <span className="flex-1" />
          {timed && (
            <button
              type="button"
              onClick={() => setUserPaused((p) => !p)}
              aria-label={userPaused ? "Resume story" : "Pause story"}
              aria-pressed={userPaused}
              className="grid h-11 w-11 place-items-center rounded-full text-white/70 transition-colors duration-[var(--dur-micro)] hover:text-white active:bg-white/[0.08]"
            >
              {userPaused ? (
                <Play aria-hidden size={18} strokeWidth={1.75} className="fill-current" />
              ) : (
                <Pause aria-hidden size={18} strokeWidth={1.75} className="fill-current" />
              )}
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label={`Close ${title}`}
            className="-mr-1.5 grid h-11 w-11 place-items-center rounded-full text-white/70 transition-colors duration-[var(--dur-micro)] hover:text-white active:bg-white/[0.08]"
          >
            <X aria-hidden size={22} strokeWidth={1.75} />
          </button>
        </div>
      </div>

      {/* Stage: the current slide. Taps and swipes navigate. */}
      <div
        className={`${s.stage} relative z-10 min-h-0 flex-1`}
        data-holding={holding}
        onContextMenu={(e) => e.preventDefault()}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerCancel}
      >
        {count === 0 ? (
          <div className="grid h-full place-items-center px-8 text-center">{status}</div>
        ) : (
          <div
            ref={slideRef}
            key={slide.key}
            role="group"
            aria-roledescription="slide"
            aria-label={`${current + 1} of ${count}: ${slide.name}`}
            className={`${s.scroller} flex h-full flex-col overflow-y-auto px-6 pb-8 pt-6 ${
              reduced ? "" : dir === "next" ? s.enterNext : s.enterPrev
            }`}
          >
            {/* Upper-middle, not dead centre: short slides sit where the
                eye lands, long ones scroll. */}
            <div className={`${s.held} mb-auto mt-[min(5vh,40px)] w-full`}>{slide.body}</div>
          </div>
        )}
      </div>

      {/* Bottom: explicit back / next for keyboard and assistive tech. */}
      {count > 0 && (
        <div className="relative z-10 flex items-center justify-between px-4 pb-[calc(env(safe-area-inset-bottom)+16px)] pt-2">
          <button
            type="button"
            onClick={() => {
              if (current > 0) go("prev");
            }}
            aria-disabled={current === 0}
            aria-label="Previous slide"
            className={NAV_BUTTON}
          >
            <ChevronLeft aria-hidden size={20} strokeWidth={1.75} />
          </button>
          <p className={`num ${s.ink} text-[13px] text-white/60`} aria-live="polite">
            {current + 1} <span className="text-white/40">of {count}</span>
          </p>
          <button
            type="button"
            onClick={() => {
              if (!isLast) go("next");
            }}
            aria-disabled={isLast}
            aria-label="Next slide"
            className={NAV_BUTTON}
          >
            <ChevronRight aria-hidden size={20} strokeWidth={1.75} />
          </button>
        </div>
      )}
    </div>,
    document.body,
  );
}
