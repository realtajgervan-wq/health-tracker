// The Weekly Wrapped moment engine (pure). Instead of the same seven slides
// every week, it scans the week against your own history for things that
// actually happened (records, firsts, gains on last week, milestones,
// patterns, a nutrient that came up, a welcome back, the coach's follow-
// through) and ranks them. A stable seed per week plus a "recently shown"
// ledger rotate what you see, and every moment type has several phrasings,
// so the story rarely repeats.
//
// Guardrails (DESIGN-v2): wins first; comparisons are only ever shown when
// they went up; streaks and records count showing up and reaching targets,
// never eating less; weight is never a record, never the headline and never
// praised (the pace moment states neutral facts toward the user's target);
// a gap is a warm "welcome back", never a lost streak.

import { addDays } from "@/lib/date";
import { MICRO_LABELS } from "@/components/log/format";
import { kgToLb } from "@/lib/weight";
import { dayNumber, linregNetChange } from "@/lib/progress/aggregate";
import { MIN_WEIGH_INS, MIN_WEIGHT_SPAN_DAYS } from "@/lib/progress/coach";
import type { CoachApplied } from "@/lib/progress/coachHistory";
import type { NutrientKey } from "@/lib/food/types";
import type {
  DayMetric,
  SeriesPoint,
  WeekAggregate,
} from "@/lib/progress/types";
import {
  paceStatus,
  paceWords,
  planKgPerWeek,
  type Journey,
  type JourneyGoal,
  type WeightJourney,
} from "@/lib/journey/journey";
import { pick, unit } from "./seed";
import { shownRecently, type SeenLedger } from "./seen";

export type Template =
  "counter" | "guess" | "week" | "versus" | "spotlight" | "pace" | "note";

export interface WeekCell {
  date: string;
  /** "M", "T"… */
  letter: string;
  /** "Tuesday". */
  name: string;
  logged: boolean;
  locked: boolean;
  protein: boolean;
  highlight: boolean;
  /** What tapping the day reveals. */
  detail: string;
}

export interface Moment {
  type: string;
  /** One moment per topic (a protein record beats "+2 protein days"). */
  topic: string;
  template: Template;
  priority: number;
  kicker: string;
  title: string;
  detail?: string;
  figure?: { value: number; decimals?: number; unit?: string; of?: number };
  /** Records, firsts and milestones get the spark burst. */
  celebrate?: boolean;
  week?: WeekCell[];
  versus?: {
    label: string;
    then: number;
    now: number;
    unit: string;
    decimals: number;
    max: number;
  };
  spotlight?: {
    label: string;
    fromDays: number;
    toDays: number;
    /** Share of logged days it was covered (0..1), last week and this week. */
    then: number;
    now: number;
    foods: string[];
  };
  pace?: WeightJourney;
  guess?: { question: string; answer: number; max: number; unit: string };
  /** The opener's one-liner when this is the week's top moment. */
  teaser: string;
  /** The finale's short chip. */
  chip: string;
  /** Neutral data (weight): never the headline, never celebrated. */
  neutral?: boolean;
}

export interface MomentInput {
  /** This week (the 7 days ending `to`). */
  week: WeekAggregate;
  /** All time, for records, firsts and last week. */
  all: WeekAggregate;
  journey: Journey;
  goal: JourneyGoal;
  coachHistory: CoachApplied[];
  seen: SeenLedger;
}

export interface WrappedPlan {
  weekStart: string;
  /** The opener's headline. */
  teaser: string;
  /** The middle of the story, in play order (the best lands last). */
  moments: Moment[];
  /** Finale chips: the week's top three. */
  chips: string[];
}

const WEEKDAYS = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];
/** How many moments the middle of the story holds. */
export const MAX_MOMENTS = 5;
/** At most this many slides of one template per story (default 1). */
const TEMPLATE_CAP: Partial<Record<Template, number>> = { counter: 3 };
/** A recently shown type drops this much. */
const RECENT_PENALTY = 30;
/** Records need this many earlier weeks with real logging to mean something. */
const MIN_HISTORY_WEEKS = 2;

