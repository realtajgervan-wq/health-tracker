// The goals journey (Goals tab): how far you've come since you started, and
// whether the weight trend is on pace for the target you set. Pure, derived
// entirely from the all-time aggregate (src/lib/progress) plus the goal row;
// nothing new is stored.
//
// Guardrails (DESIGN-v2 §Guardrails):
//   - Weight is neutral. Progress is measured toward the user's OWN target in
//     either direction; copy states facts ("About on plan"), never praise.
//   - No shame states. A trend moving away from the target is said plainly
//     and calmly; there is no "behind", "falling short" or warning colour.
//   - Milestones count showing up (days logged, streaks, days locked), never
//     restriction.

import { addDays } from "@/lib/date";
import { dayNumber, linregNetChange } from "@/lib/progress/aggregate";
import {
  DEFAULT_BULK_PCT_PER_WEEK,
  DEFAULT_CUT_PCT_PER_WEEK,
  MIN_WEIGH_INS,
  MIN_WEIGHT_SPAN_DAYS,
} from "@/lib/progress/coach";
import { KG_PER_LB } from "@/lib/weight";
import type { GoalMode } from "@/lib/goals/types";
import type { DayMetric, SeriesPoint, WeekAggregate } from "@/lib/progress/types";

/** The pace window: the last four weeks of weigh-ins. */
export const PACE_WINDOW_DAYS = 28;
/** Under this many kg/week either way, the trend reads as holding steady. */
export const STEADY_KG_PER_WEEK = 0.05;
/** Within this band of the planned rate counts as "about on plan". */
export const ON_PLAN_BAND = { min: 0.75, max: 1.35 } as const;
/** Projections further out than this aren't shown (too speculative). */
export const MAX_PROJECTION_DAYS = 730;
/** Then-vs-now compares the first and last 4 weeks, given 8+ weeks of history. */
export const COMPARE_WINDOW_DAYS = 28;
export const MIN_COMPARE_LOGGED_DAYS = 8;

export interface JourneyGoal {
  weightTargetKg: number | null | undefined;
  mode: GoalMode;
  targetRate: number | null | undefined;
}

export type PaceStatus =
  | "on_plan" // moving toward the target at about the planned rate
  | "slower" // toward the target, slower than planned
  | "faster" // toward the target, faster than planned
  | "toward" // toward the target (maintain mode: no planned rate)
  | "steady" // holding about level
  | "away"; // trending away from the target lately

export interface Pace {
  /** Signed weekly change from the 28-day fit (kg/week). */
  kgPerWeek: number;
  /** Planned speed toward the target (kg/week, positive); null in maintain. */
  planKgPerWeek: number | null;
  status: PaceStatus;
}

export interface WeightJourney {
  startKg: number;
  nowKg: number;
  goalKg: number;
  /** Distance covered toward the goal (kg, ≥ 0). */
  coveredKg: number;
  /** Distance from start to goal (kg, > 0). */
  totalKg: number;
  /** coveredKg ÷ totalKg, clamped 0..1. */
  fraction: number;
  /** Which way the goal lies from the start. */
  direction: "down" | "up";
  reached: boolean;
  /** null until there are enough recent weigh-ins for a trend. */
  pace: Pace | null;
  /** When the current pace would reach the goal (YYYY-MM-DD), if it would. */
  projectedOn: string | null;
}

export interface Milestone {
  id: string;
  label: string;
  /** The day it was reached; null for ones without a single day (weight). */
  date: string | null;
}

export interface NextMilestone {
  label: string;
  /** "3 more days logged". */
  remaining: string;
  /** 0..1 progress toward it. */
  fraction: number;
}

export interface ThenNow {
  /** Share of logged days that met protein: first 4 weeks vs last 4 (0..1). */
  protein: { then: number; now: number } | null;
  /** Average micronutrient completeness: first 4 weeks vs last 4 (0..1). */
  micros: { then: number; now: number } | null;
}

export interface Journey {
  /** First logged day, or null when nothing has been logged yet. */
  startedOn: string | null;
  /** Day N of the journey, counting the start day as day 1. */
  dayNumber: number;
  daysLogged: number;
  currentStreak: number;
  longestStreak: number;
  /** Days where protein was met and calories landed within ±10%. */
  daysLocked: number;
  weight: WeightJourney | null;
  thenNow: ThenNow | null;
  milestones: Milestone[];
  next: NextMilestone | null;
}

const isLocked = (d: DayMetric) => d.hitProtein === true && d.hitCalories === true;

