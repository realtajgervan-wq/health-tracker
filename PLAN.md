# PLAN.md: Oura-style rehaul + reward layer (branch `ui-rehaul`)

Source of truth: DESIGN-v2.md (it overrides DESIGN.md where they conflict). This plan describes the
build. It touches no schema: `prisma/` is off limits, and the only server change is one new
**read-only** route that queries existing tables (slice 4).

Baseline on `main` (08a6a22): eslint clean, 199/199 tests, `next build` OK. `tsc --noEmit` only
passes after route types are generated (`RouteContext` is a Next global), so the tsc gate is
`npx next typegen && npx tsc --noEmit`.

---

## 1. The seven slices (in order) and the files each touches

Ownership rule: during the parallel phase, each builder edits **only** the files listed for its
slice. `globals.css`, `layout.tsx`, `providers.tsx` and `src/components/ui/*` are frozen after
slice 3. If a parallel builder needs one of them changed, it reports back and the overseer makes
the change.

| # | Slice | Mode | Files |
|---|---|---|---|
| 1 | Tokens, glass system, motion + celebration layer | sequential | `src/app/globals.css` (v2 tokens; old token *names* kept as aliases so untouched screens don't break; glass utilities; motion tokens; global static grain; reduced-motion + reduced-transparency blocks) · `src/app/layout.tsx` (themeColor `#090C12`, `viewport-fit=cover`) · `src/app/providers.tsx` (mount `RewardProvider`) · **new** `src/lib/rewards/criteria.ts` (+test) · `src/lib/rewards/ledger.ts` (+test) · `src/components/motion/RewardProvider.tsx` · `src/components/motion/CelebrationLayer.tsx` · `src/components/motion/useReducedMotion.ts` · `src/components/motion/sound.ts` · `src/components/ui/Glass.tsx` · restyle `src/components/ui/{Button,PageHeader,DayNav}.tsx` · `src/components/ui/useCountUp.ts` (duration tokens) |
| 2 | Home graphics: aura, hero ring, macro pills, scroll depth | sequential | **new** `src/components/home/{Aura,HeroRing,MacroPills,useScrollDepth,ringGeometry}.tsx/ts` (+ geometry test) · `src/app/page.tsx` · retire `src/components/dashboard/{HeroGauge,MacroRings}.tsx` (deleted once unused) |
| 3 | Bottom nav + week strip + one-big-thing + timeline + contributors | sequential | **new** `src/components/nav/TabBar.tsx` · `src/app/layout.tsx` (mount TabBar, bottom safe-area padding) · **new** `src/components/home/{WeekStrip,OneBigThing,DayTimeline,Contributors}.tsx` · **new** `src/lib/rewards/week.ts` (+test: pips, logging streak) · **new** `src/lib/home/bigThing.ts` (+test: copy selection) · `src/components/dashboard/{MicroPanel,WeighInPrompt}.tsx` · `src/app/page.tsx` · header nav links removed from `src/app/{log,goals,progress,biometrics}/page.tsx` (header lines only) · `package.json` (+ `lucide-react`) |
| 5 | Day locked + per-macro moments (run before 4/6/7: it edits home files) | sequential | **new** `src/components/home/useDayMoments.ts` · **new** `src/components/motion/Particles.tsx` · `src/components/home/{HeroRing,MacroPills,Aura,WeekStrip}.tsx` · `src/app/page.tsx` (locked header state) · sound wiring (tick on log, chime on lock) |
| 4 | Logging speed | **parallel** | **new** `src/app/api/log/recent/route.ts` (read-only GET) · **new** `src/lib/log/{recent,defaultMeal}.ts` (+tests) · `src/components/log/*` · `src/app/log/page.tsx` · `src/components/home/DayTimeline.tsx` (adds "Log again" only) |
| 6 | Wrapped story + chart restyle | **parallel** | `src/components/progress/WeeklyWrapped.tsx` (+ **new** `src/components/progress/story/*`) · `src/components/biometrics/LineChart.tsx` · `src/app/progress/page.tsx` |
| 7 | Polish over remaining screens | **parallel** | `src/app/{goals,biometrics}/page.tsx` · `src/components/goals/*` (+ Sound toggle) · `src/components/biometrics/*` **except** `LineChart.tsx` · `src/components/ui/Gauge.tsx` if still used |

Slice 5 runs before the parallel group because it shares `HeroRing`/`MacroPills`/`page.tsx` with
slice 2/3. The spec's numbering is kept for commit messages.

Routes are unchanged: **Today** `/`, **Trends** `/progress`, **[+ Log]** `/log?add=1`,
**Body** `/biometrics`, **Goals** `/goals`. Only the labels change, so there are no broken links.

---

## 2. Home screen: layered build

```
┌──────────────────────────────────────┐  ← status bar (themeColor #090C12, safe-area top)
│ Today · Tue 1 Dec        [Day locked]│  header: transparent at top; frosted glass once scrolled
│ ‹  Today  ›                          │  DayNav
│            . · ˙ AURA ˙ · .          │  layer 0: radial glow behind the hero (teal / indigo / amber)
│        ╭───────────────────╮         │  layer 1: static grain over everything (2–3%)
│      ╭─┘  ┌─────────────┐  └─╮       │  layer 2: hero ring, 270°, 16px, angular gradient
│     │     │  frosted     │    ●  ← comet dot at the leading edge, faux bloom around the arc
│     │     │   1,842      │     │     │  frosted disc (backdrop blur #1)
│     │     │ KCAL · 2,400 │     │     │
│      ╲    └─────────────┘    ╱       │  ticks: 90% (lock floor), 100% target line
│        ╲_______    ______╱          │  open bottom: "558 to go"
│ ╭─────────╮╭─────────╮╭─────────╮    │  macro pills (fake glass): mini arc in hue,
│ │◔ PROT   ││◔ CARBS  ││◔ FAT    │    │  value + "to go"; ✓ + one-time pulse at 100%
│ │ 126 g   ││ 180 g   ││ 52 g    │    │
│ │ 42 to go││ 60 to go││ 18 to go│    │
│ ╰─────────╯╰─────────╯╰─────────╯    │
│ ╭──────────────────────────────────╮ │  One big thing: "42 g protein to go."
│ ╰──────────────────────────────────╯ │
│ ╭ M  T  W  T  F  S  S ─────────────╮ │  week strip: ○ logged, ● locked, · empty;
│ │ ●  ●  ○  ●  ◉  ·  ·  4 of 7 locked│ │  today pulses; tap a pip to jump to that day
│ │                  Logging streak 9 │ │
│ ╰──────────────────────────────────╯ │
│ TODAY'S MEALS                        │  timeline: newest first, soft nodes,
│ ●─ Greek yogurt  ▰▰▱ 24 g P  ↻       │  tiny P/C/F bar, ↻ "Log again"
│ │                                    │
│ ●─ Oats + whey   ▰▰▰ 32 g P  ↻       │
│ CONTRIBUTORS                         │  micros: soft pill bars + Met / Almost / Open
│ Magnesium ▰▰▰▰▱ 310 mg  Almost       │
├──────────────────────────────────────┤
│  Today  Trends  ( + )  Body  Goals   │  tab bar: frosted glass (backdrop blur #2), safe-area
└──────────────────────────────────────┘
```

**Scroll depth.** The hero scales from 1 to 0.9 and the aura fades from 1 to 0.55 over the first
~240px. Both change transform and opacity only. The primary path uses CSS scroll-driven animations
(`animation-timeline: scroll(root)` inside `@supports`). The fallback is one passive scroll
listener that writes `transform` straight to a ref inside `requestAnimationFrame`, with no React
state. An IntersectionObserver sentinel switches the header to frosted glass (backdrop blur #3)
only after the user scrolls. At the top of the page the header has no blur.

### Techniques

- **Aura.** Three stacked absolutely positioned layers, each a `radial-gradient` in one tint (teal,
  indigo, amber). The gradient itself provides the softness; there's no `filter: blur` on a big
  element. A state change crossfades **opacity** between layers over 800ms, because gradient
  colors can't be tweened cheaply. Breathing is an 8s `opacity` 0.85↔1 keyframe on the wrapper,
  and it is the only ambient loop in the app.
- **Grain.** An inline SVG `feTurbulence` turned into a data URI, used as a fixed `body::after`
  background at 2.5% opacity with `pointer-events:none`. It's rendered once and never animated.
- **Gradient arc (angular).** SVG has no conic gradient, so the 270° track is split into
  **three 90° segments**. Each segment has a `userSpaceOnUse` `linearGradient` running from its
  start point to its end point, and the colors at each join match, so the seams are invisible.
  The colors run from deep teal at the start to bright aqua at the end, so the color encodes how
  far along the day is. All segments sit under a single in-SVG `<mask>` whose stroke (rounded
  caps) uses `pathLength=100` and a `stroke-dasharray` tied to progress. Rounded caps live in the
  mask, so the joins never show caps.
- **Inset-shadow track.** A base stroke at `rgba(255,255,255,.06)`, plus a 1.5px darker stroke on
  the inner radius and a 1px light stroke on the outer radius. Together they read as a groove.
- **Comet dot.** A `<g>` rotated with a CSS `transform: rotate()` around the dial's center. Inside
  it sits a dot at 12 o'clock filled with a `radialGradient` (white core → aqua → transparent),
  plus a 6px white highlight. Moving the comet is a transform, not a path recompute.
- **Bloom.** A faux bloom with **no SVG filter**: three extra strokes along the same masked arc,
  widened to roughly 1.6×, 2.4× and 3.4× the thickness, at alpha .20, .10 and .05. It reads as a
  ~35% glow with zero filter cost. (Animated `feGaussianBlur` is CPU work in WebKit, so it's
  avoided.)
- **Frosted disc.** A circular `div` under the readout with `backdrop-filter: blur(20px)
  saturate(140%)`, a translucent radial fill, and `inset 0 1px 0 rgba(255,255,255,.16)` for the
  top light edge.
- **Glass cards ("fake glass").** No backdrop blur. They use a translucent vertical gradient fill,
  a **gradient border** (`border:1px solid transparent` with
  `background: <fill> padding-box, linear-gradient(white 14% → 2%) border-box`), an inner top
  highlight (`inset 0 1px 0 rgba(255,255,255,.06)`) and an accent under-glow
  (`0 16px 40px -16px rgb(45 230 214 / .08)`). Feed cards sit over flat background, so a real blur
  would cost GPU time for almost no visible effect. Real blur is saved for the 3 surfaces that
  overlap moving content.
- **Ticks.** The full sweep equals the calorie target. There's an emphasized tick at 100% and a
  faint tick at 90% (the Day-locked floor, imported from `criteria.ts`). Overshoot past 110% is
  shown as a thin outer segment *plus* the text "Over by N kcal", never color alone.

### Concentric rings vs the 270° dial (decision: **270° dial**)

| | Concentric (cal outer / protein mid / micros inner) | 270° dial + macro pills |
|---|---|---|
| Hierarchy | All three rings look equal, so it falls into the "four equal rings in a row" trap, just nested. Calories stop being the hero. | One dominant object, with secondary data clearly subordinate in the pills. |
| Legibility | The inner ring's radius is ~55% of the outer, so the micros arc is tiny, and three arcs crowd the center readout. | The center readout gets the whole disc, and the open bottom holds "558 to go". |
| Originality | Close to Apple Activity rings; reads as borrowed. | Matches the Oura Today dial (ref 2/3) while keeping this app's data ticks. |
| Day-locked fit | Protein (a lock criterion) gets a ring. | Protein lives in a pill, but the lock moment marks both the ring and the protein pill. |
| Cost | 3 masked gradient arcs + 3 blooms. | 1 masked gradient arc + 3 cheap mini arcs. |

The dial gives up protein's place in the hero. To compensate, the protein pill comes first and is
widest-weighted, and "One big thing" leads with protein whenever protein is the open criterion.

---

## 3. Performance plan (mid-range iPhone, e.g. iPhone 12–13 / A14–A15, Safari)

- **`backdrop-filter` budget, max 3 on screen:** tab bar, frosted hero disc, and the header (only
  once scrolled; at that point the hero disc is scrolling away). Sheets and overlays (add-food,
  Wrapped story) cover the page, so the header blur turns off while they're open. Every other card
  uses fake glass.
- **Animated properties:** `transform` and `opacity` only. **One documented exception:** the arc
  fill animates `stroke-dasharray` on the mask path (plus the 3 bloom strokes) during its 700ms
  tween, then sits idle. Glow pulses animate the **opacity** of a pre-rendered glow layer, never
  `box-shadow` or `filter`.
- **No layout thrash on scroll:** scroll-driven CSS first; otherwise one rAF-throttled passive
  listener writing a single `transform` to a ref. `will-change: transform` only on the hero
  wrapper, and only while it's scaling.
- **Count-ups** use rAF without React re-rendering the tree. Only the readout component
  re-renders.
- **Particles:** 12 `span`s using CSS keyframes (translate + opacity, per-particle angle via a
  custom property). They mount for 600ms and then unmount.
- **One ambient loop app-wide** (aura breathing, opacity). Today's week-strip pip pulses for 3
  cycles on mount and then stops.
- **No canvas, no WebGL** in this pass.
- **Fallbacks**
  - `prefers-reduced-motion: reduce`: no breathing, no scroll scaling, no particles or sweep,
    count-ups snap, and celebrations show their **final static state** (locked glow ring and
    "Day locked" label) plus an aria-live announcement.
  - `prefers-reduced-transparency: reduce`: `backdrop-filter: none`, solid `--surface-2` fills,
    aura dimmed and static, grain off.
  - `@supports not (backdrop-filter: blur(1px))`: the same solid fills.
  - **Known gap:** iOS Safari does not expose `prefers-reduced-transparency`, so the iOS "Reduce
    Transparency" setting won't reach the web app. The CSS still works where supported (Chromium),
    and reduced motion is honored on iOS.

---

## 4. Motion and celebration architecture

```
src/lib/rewards/criteria.ts   pure: DAY_LOCK constants, isDayLocked(), macroHit()
src/lib/rewards/ledger.ts     pure-ish: localStorage ledger of fired keys ("ht:fired:v1")
src/lib/rewards/week.ts       pure: week pips + logging streak from /api/progress days
src/components/motion/
  RewardProvider.tsx          context: feedback bus + celebration queue
  CelebrationLayer.tsx        fixed, pointer-events:none, aria-live="polite"
  useReducedMotion.ts         matchMedia hook (motion + transparency)
  sound.ts                    Web Audio synth (tick, two-note chime); off by default
```

- **Two channels.**
  - *Feedback* (quiet, immediate, never queued): delta chip, count-up, entry slide-in.
  - *Celebrations* (milestones: `macro-hit:<macro>`, `day-locked`, `week-complete`): a FIFO queue
    with **one active at a time**, each capped at **2s** (`--dur-moment` 1600ms + exit). The layer
    is `pointer-events:none`, so it never blocks taps.
- **Keys `(date, type)` so nothing replays.** A key looks like `2026-12-01:day-locked`,
  `2026-12-01:macro-hit:protein`, or `2026-11-30:week-complete` (week keys use the Monday date).
  `celebrate(key)` is a no-op if the key is already in the ledger, and it writes the key **when
  enqueued**, so a reload mid-animation can't replay it. Deleting an entry and re-crossing the line
  doesn't replay either. The ledger prunes keys older than 21 days. Moments fire only for
  `date === today`, once the day's data has loaded and settled, whenever the condition holds and
  the key isn't in the ledger yet (not only on a rising edge: arriving on a today that was already
  locked on /log still plays it once). Past days never fire, so opening an already-locked past day
  shows the static locked state with no celebration. If
  localStorage throws (private mode), the ledger falls back to in-memory for the session.
- **Delta chip regardless of where logging happened.** The Today page keeps the last-seen totals
  per date in `sessionStorage`. On return from `/log`, the hero counts up *from* the last-seen
  value and shows the chip (e.g. "+32 g protein") in the macro's hue.
- **Reduced motion:** the queue still runs, so the aria-live text is announced, but each moment
  renders its final static state instantly.
- **Motion tokens** in `globals.css`: `--dur-micro 150ms`, `--dur-fast 220ms`,
  `--dur-readout 400ms`, `--dur-arc 700ms`, `--dur-moment 1600ms`, `--ease-out
  cubic-bezier(0.16,1,0.3,1)`.

---

## 5. Where the Day-locked 90/110% constants live

**`src/lib/rewards/criteria.ts`** is the single source:

```ts
export const DAY_LOCK = {
  kcalMinPct: 0.9,     // floor: under-eating never qualifies
  kcalMaxPct: 1.1,     // ceiling: large overshoot never qualifies
  proteinMinPct: 1.0,  // protein ≥ 100% of target
} as const;
export function isDayLocked(totals, macroTargets): boolean
```

The hero's 90% tick, the week strip's locked pips, the Day-locked moment and the header state all
import from here. Unit tests pin the guardrails: 85% kcal with 120% protein → **not locked**;
115% kcal → **not locked**; 0 entries → not locked; a target of 0 or missing → not locked.

Note: Wrapped's existing `hitCalories` (±10% in `src/lib/progress/aggregate.ts`) is **left
untouched** per "keep all existing Wrapped logic". It happens to match today's window, but it is a
separate stat.

---

## 6. Dependencies (flagged)

| Dependency | Where | Status |
|---|---|---|
| `lucide-react` | `dependencies` (tab bar + icons, one stroke width 1.75) | pre-approved |
| `playwright` + WebKit/Chromium browsers | **not** added to the repo; installed in a scratch directory outside the project and used only by reviewer subagents for screenshots | flagged: reviewer tooling, no change to `package.json` |

No animation library: motion is hand-rolled on CSS and rAF, which continues the existing
`useCountUp` pattern. No other additions.

---

## 7. Gates (run by the overseer after every slice)

1. `npx next typegen && npx tsc --noEmit`
2. `npx eslint .`
3. `npx vitest run`
4. `npx next build` (overseer only; parallel builders never build at the same time)
5. `git diff main -- prisma/` must be empty
6. Guardrails:
   - `criteria.test.ts` passes (the under-eating and overshoot cases)
   - `grep -rniE "don't lose|streak broken|\bbad\b|pay attention" src/app src/components src/lib/rewards src/lib/home` must be empty
   - no celebration or praise code path references weight
7. `prefers-reduced-motion` and `prefers-reduced-transparency` blocks exist for every new effect

**Reviewer pass after each slice:** a fresh subagent runs Playwright (WebKit, 390×844 @3x, iPhone
UA). All `/api/**` calls are **stubbed with fixtures**, so no review ever writes to the real
database. The reviewer screenshots the affected screens in these states: empty, mid-day, locked,
nearing a ceiling, reduced-motion, and reduced-transparency (Chromium). It compares them against
`design-refs/` and DESIGN-v2.md (frontend-design skill as the critic) and returns pass/fail with
specific fixes. Each slice gets at most 3 fix rounds; anything left over is logged in REVIEW.md.

---

## 8. Self-critique against the guardrails

- **Under-eating:** Day locked needs kcal ≥ 90%, and that's enforced in exactly one function with
  tests. Macro-hit moments fire for protein, carbs and fat crossing **100% of their target**. They
  never fire for staying *under* anything. Calories get no standalone "hit" moment; their only
  celebration is via Day locked, which has the floor.
- **Overshoot:** past 110%, no lock. "Over by N kcal" is factual and amber, with a label, not red.
  Red (`--alert`) is reserved for real ceilings (sodium/UL), as it is today.
- **Weight:** no moment, chip, color or praise is tied to weight. The weight chart line is neutral
  `--text-dim` with an accent dot, and the Wrapped weight slide keeps its existing neutral copy.
- **Missed days:** an empty pip, no red, no copy. The logging streak counts *showing up*. If today
  isn't logged yet, the streak counts through yesterday and is never shown as "broken". Streaks
  never touch targets or coaching.
- **Copy:** state words are Met / Almost / Open. "One big thing" picks the most useful open item
  ("42 g protein to go."). It is never about eating less, and an over-target day gets factual
  copy ("Calories on target for today." / "Over by 240 kcal."), not a nudge to compensate.
- **Risk I'm watching:** "X kcal to go" could read as pressure late at night. Mitigation: after
  21:00 the big-thing card switches to a calm summary instead of a remaining-calories push.
- **Risk:** the "almost" state on calories (85–90%) could feel like an invitation to stop short.
  Calories never show an "Almost" word; the 90% tick is unlabeled on the dial.
