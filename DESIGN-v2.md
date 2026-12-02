# DESIGN-v2.md: Oura-style rehaul + reward layer

Read DESIGN.md first for the history, then treat THIS file as the source of truth. Where they
conflict, this file wins (it deliberately moves from the Whoop-style "hard instrument panel" to a
softer, richer Oura-style look). Use the frontend-design skill as the critic. Study the Oura
screenshots in design-refs/ (local only, never committed) for the exact feel.

## Direction (locked)

**Oura-style premium wellness.** Deep blue-black, soft luminous rings, glass cards with real
depth, generous space, calm confident type. The home screen is the showpiece: it should feel like
looking at a lit object, not a spreadsheet. **Hybrid reward style:** quiet feedback on ordinary
actions, a short earned celebration on milestones only.

**Most rewarding moments:** hitting daily targets, and weekly progress.
**First pass scope:** look, graphics, motion and logging speed. NO database changes.

## Visual system

### Color (deep blue-black base, soft hues per metric)
| Token | Value | Use |
|---|---|---|
| `--bg` | `#090C12` | App background (blue-black, never pure #000) |
| `--surface` | `rgba(22,29,44,0.72)` | Glass cards (with backdrop blur) |
| `--surface-2` | `#1A2133` | Raised / pressed |
| `--line` | `rgba(255,255,255,0.08)` | Hairlines and gradient borders |
| `--text` | `#EEF1F6` | Primary text |
| `--text-dim` | `#8E97AB` | Labels, units |
| `--accent` | `#2DE6D6` | Calories, primary action, "on track" state |
| `--protein` | `#8E9BFF` | Protein (periwinkle) |
| `--carbs` | `#6EB8FF` | Carbs (sky) |
| `--fat` | `#D9A1FF` | Fat (orchid) |
| `--good` | `#34D9A0` | Passed / healthy state |
| `--warn` | `#F0B65A` | Nearing a ceiling or modest overshoot |
| `--alert` | `#F2766E` | Over a ceiling |

Rules: warn and alert are never shown by color alone (always with a label or icon). Metric hues
are soft and desaturated enough to sit on the dark base. No hue collides with warn/alert.

### Type
- **Numbers and headings: Geist Sans**, tabular figures ON, big numerals in light weight (300) with
  600 reserved for the hero. Calm, not technical.
- **Labels and units: Geist Mono**, small, uppercase, tracked +0.08em (KCAL, G, MG).
- Scale: hero 64 / readout 32 / h1 24 / h2 18 / body 15 / label 12 / micro 11. Three weights max
  (300, 500, 600).

### Shape, space, depth
- Radius: cards 24px, controls 16px, pills full. Card padding 20-24px. 8pt grid, airy spacing.
- **Glass cards:** backdrop blur ~20px, 1px gradient border (white 14% fading to 2%), 1px inner top
  highlight, soft accent-tinted under-glow (8% alpha). No hard black drop shadows.
- Surfaces differentiate by translucency and light, not borders alone.

## Home screen graphics (the showpiece)

Build the dashboard as layered depth, back to front:

1. **Aura (back layer).** A large soft radial glow behind the hero, tinted by the day's state:
   teal when on track, teal-to-indigo when the day is locked, a faint warm amber when nearing a
   ceiling. It transitions color smoothly over ~800ms. A very slow "breathing" (8s, opacity
   0.85-1.0) is allowed on this ONE element only.
2. **Grain.** A 2-3% noise overlay (SVG feTurbulence, static) to prevent color banding and add
   richness.
3. **Hero ring (front).** Thick (14-18px) rounded-cap 270-degree arc with an angular gradient
   (deep teal to bright aqua, soft white highlight at the leading edge), a bright glowing "comet"
   dot riding the leading edge, an outer bloom (blurred copy at ~35% alpha), and an inset-shadow
   track. Inside: a frosted glass disc with a top-light edge highlight. Center: the big
   light-weight readout with a tracked unit label. Ticks stay data-meaningful (target line, etc.).
4. **Macro row.** Three glass pills below, each with a mini gradient arc in its own hue
   (`--protein`, `--carbs`, `--fat`), value and "to go" count. When a macro hits target, its arc
   gets a one-time glow pulse.
5. **"One big thing" card.** One daily highlight at the top of the feed (Oura-style): the single
   most useful thing right now, e.g. "42 g protein to go." Calm and factual, changes with time of
   day and progress. Never about restriction or weight.
6. **Day timeline.** Below the hero: today's meals as a vertical timeline with soft nodes, newest
   first, each with a tiny macro bar.
7. **Week strip** (see rewards) and **micronutrients as "contributors":** soft pill bars with a
   label, value and a gentle state word ("Met", "Almost", "Open"). Never "Bad" or "Pay attention".

**Scroll depth:** as the user scrolls, the hero scales 1 to ~0.9 and the aura dims (transform and
opacity only, scroll-linked). The header becomes frosted glass.

**Charts (Progress/Body):** smooth curves with gradient area fill, a faint glowing line, a soft
target band or personal-baseline range, dotted gridlines. Touch scrubbing shows a value bubble.

**Exploration allowed in the plan:** concentric rings (calories outer, protein middle, micros
inner) as an alternative hero. Critique it against "four equal rings in a row" before choosing.

**Performance budget:** SVG + CSS only in the first pass (no canvas or WebGL). Animate transform
and opacity only. `backdrop-filter` on at most 3 elements on screen. Provide a
`prefers-reduced-transparency` / reduced-motion fallback: solid surfaces, no breathing, no
particles. Must stay smooth on a mid-range iPhone. A WebGL or canvas "liquid orb" hero is a
possible later experiment, not this pass.

## Reward moments (spec)

1. **Log feedback (every food).** Entry slides in (200ms). Hero numbers count up (400ms). A delta
   chip ("+32 g protein") rises ~12px and fades in the macro's hue. Gauges tween.
2. **Target hit (per macro, once per day).** First time a macro crosses 100%: glow pulse on its arc
   (300ms), label gains a check. Persist "fired today" by date in localStorage; never replay.
3. **Day locked.** Criteria (constants in ONE file): protein >= 100% AND calories between 90% and
   110% of target. Under-eating and large overshoots do NOT qualify. Moment: arc completes with a
   light sweep, ~12 small particles burst from the target tick (600ms), the aura blends to
   indigo, center reads "DAY LOCKED" for 1.6s then returns. Once per day. Locked state: thin glow
   ring on the hero and "Day locked" in the header.
4. **Week strip.** Seven pips (Mon-Sun): empty, logged (hollow ring), locked (filled glow). Today
   pulses subtly. Tap a pip to jump to that day. Shows "4 of 7 days locked" and a logging streak
   (days with ANY food logged, derived from existing data). A completed week gets a one-time
   "Week complete" moment.
5. **Weekly Wrapped as a story.** Full-screen swipeable slides, tap-to-advance, progress bars on
   top, big count-up numbers, wins first, at most three nudges, then the coaching suggestion with
   Apply / Not now. Presentation upgrade only; keep all existing logic and copy rules.

One celebration at a time, queued, never blocking taps, 2s max. Keyed by (date, type).

## Faster logging (no schema changes)
- Add-food overlay opens on **Recent** chips (derived from the last ~30 logged foods).
- **Log again** on any entry from today or yesterday: one tap, same serving.
- Remember the last serving per food. Default meal by time of day. Autofocus search.

## Navigation
Bottom tab bar, frosted glass, safe-area aware: **Today, Trends, [+ Log], Body, Goals**. The
center Log button is the prominent action with the accent glow. Active tab gets a soft glow.
(Structure inspired by Oura's Today / Vitals / My Health split: Today is the daily view, Trends
and Body hold the longer-term data.) Icons: one set at one stroke width (lucide-react acceptable;
flag as a new dependency in the plan).

## Motion tokens
`--dur-micro 150ms`, `--dur-fast 220ms`, `--dur-readout 400ms`, `--dur-arc 700ms`,
`--dur-moment 1600ms`; easing ease-out and cubic-bezier(0.16,1,0.3,1). No parallax beyond the
scroll-linked hero, no bouncing. Respect `prefers-reduced-motion` everywhere.

## Sound (optional, off by default)
"Sound" toggle on the Goals page. When on: soft synthesized tick on log, short two-note chime on
Day locked (Web Audio, no files; create the context on the first tap). Preference in localStorage.
iPhone home-screen web apps cannot vibrate, so no haptics.

## Guardrails (non-negotiable)
- Never celebrate under-eating. The Day locked calorie window has a 90% floor.
- Never celebrate weight loss or gain. Weight stays neutral data (no confetti, no praise, no
  color judgment).
- No shame states: no red for a missed day, no loss-framed copy ("Don't lose your streak!"), no
  guilt nudges. A missed day is an empty pip.
- Streaks measure showing up (logging), not restriction, and never affect targets or coaching.
- State words are gentle ("Met", "Almost", "Open"). Never "Bad" or "Pay attention".
- Copy is calm and factual: "Day locked. Protein 168 g, calories on target."
- Existing wellbeing rules stay: wins first, suggestions only, "not medical advice."

## Quality floor
Mobile first, 44px targets, visible keyboard focus, reduced motion and reduced transparency
respected, tabular figures, no new dependency without flagging it in the plan first.

## Acceptance (first pass)
- Home screen has the layered depth (aura, grain, glowing gradient hero ring, glass cards, scroll
  depth) and looks like the Oura references, not like a flat dashboard.
- Logging gives visible feedback; per-macro pulse fires once per day; Day locked fires once and
  shows the locked state; week strip and streak work from existing data.
- Bottom tab bar replaces header links; every screen matches the new look.
- Recent chips and Log again work. Reduced-motion/transparency modes show clean final states.
- Smooth on a real iPhone. tsc, eslint, tests and build clean. Branch only, one commit per slice.

## How to run it
Plan first, no code. Slices, each reviewed before the next: (1) tokens, glass system, motion and
celebration layer, (2) home screen graphics (aura, hero ring, macro pills, scroll depth), (3)
bottom nav + week strip + one-big-thing + timeline, (4) logging speed, (5) Day locked and macro
moments, (6) Wrapped story and chart restyle, (7) polish over remaining screens.