/** A few foods per nutrient, for the spotlight's drifting words. */
const FOODS: Partial<Record<NutrientKey, string[]>> = {
  fiber_g: ["oats", "beans", "berries", "lentils"],
  potassium_mg: ["potatoes", "bananas", "beans", "yogurt"],
  magnesium_mg: ["pumpkin seeds", "spinach", "almonds", "dark chocolate"],
  calcium_mg: ["yogurt", "cheese", "tofu", "kale"],
  iron_mg: ["lentils", "spinach", "red meat", "chickpeas"],
  zinc_mg: ["oysters", "beef", "pumpkin seeds", "chickpeas"],
  vitamin_c_mg: ["peppers", "kiwi", "oranges", "broccoli"],
  vitamin_d_mcg: ["salmon", "eggs", "mushrooms", "sardines"],
  folate_mcg: ["leafy greens", "beans", "asparagus", "avocado"],
  omega3_g: ["salmon", "walnuts", "chia", "sardines"],
  vitamin_a_mcg: ["carrots", "sweet potato", "spinach", "eggs"],
  selenium_mcg: ["brazil nuts", "tuna", "eggs", "sunflower seeds"],
};

const MICRO_LABEL = new Map<NutrientKey, string>(
  MICRO_LABELS.map(([k, l]) => [k, l]),
);
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;
const isLocked = (d: DayMetric) =>
  d.hitProtein === true && d.hitCalories === true;

function weekdayOf(day: string): number {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(y, m - 1, d).getDay();
}

interface WeekStats {
  logged: number;
  protein: number;
  locked: number;
  /** Mean micro completeness (0..1); null under 3 logged days. */
  micros: number | null;
  sleep: number | null;
}

function statsFor(days: DayMetric[], sleep: SeriesPoint[]): WeekStats {
  return {
    logged: days.length,
    protein: days.filter((d) => d.hitProtein === true).length,
    locked: days.filter(isLocked).length,
    micros:
      days.length >= 3
        ? days.reduce((s, d) => s + d.completeness, 0) / days.length
        : null,
    sleep:
      sleep.length >= 3
        ? sleep.reduce((s, p) => s + p.value, 0) / sleep.length
        : null,
  };
}

function inRange<T extends { date: string }>(
  items: T[],
  from: string,
  to: string,
): T[] {
  return items.filter((x) => x.date >= from && x.date <= to);
}

/** Week k back (0 = this week): its inclusive [from, to]. */
function weekRange(to: string, k: number): { from: string; to: string } {
  return { from: addDays(to, -6 - 7 * k), to: addDays(to, -7 * k) };
}

interface Ctx extends MomentInput {
  to: string;
  from: string;
  seed: string;
  thisDays: DayMetric[];
  thisWeek: WeekStats;
  lastWeek: WeekStats;
  /** Earlier weeks with 3+ logged days (excluding this one), newest first. */
  history: WeekStats[];
}

function buildCtx(input: MomentInput): Ctx {
  const to = input.week.range.to;
  const from = input.week.range.from;
  const all = input.all.perDay;
  const firstDay = all[0]?.date ?? from;
  const weeksBack = Math.max(
    0,
    Math.ceil((dayNumber(from) - dayNumber(firstDay)) / 7),
  );
  const history: WeekStats[] = [];
  for (let k = 1; k <= weeksBack; k++) {
    const r = weekRange(to, k);
    const s = statsFor(
      inRange(all, r.from, r.to),
      inRange(input.all.sleep, r.from, r.to),
    );
    if (s.logged >= 3) history.push(s);
  }
  const last = weekRange(to, 1);
  return {
    ...input,
    to,
    from,
    seed: from,
    thisDays: inRange(all, from, to),
    thisWeek: statsFor(
      inRange(all, from, to),
      inRange(input.all.sleep, from, to),
    ),
    lastWeek: statsFor(
      inRange(all, last.from, last.to),
      inRange(input.all.sleep, last.from, last.to),
    ),
    history,
  };
}

