// Weekly Wrapped narrative helpers (SPEC §13 Part A): the "Improve" nudges and
// the optional encouraging week grade. Pure functions over a WeekAggregate so
// the framing rules are testable in isolation.
//
// Framing guardrails (§13): lead with wins, phrase every improvement as a gentle
// "try", never "you failed"; a missed day is fine; the grade is encouraging by
// design, never punitive.

import type { NutrientKey } from "@/lib/food/types";
import { MICRO_LABELS } from "@/components/log/format";
import type { WeekAggregate } from "./types";

const MICRO_LABEL = new Map<NutrientKey, string>(
  MICRO_LABELS.map(([key, label]) => [key, label]),
);

function labelFor(key: NutrientKey): string {
  return MICRO_LABEL.get(key) ?? key.replace(/_(g|mg|mcg)$/, "").replace(/_/g, " ");
}

/** The nutrient that ran under its min on the most logged days, if any. */
function topUnderMin(agg: WeekAggregate): { key: NutrientKey; days: number } | null {
  const counts = new Map<NutrientKey, number>();
  for (const d of agg.perDay) {
    for (const key of d.underMin) counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  let best: { key: NutrientKey; days: number } | null = null;
  for (const [key, days] of counts) {
    if (!best || days > best.days) best = { key, days };
  }
  return best;
}

/**
 * 1–3 constructive nudges, ranked by relevance and always wins-first in tone.
 * Returns a single encouraging line when there's nothing pressing to improve.
 */
export function buildNudges(agg: WeekAggregate): string[] {
  const out: string[] = [];

  // K:Na balance — the flagship nudge (§13 example).
  if (agg.knaAvg != null && agg.knaAvg < 1.5) {
    const naToK = 1 / agg.knaAvg;
    out.push(
      `Your sodium ran about ${naToK.toFixed(1)}× your potassium this week — try a few more potassium-rich foods (leafy greens, beans, potatoes, yogurt) to bring the two into balance.`,
    );
  } else if (agg.daysOverSodium > 0) {
    out.push(
      `Sodium edged over its ceiling on ${agg.daysOverSodium} ${plural(agg.daysOverSodium, "day")} — an easy win is reaching for lower-salt versions of foods you already enjoy.`,
    );
  }

  // A recurring micronutrient gap.
  const gap = topUnderMin(agg);
  if (gap && gap.days >= 2) {
    out.push(
      `${cap(labelFor(gap.key))} came in under target on ${gap.days} ${plural(gap.days, "day")} — a few more ${labelFor(gap.key)}-rich foods would close that gap nicely.`,
    );
  }

  // Sleep, gently.
  if (agg.sleepAvg != null && agg.sleepAvg < 7) {
    out.push(
      `Sleep averaged ${agg.sleepAvg.toFixed(1)}h — winding down a little earlier on a couple of nights could help recovery.`,
    );
  }

  // Logging adherence — explicitly no guilt.
  if (out.length < 3 && agg.loggedDays < agg.range.days) {
    out.push(
      `You logged ${agg.loggedDays} of ${agg.range.days} days — even a quick log on the busy days keeps your picture complete. No pressure on the ones you miss.`,
    );
  }

  if (out.length === 0) {
    return ["You're dialed in this week — keep doing exactly what you're doing."];
  }
  return out.slice(0, 3);
}

export interface WeekGrade {
  /** Composite 0–100. */
  score: number;
  letter: string;
  /** Encouraging one-liner that goes with the letter. */
  label: string;
}

/**
 * Encouraging composite of logging consistency, goals hit, and completeness.
 * null when nothing was logged (no grade rather than a punitive zero).
 */
export function weekGrade(agg: WeekAggregate): WeekGrade | null {
  if (agg.loggedDays === 0) return null;

  const consistency = agg.adherence; // 0..1 over the whole range
  const goalsHit =
    (agg.daysHitProtein + agg.daysHitCalories) / (2 * agg.loggedDays);
  const completeness =
    agg.perDay.reduce((s, d) => s + d.completeness, 0) / agg.loggedDays;

  const score = Math.round(
    (consistency * 0.34 + goalsHit * 0.33 + completeness * 0.33) * 100,
  );

  const [letter, label] =
    score >= 85
      ? ["A", "A standout week — you showed up and it shows."]
      : score >= 70
        ? ["B", "A strong, steady week. Nicely done."]
        : score >= 55
          ? ["C", "Solid effort — real momentum to build on."]
          : ["—", "Every logged day counts. You're on your way."];

  return { score, letter, label };
}

function plural(n: number, word: string): string {
  return n === 1 ? word : `${word}s`;
}

function cap(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}
