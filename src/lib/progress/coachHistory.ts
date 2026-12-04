// The adaptive coach's memory: every applied suggestion, kept in localStorage
// (no server storage). The next Weekly Wrapped reads it to report what the
// trend did after the change ("coaching follow-through"), so the coach
// remembers. Client only; reads are defensive.

import type { GoalMode, MacroTargets } from "@/lib/goals/types";

const KEY = "ht:coach:history";
const KEEP = 12;

export interface CoachApplied {
  /** Local day it was applied (YYYY-MM-DD). */
  date: string;
  from: MacroTargets;
  to: MacroTargets;
  mode: GoalMode;
  /** Which option was chosen. */
  option: "gentle" | "suggested";
}

export function readCoachHistory(): CoachApplied[] {
  try {
    const raw = typeof localStorage === "undefined" ? null : localStorage.getItem(KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? (parsed as CoachApplied[]).filter((e) => typeof e?.date === "string") : [];
  } catch {
    return [];
  }
}

export function recordCoachApplied(entry: CoachApplied): void {
  try {
    const next = [...readCoachHistory(), entry].sort((a, b) => a.date.localeCompare(b.date)).slice(-KEEP);
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // Private mode / quota: the follow-through moment simply won't appear.
  }
}