function weekCells(
  ctx: Ctx,
  highlight: (d: DayMetric | undefined, date: string) => boolean,
): WeekCell[] {
  const byDate = new Map(ctx.thisDays.map((d) => [d.date, d]));
  return Array.from({ length: 7 }, (_, i) => {
    const date = addDays(ctx.from, i);
    const d = byDate.get(date);
    const name = WEEKDAYS[weekdayOf(date)];
    const parts: string[] = [];
    if (d) {
      if (isLocked(d)) parts.push("Day locked");
      else {
        if (d.hitProtein) parts.push("Protein met");
        if (d.hitCalories) parts.push("Calories on target");
      }
      parts.push(`${Math.round(d.completeness * 100)}% of micronutrients`);
    }
    return {
      date,
      letter: name.charAt(0),
      name,
      logged: !!d,
      locked: !!d && isLocked(d),
      protein: d?.hitProtein === true,
      highlight: highlight(d, date),
      detail: d ? parts.join(" · ") : "Not logged",
    };
  });
}

// ------------------------------------------------------------ detectors

type Detector = (ctx: Ctx) => Moment[];

const records: Detector = (ctx) => {
  if (ctx.history.length < MIN_HISTORY_WEEKS) return [];
  const out: Moment[] = [];
  const best = (f: (w: WeekStats) => number | null) =>
    Math.max(...ctx.history.map((w) => f(w) ?? -Infinity));
  const v = (k: string, variants: string[]) => pick(variants, ctx.seed, k);

  const { protein, locked, micros, sleep } = ctx.thisWeek;
  if (protein >= 3 && protein > best((w) => w.protein)) {
    out.push({
      type: "record-protein-week",
      topic: "protein",
      template: "counter",
      priority: 85,
      celebrate: true,
      kicker: "New personal best",
      title: v("rp", [
        "Your best protein week yet",
        "Protein, like never before",
        "A protein week to remember",
      ]),
      detail: `You met your protein target on ${protein} of 7 days, more than any week before.`,
      figure: { value: protein, of: 7, unit: "days" },
      teaser: "There's a personal best in here.",
      chip: `Protein record · ${protein}/7`,
    });
  }
  if (locked >= 2 && locked > best((w) => w.locked)) {
    out.push({
      type: "record-locked-week",
      topic: "locked",
      template: "counter",
      priority: 88,
      celebrate: true,
      kicker: "New personal best",
      title: v("rl", [
        "Most days locked, ever",
        "Your most locked-in week",
        "Locked in like never before",
      ]),
      detail: `${plural(locked, "day")} with protein met and calories on target.`,
      figure: { value: locked, of: 7, unit: "days locked" },
      teaser: "This was your most locked-in week yet.",
      chip: `${locked} days locked · record`,
    });
  }
  if (
    micros !== null &&
    micros >= 0.3 &&
    micros > best((w) => w.micros) + 0.02
  ) {
    const pct = Math.round(micros * 100);
    out.push({
      type: "record-micro-week",
      topic: "micros",
      template: "counter",
      priority: 80,
      celebrate: true,
      kicker: "New personal best",
      title: v("rm", [
        "Your most nourished week",
        "Micronutrients, maxed out",
        "The fullest plate yet",
      ]),
      detail: `On average you covered ${pct}% of your micronutrient targets each day, your best week so far.`,
      figure: { value: pct, unit: "%" },
      teaser: "You ate the most complete week you've logged.",
      chip: `Micronutrients ${pct}% · record`,
    });
  }
  if (sleep !== null && sleep > best((w) => w.sleep) + 0.1) {
    out.push({
      type: "record-sleep-week",
      topic: "sleep",
      template: "counter",
      priority: 65,
      celebrate: true,
      kicker: "New personal best",
      title: v("rs", ["Your best-rested week", "Sleep, at its best"]),
      detail: "Your highest weekly sleep average so far.",
      figure: {
        value: Math.round(sleep * 10) / 10,
        decimals: 1,
        unit: "h a night",
      },
      teaser: "You slept better than any week before.",
      chip: `Sleep ${sleep.toFixed(1)} h · record`,
    });
  }
  // Best single day ever, if it landed this week.
  const bestEver = ctx.all.perDay.reduce<DayMetric | null>(
    (b, d) => (!b || d.completeness > b.completeness ? d : b),
    null,
  );
  if (bestEver && bestEver.date >= ctx.from && bestEver.completeness >= 0.5) {
    const pct = Math.round(bestEver.completeness * 100);
    const name = WEEKDAYS[weekdayOf(bestEver.date)];
    out.push({
      type: "record-best-day",
      topic: "bestday",
      template: "week",
      priority: 75,
      celebrate: true,
      kicker: "Your best day ever",
      title: `${name} was the one`,
      detail: `${pct}% of your micronutrient targets in a single day. Tap a day to see it.`,
      week: weekCells(ctx, (_d, date) => date === bestEver.date),
      teaser: "One day this week beat every day before it.",
      chip: `Best day ever · ${name}`,
    });
  }
  return out;
};