function daysBetween(from: string, to: string): number {
  return dayNumber(to) - dayNumber(from);
}

/** The planned speed toward the target, kg/week (same units as the coach). */
export function planKgPerWeek(goal: JourneyGoal, nowKg: number): number | null {
  const rate = goal.targetRate && goal.targetRate > 0 ? goal.targetRate : null;
  if (goal.mode === "cut") return nowKg * ((rate ?? DEFAULT_CUT_PCT_PER_WEEK) / 100);
  if (goal.mode === "lean_bulk") {
    // A requested lean-bulk rate is lb/week; the default is %/week.
    return rate !== null ? rate * KG_PER_LB : nowKg * (DEFAULT_BULK_PCT_PER_WEEK / 100);
  }
  return null;
}

/** Weekly trend from the last 28 days of raw weigh-ins; null when sparse. */
export function recentPace(raw: SeriesPoint[], today: string): number | null {
  const from = addDays(today, -(PACE_WINDOW_DAYS - 1));
  const recent = raw.filter((p) => p.date >= from && p.date <= today);
  if (recent.length < MIN_WEIGH_INS) return null;
  const span = daysBetween(recent[0].date, recent[recent.length - 1].date);
  if (span < MIN_WEIGHT_SPAN_DAYS) return null;
  const net = linregNetChange(recent);
  return net === null ? null : (net / span) * 7;
}

/** Classify a weekly trend against the direction of travel (sign: −1 = the
 *  goal is lower, +1 = higher) and the planned speed (null = no plan). */
export function paceStatus(kgPerWeek: number, sign: -1 | 1, plan: number | null): PaceStatus {
  const toward = kgPerWeek * sign;
  if (Math.abs(kgPerWeek) < STEADY_KG_PER_WEEK) return "steady";
  if (toward < 0) return "away";
  if (plan === null || plan <= 0) return "toward";
  if (toward < plan * ON_PLAN_BAND.min) return "slower";
  if (toward > plan * ON_PLAN_BAND.max) return "faster";
  return "on_plan";
}

export function weightJourney(
  agg: WeekAggregate,
  goal: JourneyGoal,
  today: string,
): WeightJourney | null {
  const goalKg = goal.weightTargetKg;
  const line = agg.weight.smoothed;
  if (goalKg == null || line.length === 0) return null;

  const startKg = line[0].value;
  const nowKg = line[line.length - 1].value;
  const direction = goalKg <= startKg ? "down" : "up";
  const sign = direction === "down" ? -1 : 1;
  const totalKg = Math.abs(goalKg - startKg);
  const coveredKg = Math.max((nowKg - startKg) * sign, 0);
  const reached = totalKg === 0 || (goalKg - nowKg) * sign <= 0;
  const fraction = totalKg === 0 ? 1 : Math.min(coveredKg / totalKg, 1);

  const kgPerWeek = recentPace(agg.weight.raw, today);
  let pace: Pace | null = null;
  let projectedOn: string | null = null;

  if (kgPerWeek !== null && !reached) {
    const plan = planKgPerWeek(goal, nowKg);
    const toward = kgPerWeek * sign; // > 0 = moving toward the goal
    pace = { kgPerWeek, planKgPerWeek: plan, status: paceStatus(kgPerWeek, sign, plan) };

    if (toward >= STEADY_KG_PER_WEEK) {
      const days = Math.ceil((Math.abs(goalKg - nowKg) / toward) * 7);
      if (days <= MAX_PROJECTION_DAYS) projectedOn = addDays(today, days);
    }
  }

  return { startKg, nowKg, goalKg, coveredKg, totalKg, fraction, direction, reached, pace, projectedOn };
}

function share(days: DayMetric[], pick: (d: DayMetric) => number | null): number | null {
  const values = days.map(pick).filter((v): v is number => v !== null);
  if (values.length < MIN_COMPARE_LOGGED_DAYS) return null;
  return values.reduce((s, v) => s + v, 0) / values.length;
}

