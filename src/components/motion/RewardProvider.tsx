"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useEffectEvent,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { todayLocal } from "@/lib/date";
import {
  celebrationKey,
  ledger,
  type CelebrationType,
  type Ledger,
} from "@/lib/rewards/ledger";
import { isSoundOn, primeAudio } from "./sound";

// The reward layer (DESIGN-v2 §Reward moments, PLAN §4), two channels:
//
// - FEEDBACK: quiet, immediate, never queued. emitFeedback() calls every
//   useFeedback() listener synchronously (delta chips, count-ups, ticks).
// - CELEBRATIONS: earned milestones. celebrate() is a no-op if the (date, type)
//   key already fired; otherwise the key is written to the ledger AT ENQUEUE
//   (so a reload mid-moment can't replay it) and the moment joins a FIFO queue.
//   One plays at a time, each capped at 2s, and the layer never blocks taps.
//   Components render their own part of a moment via useActiveCelebration().

export type FeedbackMacro = "kcal" | "protein" | "carbs" | "fat";

export type FeedbackEvent = {
  kind: "logged";
  date: string;
  delta: Partial<Record<FeedbackMacro, number>>;
};

export type FeedbackListener = (event: FeedbackEvent) => void;

export interface CelebrationRequest {
  type: CelebrationType;
  /** The day the moment happens. Must be today; anything else is ignored. */
  date: string;
  /** The day the moment is KEYED by, when it differs from `date`. Week moments
   *  key by the week's Monday ("2026-11-30:week-complete") while firing today,
   *  so pass keyDate: monday, date: today. Defaults to `date`. */
  keyDate?: string;
  /** Announced via aria-live, e.g. "Day locked. Protein 168 g, calories on target." */
  message: string;
  /** Explicit ledger key. Defaults to celebrationKey(keyDate ?? date, type). */
  key?: string;
  /** Optional overlay drawn by CelebrationLayer. Under reduced motion it must
   *  return a static final state (or null). */
  render?: (opts: { reducedMotion: boolean }) => ReactNode;
  /** Total time on screen including exit; clamped to CELEBRATION_MAX_MS. */
  durationMs?: number;
}

export interface ActiveCelebration extends CelebrationRequest {
  key: string;
  /** Unique per play, handy as a React key to restart CSS animations. */
  id: number;
}

/** --dur-moment (1600ms) plus exit. */
export const CELEBRATION_MAX_MS = 2000;
/** Breath between queued moments so screen readers hear each message. */
const GAP_MS = 150;

interface RewardApi {
  emitFeedback: (event: FeedbackEvent) => void;
  subscribeFeedback: (listener: FeedbackListener) => () => void;
  /** Returns true if the moment was enqueued, false if skipped. */
  celebrate: (request: CelebrationRequest) => boolean;
}

/**
 * Gatekeeper for celebrate(), pure so it can be unit-tested: returns the
 * resolved key if the moment should play (and marks it fired), else null.
 */
export function admitCelebration(
  request: CelebrationRequest,
  today: string,
  fired: Ledger,
): string | null {
  // Moments only ever fire for today; past days show static state.
  if (request.date !== today) return null;
  const key = request.key ?? celebrationKey(request.keyDate ?? request.date, request.type);
  if (fired.hasFired(key)) return null;
  fired.markFired(key); // at enqueue, so a reload mid-moment can't replay it
  return key;
}

const ApiContext = createContext<RewardApi | null>(null);
const ActiveContext = createContext<ActiveCelebration | null>(null);

export function RewardProvider({ children }: { children: ReactNode }) {
  const listeners = useRef(new Set<FeedbackListener>());
  const queue = useRef<ActiveCelebration[]>([]);
  const playing = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const nextId = useRef(0);
  const [active, setActive] = useState<ActiveCelebration | null>(null);

  const playNext = useCallback(function next() {
    const item = queue.current.shift();
    if (!item) {
      playing.current = false;
      setActive(null);
      return;
    }
    playing.current = true;
    setActive(item);
    const ms = Math.min(item.durationMs ?? CELEBRATION_MAX_MS, CELEBRATION_MAX_MS);
    timer.current = setTimeout(() => {
      setActive(null);
      timer.current = setTimeout(next, GAP_MS);
    }, ms);
  }, []);

  const api = useMemo<RewardApi>(
    () => ({
      emitFeedback(event) {
        for (const listener of listeners.current) listener(event);
      },
      subscribeFeedback(listener) {
        listeners.current.add(listener);
        return () => void listeners.current.delete(listener);
      },
      celebrate(request) {
        const key = admitCelebration(request, todayLocal(), ledger);
        if (key === null) return false;
        queue.current.push({ ...request, key, id: ++nextId.current });
        if (!playing.current) playNext();
        return true;
      },
    }),
    [playNext],
  );

  // Housekeeping once per app load: forget moments older than 21 days.
  useEffect(() => {
    ledger.prune(todayLocal());
  }, []);

  // Browsers only allow audio after a gesture: prime on taps (only if sound is
  // on) until the context is running, then stop listening. WebKit may not count
  // pointerdown as user activation, so click and touchend try too.
  useEffect(() => {
    const events = ["pointerdown", "touchend", "click"] as const;
    const stop = () => {
      for (const e of events) window.removeEventListener(e, onGesture, true);
    };
    const onGesture = () => {
      if (isSoundOn() && primeAudio()) stop();
    };
    for (const e of events) window.addEventListener(e, onGesture, { capture: true, passive: true });
    return stop;
  }, []);

  useEffect(() => () => clearTimeout(timer.current), []);

  return (
    <ApiContext.Provider value={api}>
      <ActiveContext.Provider value={active}>{children}</ActiveContext.Provider>
    </ApiContext.Provider>
  );
}

function useApi(): RewardApi {
  const api = useContext(ApiContext);
  if (!api) throw new Error("Reward hooks must be used inside <RewardProvider>");
  return api;
}

/** Stable { emitFeedback, celebrate } for components that trigger rewards. */
export function useRewards(): Pick<RewardApi, "emitFeedback" | "celebrate"> {
  const { emitFeedback, celebrate } = useApi();
  return useMemo(() => ({ emitFeedback, celebrate }), [emitFeedback, celebrate]);
}

/** Listen to quiet feedback events. The latest listener is always called;
 *  no need to memoize it. */
export function useFeedback(listener: FeedbackListener): void {
  const { subscribeFeedback } = useApi();
  const onEvent = useEffectEvent(listener);
  useEffect(() => subscribeFeedback((e) => onEvent(e)), [subscribeFeedback]);
}

/** The celebration playing right now (null between moments). */
export function useActiveCelebration(): ActiveCelebration | null {
  return useContext(ActiveContext);
}