const streakRecord: Detector = (ctx) => {
  const s = ctx.week.currentStreak;
  // A record means something only with history behind it.
  if (s < 7 || s < ctx.all.longestStreak || ctx.history.length < 1) return [];
  return [
    {
      type: "record-streak",
      topic: "streak",
      template: "counter",
      priority: 90,
      celebrate: true,
      kicker: "Longest streak ever",
      title: pick(
        ["You kept showing up", "Day after day after day", "Unbroken"],
        ctx.seed,
        "st",
      ),
      detail: `${s} days in a row of logging, your longest run so far.`,
      figure: { value: s, unit: "days in a row" },
      teaser: "You're on the longest streak you've ever had.",
      chip: `${s}-day streak · record`,
    },
  ];
};

const firsts: Detector = (ctx) => {
  const out: Moment[] = [];
  if (ctx.thisWeek.logged === 7 && !ctx.history.some((w) => w.logged === 7)) {
    out.push({
      type: "first-full-week",
      topic: "logged",
      template: "week",
      priority: 92,
      celebrate: true,
      kicker: "A first",
      title: pick(
        ["Seven for seven", "Every single day", "A full week, logged"],
        ctx.seed,
        "ff",
      ),
      detail:
        "You logged all seven days for the first time. Tap any day to look back.",
      week: weekCells(ctx, () => true),
      teaser: "You did something this week you'd never done before.",
      chip: "First 7/7 week",
    });
  }
  const firstLock = ctx.all.perDay.find(isLocked);
  if (firstLock && firstLock.date >= ctx.from) {
    out.push({
      type: "first-locked-day",
      topic: "locked",
      template: "week",
      priority: 86,
      celebrate: true,
      kicker: "A first",
      title: "Your first day locked",
      detail: `${WEEKDAYS[weekdayOf(firstLock.date)]}: protein met and calories on target, both at once.`,
      week: weekCells(ctx, (_d, date) => date === firstLock.date),
      teaser: "You locked your very first day this week.",
      chip: "First day locked",
    });
  }
  return out;
};

const upOnLastWeek: Detector = (ctx) => {
  const a = ctx.lastWeek;
  const b = ctx.thisWeek;
  if (a.logged === 0) return [];
  const out: Moment[] = [];
  const v = (k: string, variants: string[]) => pick(variants, ctx.seed, k);
  if (b.protein - a.protein >= 2) {
    out.push({
      type: "up-protein",
      topic: "protein",
      template: "versus",
      priority: 50 + (b.protein - a.protein) * 3,
      kicker: "Up on last week",
      title: v("up", [
        "Protein climbed",
        "More protein days",
        "Protein, trending up",
      ]),
      detail: `${b.protein - a.protein} more days with protein met than last week.`,
      versus: {
        label: "Days protein was met",
        then: a.protein,
        now: b.protein,
        unit: "days",
        decimals: 0,
        max: 7,
      },
      teaser: "Your protein took a real step up.",
      chip: `Protein +${b.protein - a.protein} days`,
    });
  }
  if (b.locked - a.locked >= 2) {
    out.push({
      type: "up-locked",
      topic: "locked",
      template: "versus",
      priority: 52 + (b.locked - a.locked) * 3,
      kicker: "Up on last week",
      title: v("ul", ["More days locked", "Locking in more often"]),
      detail: `${b.locked - a.locked} more locked days than last week.`,
      versus: {
        label: "Days locked",
        then: a.locked,
        now: b.locked,
        unit: "days",
        decimals: 0,
        max: 7,
      },
      teaser: "You locked in more days than last week.",
      chip: `Locked +${b.locked - a.locked} days`,
    });
  }
  if (a.micros !== null && b.micros !== null && b.micros - a.micros >= 0.08) {
    out.push({
      type: "up-micros",
      topic: "micros",
      template: "versus",
      priority: 48 + Math.round((b.micros - a.micros) * 60),
      kicker: "Up on last week",
      title: v("umi", ["A more nourishing week", "Your plate got fuller"]),
      detail: `Micronutrient coverage rose from ${Math.round(a.micros * 100)}% to ${Math.round(b.micros * 100)}%.`,
      versus: {
        label: "Micronutrients covered",
        then: Math.round(a.micros * 100),
        now: Math.round(b.micros * 100),
        unit: "%",
        decimals: 0,
        max: 100,
      },
      teaser: "You ate a more complete week than the last.",
      chip: `Micros ${Math.round(a.micros * 100)}→${Math.round(b.micros * 100)}%`,
    });
  }
  if (b.logged - a.logged >= 2) {
    out.push({
      type: "up-logged",
      topic: "logged",
      template: "versus",
      priority: 44 + (b.logged - a.logged) * 2,
      kicker: "Up on last week",
      title: v("ulg", ["You showed up more", "More days on the board"]),
      detail: `${b.logged - a.logged} more days logged than last week.`,
      versus: {
        label: "Days logged",
        then: a.logged,
        now: b.logged,
        unit: "days",
        decimals: 0,
        max: 7,
      },
      teaser: "You showed up more than last week.",
      chip: `Logged +${b.logged - a.logged} days`,
    });
  }
  return out;
};

