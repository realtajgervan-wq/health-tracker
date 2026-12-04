"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import type { MacroTargets } from "@/lib/goals/types";
import type { MacroTotals } from "@/lib/rewards/criteria";
import {
  addTo,
  increaseBetween,
  pickDelta,
  readSeen,
  snapshotOf,
  writeSeen,
  type Delta,
  type SeenStorage,
} from "@/lib/home/delta";
import { useFeedback } from "@/components/motion/RewardProvider";
import type { DeltaChipData } from "./DeltaChip";

// Log feedback on Today regardless of where the logging happened (PLAN §4,
// "Delta chip regardless of where logging happened"). Two paths, one chip:
//
// 1. LAST-SEEN TOTALS. The page keeps the kcal/protein/carbs/fat it last
//    showed per date in sessionStorage. When the shown totals go UP versus
//    last-seen (e.g. back from /log, or a refetch after a log), the chip shows
//    the largest increase. The first look at a date this session only records.
// 2. FEEDBACK BUS. A {kind: "logged"} event (slice 4's log overlay) shows the
//    chip at once from the event's delta, folds that delta into last-seen and
//    briefly mutes path 1, so the refetch that follows doesn't show it twice.

/** Chip lifetime: matches the 1.2s rise-and-fade. */
const CHIP_MS = 1200;
/** After a feedback event, totals changes only update last-seen for this long. */
const MUTE_MS = 4000;

function sessionStore(): SeenStorage | null {
  try {
    return typeof window === "undefined" ? null : window.sessionStorage;
  } catch {
    return null; // blocked site data throws on access
  }
}

export function useLastSeen({
  date,
  totals,
  targets,
  loaded,
}: {
  date: string;
  totals: MacroTotals | null | undefined;
  targets: MacroTargets | null | undefined;
  /** The date's log and the goal have loaded (never compare loading zeros). */
  loaded: boolean;
}): DeltaChipData | null {
  const [chip, setChip] = useState<DeltaChipData | null>(null);
  const nextId = useRef(0);
  const mutedUntil = useRef(0);
  const snap = snapshotOf(totals);

  const show = (d: Delta | null) => {
    if (d) setChip({ id: ++nextId.current, metric: d.metric, label: d.label });
  };

  const onTotals = useEffectEvent(() => {
    const store = sessionStore();
    const prev = readSeen(store, date);
    writeSeen(store, date, snap);
    if (!prev || Date.now() < mutedUntil.current) return;
    show(pickDelta(increaseBetween(prev, snap), targets));
  });

  useEffect(() => {
    if (loaded) onTotals();
  }, [loaded, date, snap.kcal, snap.protein, snap.carbs, snap.fat]);

  useFeedback((event) => {
    if (event.kind !== "logged" || event.date !== date) return;
    mutedUntil.current = Date.now() + MUTE_MS;
    const store = sessionStore();
    const prev = readSeen(store, date);
    if (prev) writeSeen(store, date, addTo(prev, event.delta));
    show(pickDelta(event.delta, targets));
  });

  // Unmount the chip once its animation is over.
  useEffect(() => {
    if (!chip) return;
    const t = setTimeout(() => setChip(null), CHIP_MS + 80);
    return () => clearTimeout(t);
  }, [chip]);

  return chip;
}
