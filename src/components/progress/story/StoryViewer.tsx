"use client";

// Full-screen story viewer for the Weekly Wrapped (DESIGN-v2 §Reward moments
// item 5). Presentation only: it knows nothing about the week's data.
//
// - Portalled to document.body at z-50 (above the tab bar), so no ancestor
//   transform can trap its fixed positioning. Safe-area padded.
// - Segmented progress bars on top. No auto-advance: the user sets the pace.
// - Tap the right two thirds to go forward, the left third to go back; or
//   swipe horizontally (40px). Taps on buttons inside a slide never navigate.
// - ArrowLeft / ArrowRight / Escape, listened for on the document so they
//   work wherever focus is. Tab is always handled here (focus cycles inside
//   the dialog, never leaks to the page behind it), and focus returns to
//   whatever opened the story.
// - Reduced motion: no slide or field transitions (count-ups snap in their
//   own hook).

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { useReducedMotion } from "@/components/motion/useReducedMotion";
import { resolveGesture, step, type StoryMove } from "./storyNav";
import s from "./story.module.css";

export interface StorySlide {
  key: string;
  /** Short name for assistive tech ("Wins"). */
  name: string;
  /** Field hue as an "r g b" triplet; `hue2` tints the lower corner. */
  hue: string;
  hue2?: string;
  body: ReactNode;
}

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
  "glass grid h-11 w-11 place-items-center text-text transition-opacity duration-[var(--dur-micro)] [--glass-radius:9999px] aria-disabled:cursor-default aria-disabled:opacity-0 aria-disabled:focus-visible:opacity-40";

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
}: {
  title: string;
  slides: StorySlide[];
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

  const count = slides.length;
  const current = Math.min(index, Math.max(0, count - 1));

  const go = useCallback(
    (move: StoryMove) => {
      if (!move) return;
      setDir(move);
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
    // Keep receiving the gesture even if the pointer leaves the stage, so a
    // swipe released outside it still resolves (and never sticks mid-drag).
    e.currentTarget.setPointerCapture(e.pointerId);
  }

  function onPointerMove(e: PointerEvent<HTMLDivElement>) {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    const dx = e.clientX - d.x0;
    const dy = e.clientY - d.y0;
    if (!d.horizontal && Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(dy)) d.horizontal = true;
    if (d.horizontal) setOffset(dx);
  }

  function onPointerUp(e: PointerEvent<HTMLDivElement>) {
    const d = drag.current;
    drag.current = null;
    setOffset(null);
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
  }

  const slide = slides[current];
  const isLast = current === count - 1;

  return createPortal(
    <div
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-label={title}
      tabIndex={-1}
      className={`${s.root} fixed inset-0 z-50 flex flex-col overflow-hidden bg-bg outline-none`}
    >
      {/* Gradient fields, one per slide, crossfading by opacity. */}
      {slides.map((sl, i) => (
        <div
          key={sl.key}
          aria-hidden
          className={s.field}
          data-active={i === current}
          style={{ "--hue": sl.hue, "--hue2": sl.hue2 ?? sl.hue } as CSSProperties}
        />
      ))}

      {/* Top: progress segments, title, close. */}
      <div className="relative z-10 px-4 pt-[calc(env(safe-area-inset-top)+12px)]">
        {count > 0 && (
          <div className="flex gap-1.5" aria-hidden>
            {slides.map((sl, i) => (
              <span key={sl.key} className={s.segment}>
                <span className={s.segmentFill} data-on={i <= current} />
              </span>
            ))}
          </div>
        )}
        <div className="mt-2 flex items-center justify-between">
          <p className="pl-1 font-mono text-label uppercase tracking-[0.08em] text-text-muted">
            {title}
          </p>
          <button
            type="button"
            onClick={onClose}
            aria-label={`Close ${title}`}
            className="-mr-1.5 grid h-11 w-11 place-items-center rounded-full text-text-muted transition-colors duration-[var(--dur-micro)] hover:text-text active:bg-white/[0.06]"
          >
            <X aria-hidden size={22} strokeWidth={1.75} />
          </button>
        </div>
      </div>

      {/* Stage: the current slide. Taps and swipes navigate. */}
      <div
        className={`${s.stage} relative z-10 min-h-0 flex-1`}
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
            className={`${s.scroller} flex h-full flex-col overflow-y-auto px-6 pb-4 pt-6 ${
              reduced ? "" : dir === "next" ? s.enterNext : s.enterPrev
            }`}
          >
            {/* Upper-middle, not dead centre: short slides sit where the
                eye lands, long ones scroll. */}
            <div className="mb-auto mt-[min(9vh,72px)] w-full">{slide.body}</div>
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
          <p className="num text-label text-text-muted" aria-live="polite">
            {current + 1} <span className="text-text-faint">of {count}</span>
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