const milestones: Detector = (ctx) => {
  const hit = ctx.journey.milestones.filter(
    (m) =>
      m.date !== null &&
      m.date >= ctx.from &&
      m.date <= ctx.to &&
      /^(logged|streak)-/.test(m.id),
  );
  if (hit.length === 0) return [];
  const m = hit[hit.length - 1];
  const n = Number(m.id.split("-")[1]);
  const streak = m.id.startsWith("streak");
  return [
    {
      type: `milestone-${m.id}`,
      topic: streak ? "streak" : "milestone",
      template: "counter",
      priority: 70 + Math.min(n, 100) / 5,
      celebrate: true,
      kicker: "Milestone",
      title: streak ? `A ${n}-day streak` : `${n} days logged`,
      detail: streak
        ? `${n} days in a row of showing up.`
        : pick(
            [
              `That's ${n} days of paying attention to how you eat.`,
              `${n} days of showing up for yourself.`,
            ],
            ctx.seed,
            "ms",
          ),
      figure: { value: n, unit: streak ? "days in a row" : "days" },
      teaser: `You crossed ${streak ? `a ${n}-day streak` : `${n} days logged`} this week.`,
      chip: m.label,
    },
  ];
};

const patterns: Detector = (ctx) => {
  const out: Moment[] = [];
  const days = ctx.thisDays;
  if (days.length >= 3) {
    const score = (d: DayMetric) =>
      (isLocked(d) ? 2 : 0) + (d.hitProtein ? 1 : 0) + d.completeness;
    const top = [...days].sort(
      (a, b) => score(b) - score(a) || a.date.localeCompare(b.date),
    )[0];
    const name = WEEKDAYS[weekdayOf(top.date)];
    out.push({
      type: "strong-day",
      topic: "pattern",
      template: "week",
      priority: 42,
      kicker: "Your week, day by day",
      title: pick(
        [`${name} was your day`, `${name} led the way`, `Hello, ${name}`],
        ctx.seed,
        "sd",
      ),
      detail: "Tap any day to see how it went.",
      week: weekCells(ctx, (_d, date) => date === top.date),
      teaser: `${name} was a standout.`,
      chip: `${name} led the week`,
    });
  }
  const weekdays = new Set(days.map((d) => weekdayOf(d.date)));
  if ([1, 2, 3, 4, 5].every((w) => weekdays.has(w)) && days.length < 7) {
    out.push({
      type: "full-weekdays",
      topic: "logged",
      template: "week",
      priority: 50,
      kicker: "Consistency",
      title: pick(
        ["Monday to Friday, every day", "The work week, covered"],
        ctx.seed,
        "fw",
      ),
      detail: "Every weekday logged. The busy days are the hard ones.",
      week: weekCells(
        ctx,
        (_d, date) => weekdayOf(date) >= 1 && weekdayOf(date) <= 5,
      ),
      teaser: "You covered every weekday.",
      chip: "Every weekday logged",
    });
  }
  return out;
};