/** First 4 logged weeks vs the last 4, once there are 8+ weeks of history. */
export function thenNow(perDay: DayMetric[], startedOn: string, today: string): ThenNow | null {
  if (daysBetween(startedOn, today) + 1 < COMPARE_WINDOW_DAYS * 2) return null;
  const thenEnd = addDays(startedOn, COMPARE_WINDOW_DAYS - 1);
  const nowStart = addDays(today, -(COMPARE_WINDOW_DAYS - 1));
  const early = perDay.filter((d) => d.date <= thenEnd);
  const late = perDay.filter((d) => d.date >= nowStart);

  const protein = (days: DayMetric[]) =>
    share(days, (d) => (d.hitProtein === null ? null : d.hitProtein ? 1 : 0));
  const micros = (days: DayMetric[]) => share(days, (d) => d.completeness);

  const p0 = protein(early);
  const p1 = protein(late);
  const m0 = micros(early);
  const m1 = micros(late);
  const out: ThenNow = {
    protein: p0 !== null && p1 !== null ? { then: p0, now: p1 } : null,
    micros: m0 !== null && m1 !== null ? { then: m0, now: m1 } : null,
  };
  return out.protein || out.micros ? out : null;
}

const LOGGED_STEPS = [7, 30, 100, 365] as const;
const STREAK_STEPS = [7, 30] as const;

/** The date a streak of `length` logged days in a row was first completed. */
function firstStreakDate(dates: string[], length: number): string | null {
  let run = 0;
  for (let i = 0; i < dates.length; i++) {
    run = i > 0 && daysBetween(dates[i - 1], dates[i]) === 1 ? run + 1 : 1;
    if (run >= length) return dates[i];
  }
  return null;
}

export function milestones(perDay: DayMetric[], weight: WeightJourney | null): Milestone[] {
  const dates = perDay.map((d) => d.date);
  const out: Milestone[] = [];
  if (dates.length > 0) out.push({ id: "start", label: "First day logged", date: dates[0] });
  const firstLock = perDay.find(isLocked);
  if (firstLock) out.push({ id: "lock-1", label: "First day locked", date: firstLock.date });
  for (const n of LOGGED_STEPS) {
    if (dates.length >= n) out.push({ id: `logged-${n}`, label: `${n} days logged`, date: dates[n - 1] });
  }
  for (const n of STREAK_STEPS) {
    const date = firstStreakDate(dates, n);
    if (date) out.push({ id: `streak-${n}`, label: `${n}-day streak`, date });
  }
  const dated = out.sort((a, b) => (a.date ?? "").localeCompare(b.date ?? ""));
  if (weight && weight.totalKg > 0) {
    if (weight.fraction >= 0.5) dated.push({ id: "weight-half", label: "Halfway to your target weight", date: null });
    if (weight.reached) dated.push({ id: "weight-goal", label: "Target weight reached", date: null });
  }
  return dated;
}

/** The closest milestone not reached yet (showing up only). */
export function nextMilestone(daysLogged: number, longestStreak: number, currentStreak: number): NextMilestone | null {
  const candidates: NextMilestone[] = [];
  const logged = LOGGED_STEPS.find((n) => daysLogged < n);
  if (logged !== undefined) {
    const left = logged - daysLogged;
    candidates.push({
      label: `${logged} days logged`,
      remaining: `${left} more ${left === 1 ? "day" : "days"} logged`,
      fraction: daysLogged / logged,
    });
  }
  const streak = STREAK_STEPS.find((n) => longestStreak < n);
  if (streak !== undefined) {
    const left = streak - currentStreak;
    candidates.push({
      label: `${streak}-day streak`,
      remaining: `${left} more ${left === 1 ? "day" : "days"} in a row`,
      fraction: currentStreak / streak,
    });
  }
  if (candidates.length === 0) return null;
  return candidates.sort((a, b) => b.fraction - a.fraction)[0];
}

export function journey(agg: WeekAggregate, goal: JourneyGoal, today: string): Journey {
  const perDay = agg.perDay;
  const startedOn = perDay[0]?.date ?? null;
  const weight = weightJourney(agg, goal, today);
  return {
    startedOn,
    dayNumber: startedOn ? daysBetween(startedOn, today) + 1 : 0,
    daysLogged: agg.loggedDays,
    currentStreak: agg.currentStreak,
    longestStreak: agg.longestStreak,
    daysLocked: perDay.filter(isLocked).length,
    weight,
    thenNow: startedOn ? thenNow(perDay, startedOn, today) : null,
    milestones: milestones(perDay, weight),
    next: nextMilestone(agg.loggedDays, agg.longestStreak, agg.currentStreak),
  };
}

/** Calm, factual pace words. Never praise, never "behind". */
export function paceWords(status: PaceStatus): string {
  switch (status) {
    case "on_plan":
      return "About on plan";
    case "slower":
      return "A little slower than your plan";
    case "faster":
      return "Faster than your plan";
    case "toward":
      return "Moving toward your target";
    case "steady":
      return "Holding steady this month";
    case "away":
      return "Moving the other way this month";
  }
}