const welcomeBack: Detector = (ctx) => {
  const logged = new Set(ctx.all.perDay.map((d) => d.date));
  const first = ctx.all.perDay[0]?.date;
  for (const d of ctx.thisDays) {
    const gap = [1, 2, 3].every((k) => !logged.has(addDays(d.date, -k)));
    if (gap && first && first < addDays(d.date, -3)) {
      return [
        {
          type: "welcome-back",
          topic: "logged",
          template: "week",
          priority: 72,
          kicker: "Welcome back",
          title: pick(
            ["Good to see you back", "You picked it back up", "Back at it"],
            ctx.seed,
            "wb",
          ),
          detail: `You came back on ${WEEKDAYS[weekdayOf(d.date)]} and logged ${plural(ctx.thisWeek.logged, "day")} this week. Picking it back up is the part that matters.`,
          week: weekCells(ctx, (_x, date) => date === d.date),
          teaser: "You came back, and that's the hard part.",
          chip: "Back in the groove",
        },
      ];
    }
  }
  return [];
};

const spotlight: Detector = (ctx) => {
  if (ctx.thisWeek.logged < 3 || ctx.lastWeek.logged < 3) return [];
  const last = weekRange(ctx.to, 1);
  const count = (days: DayMetric[]) => {
    const m = new Map<NutrientKey, number>();
    for (const d of days)
      for (const k of d.underMin) m.set(k, (m.get(k) ?? 0) + 1);
    return m;
  };
  const before = count(inRange(ctx.all.perDay, last.from, last.to));
  const now = count(ctx.thisDays);
  let best: { key: NutrientKey; from: number; to: number } | null = null;
  for (const [key, from] of before) {
    const to = now.get(key) ?? 0;
    if (from - to >= 2 && (!best || from - to > best.from - best.to))
      best = { key, from, to };
  }
  if (!best) return [];
  const label = MICRO_LABEL.get(best.key) ?? best.key;
  return [
    {
      type: "spotlight",
      topic: "spotlight",
      template: "spotlight",
      priority: 52,
      kicker: "Nutrient spotlight",
      title: pick(
        [
          `${cap(label)} came up`,
          `More ${label} this week`,
          `${cap(label)}, sorted`,
        ],
        ctx.seed,
        "sp",
      ),
      detail:
        best.to === 0
          ? `${cap(label)} didn't come up short once this week, after ${plural(best.from, "day")} last week.`
          : `${cap(label)} came up short on ${plural(best.to, "day")}, down from ${best.from} last week.`,
      spotlight: {
        label,
        fromDays: best.from,
        toDays: best.to,
        then: (ctx.lastWeek.logged - best.from) / ctx.lastWeek.logged,
        now: (ctx.thisWeek.logged - best.to) / ctx.thisWeek.logged,
        foods: FOODS[best.key] ?? [],
      },
      teaser: `Your ${label} turned a corner.`,
      chip: `${cap(label)} up`,
    },
  ];
};

const pace: Detector = (ctx) => {
  const w = ctx.journey.weight;
  if (!w || !w.pace || w.reached) return [];
  return [
    {
      type: "pace",
      topic: "weight",
      template: "pace",
      priority: 34,
      neutral: true,
      kicker: "Toward your target",
      title: paceWords(w.pace.status),
      pace: w,
      teaser: "",
      chip: "",
    },
  ];
};

const followThrough: Detector = (ctx) => {
  const recent = [...ctx.coachHistory]
    .reverse()
    .find(
      (e) => e.date <= addDays(ctx.to, -6) && e.date >= addDays(ctx.to, -42),
    );
  if (!recent || recent.mode === "maintain") return [];
  const since = ctx.all.weight.raw.filter(
    (p) => p.date >= recent.date && p.date <= ctx.to,
  );
  if (since.length < MIN_WEIGH_INS) return [];
  const span =
    dayNumber(since[since.length - 1].date) - dayNumber(since[0].date);
  if (span < MIN_WEIGHT_SPAN_DAYS) return [];
  const net = linregNetChange(since);
  if (net === null) return [];
  const kgPerWeek = (net / span) * 7;
  const sign: -1 | 1 = recent.mode === "cut" ? -1 : 1;
  const nowKg = since[since.length - 1].value;
  const plan = planKgPerWeek({ ...ctx.goal, mode: recent.mode }, nowKg);
  const status = paceStatus(kgPerWeek, sign, plan);
  const lbWeek = Math.abs(kgToLb(kgPerWeek)).toFixed(1);
  return [
    {
      type: "follow-through",
      topic: "coach",
      template: "note",
      priority: 68,
      neutral: true,
      kicker: "Since your last change",
      title: `${recent.to.kcal.toLocaleString("en-US")} kcal, ${plural(Math.max(1, Math.round((dayNumber(ctx.to) - dayNumber(recent.date)) / 7)), "week")} on`,
      detail: `${paceWords(status)}: your trend has moved about ${lbWeek} lb a week since you switched.`,
      teaser: "",
      chip: "",
    },
  ];
};

const guess: Detector = (ctx) => {
  const options = [
    {
      key: "protein",
      n: ctx.thisWeek.protein,
      q: "How many days did you hit your protein target?",
    },
    {
      key: "locked",
      n: ctx.thisWeek.locked,
      q: "How many days did you lock this week?",
    },
    {
      key: "logged",
      n: ctx.thisWeek.logged,
      q: "How many days did you log this week?",
    },
  ].filter((o) => o.n >= 1);
  // Every subject is a candidate; planWrapped keeps one the story doesn't
  // already answer elsewhere.
  return options.map((o) => ({
    type: `guess-${o.key}`,
    topic: "guess",
    template: "guess",
    priority: 56,
    kicker: "Quick guess",
    title: o.q,
    guess: { question: o.q, answer: o.n, max: 7, unit: "days" },
    teaser: "",
    chip: "",
  }));
};

/** Everyday wins: always true when they appear, ranked under the rarer
 *  records and firsts (one moment per topic, so a record replaces these). */
const wins: Detector = (ctx) => {
  const out: Moment[] = [];
  const v = (k: string, variants: string[]) => pick(variants, ctx.seed, k);
  const streak = ctx.week.currentStreak;
  if (streak >= 3) {
    out.push({
      type: "streak-now",
      topic: "streak",
      template: "counter",
      priority: 40 + Math.min(streak, 14),
      kicker: "Still going",
      title: v("sn", ["Day after day", "You kept showing up", "On a roll"]),
      detail: `${streak} days in a row of logging, and counting.`,
      figure: { value: streak, unit: "days in a row" },
      teaser: "You kept showing up, day after day.",
      chip: `${streak}-day streak`,
    });
  }
  const { protein, locked, sleep } = ctx.thisWeek;
  if (protein >= 4) {
    out.push({
      type: "protein-days",
      topic: "protein",
      template: "counter",
      priority: 34 + protein * 2,
      kicker: "Protein",
      title: v("pd", [
        "Protein, handled",
        "You fed your muscles",
        "Protein, most days",
      ]),
      detail: `You met your protein target on ${protein} of 7 days.`,
      figure: { value: protein, of: 7, unit: "days" },
      teaser: "Your protein showed up this week.",
      chip: `Protein ${protein}/7`,
    });
  }
  if (locked >= 3) {
    out.push({
      type: "locked-days",
      topic: "locked",
      template: "counter",
      priority: 36 + locked * 2,
      kicker: "Days locked",
      title: v("ld", ["Locked in", "Both targets, together", "Dialed in"]),
      detail: "Protein met and calories on target, on the same day.",
      figure: { value: locked, of: 7, unit: "days locked" },
      teaser: `You locked ${locked} days this week.`,
      chip: `${locked} days locked`,
    });
  }
  if (sleep !== null && sleep >= 7) {
    out.push({
      type: "sleep-week",
      topic: "sleep",
      template: "counter",
      priority: 30,
      kicker: "Rest",
      title: v("sw", ["Well rested", "Sleep, on your side"]),
      detail: "Your average night this week. Recovery is part of the work.",
      figure: {
        value: Math.round(sleep * 10) / 10,
        decimals: 1,
        unit: "h a night",
      },
      teaser: "You slept well this week.",
      chip: `Sleep ${sleep.toFixed(1)} h`,
    });
  }
  return out;
};

const showedUp: Detector = (ctx) =>
  ctx.thisWeek.logged > 0
    ? [
        {
          type: "showed-up",
          topic: "logged",
          template: "counter",
          priority: 10,
          kicker: "This week",
          title: pick(
            ["You showed up", "Every log counts", "On the board"],
            ctx.seed,
            "su",
          ),
          detail: "That's the foundation everything else is built on.",
          figure: { value: ctx.thisWeek.logged, of: 7, unit: "days logged" },
          teaser: "You showed up this week.",
          chip: `${ctx.thisWeek.logged}/7 days logged`,
        },
      ]
    : [];

const DETECTORS: Detector[] = [
  records,
  streakRecord,
  firsts,
  upOnLastWeek,
  milestones,
  patterns,
  welcomeBack,
  spotlight,
  pace,
  followThrough,
  guess,
  wins,
  showedUp,
];

/** Every candidate moment for the week, unranked. */
export function detectMoments(input: MomentInput): Moment[] {
  const ctx = buildCtx(input);
  return DETECTORS.flatMap((d) => d(ctx));
}

/** Rank, de-duplicate by topic, rotate and order the week's story. */
export function planWrapped(input: MomentInput): WrappedPlan {
  const ctx = buildCtx(input);
  const weeksBefore = [addDays(ctx.from, -7), addDays(ctx.from, -14)];
  const scored = DETECTORS.flatMap((d) => d(ctx)).map((m) => ({
    m,
    score:
      m.priority +
      unit(ctx.seed, m.type) * 6 -
      (shownRecently(input.seen, m.type, ctx.from, weeksBefore)
        ? RECENT_PENALTY
        : 0),
  }));

  const byTopic = new Map<string, { m: Moment; score: number }>();
  for (const s of scored.filter((x) => x.m.topic !== "guess")) {
    const cur = byTopic.get(s.m.topic);
    if (!cur || s.score > cur.score) byTopic.set(s.m.topic, s);
  }
  let chosen = [...byTopic.values()].sort((a, b) => b.score - a.score);
  // The fallback only plays when nothing else did.
  if (
    chosen.some(
      (c) => c.m.type !== "showed-up" && c.m.topic !== "guess" && !c.m.neutral,
    )
  ) {
    chosen = chosen.filter((c) => c.m.type !== "showed-up");
  }
  // Variety: the same kind of slide twice in one story feels like filler.
  const used = new Map<Template, number>();
  chosen = chosen.filter((c) => {
    const n = used.get(c.m.template) ?? 0;
    if (n >= (TEMPLATE_CAP[c.m.template] ?? 1)) return false;
    used.set(c.m.template, n + 1);
    return true;
  });
  // One guess, about something the rest of the story doesn't spell out.
  const covered = new Set(
    chosen.slice(0, MAX_MOMENTS - 1).map((c) => c.m.topic),
  );
  const guessPick = scored
    .filter(
      (x) =>
        x.m.topic === "guess" && !covered.has(x.m.type.replace(/^guess-/, "")),
    )
    .sort((a, b) => b.score - a.score)[0];
  if (guessPick) chosen = [...chosen.slice(0, MAX_MOMENTS - 1), guessPick];
  chosen = chosen.slice(0, MAX_MOMENTS);

  const top = chosen.find((c) => !c.m.neutral && c.m.teaser);
  const guessMoment = chosen.find((c) => c.m.topic === "guess");
  // Play order: the guess warms things up, then build to the biggest moment.
  const rest = chosen
    .filter((c) => c !== guessMoment)
    .sort((a, b) => a.score - b.score);
  const ordered = [...(guessMoment ? [guessMoment] : []), ...rest].map(
    (c) => c.m,
  );

  return {
    weekStart: ctx.from,
    teaser:
      top?.m.teaser ??
      (ctx.thisWeek.logged > 0
        ? "Here's how your week went."
        : "A quiet week. Here's where things stand."),
    moments: ordered,
    chips: chosen
      .filter((c) => c.m.chip)
      .slice(0, 3)
      .map((c) => c.m.chip),
  };
}
