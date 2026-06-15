# DESIGN.md — Polish-pass design brief

This brief defines the visual direction for the design polish pass. It refines and upgrades the
existing Phase 0 design tokens (§8 of SPEC.md) — reconcile with them, don't blindly discard what
already works. The frontend-design skill should read this first, propose a token system + signature
per its own process, critique it against the generic-default trap below, and only then build.

---

## Subject, audience, job

- **Subject:** a personal health + nutrition tracker. Macros, micronutrients, biometrics, progress,
  and an adaptive macro-coaching engine.
- **Audience:** one committed user (you) tracking daily to improve appearance and health — wants the
  app to feel precise, premium, and trustworthy, like a piece of equipment.
- **The app's single job per screen:** show the user where they stand *right now* against their
  targets, with enough precision to act on. Everything serves legibility of personal data.

## Direction (locked)

**Dark instrument panel — Whoop / Oura grade.** Charcoal surfaces, a single electric-cyan accent
used like an instrument glow, precise numeric typography, and motion that reads as *engineered*, not
decorative. Minimal but not sparse: the discipline is in spacing, type, and detail.

---

## Token system

### Color (charcoal base, cyan as a glow — never a paint job)

| Token | Hex | Use |
|---|---|---|
| `--bg` | `#0C0F12` | App background. Near-black charcoal with a cool undertone — **not** pure `#000`. |
| `--surface` | `#14181C` | Cards / panels. |
| `--surface-2` | `#1C2127` | Raised / hover / pressed surfaces. |
| `--line` | `#2A313A` | Hairline borders, gauge ticks, dividers. |
| `--text` | `#E6EAEE` | Primary text — off-white, not pure white. |
| `--text-dim` | `#889099` | Secondary text, labels, units. |
| `--accent` | `#2DE6D6` | Electric cyan. In-range progress, active state, the one primary action. |
| `--accent-press`| `#14C9BB` | Pressed / deep accent. |

Restrained semantics (used **only** where they carry real meaning, desaturated to sit on charcoal):

| Token | Hex | Use |
|---|---|---|
| `--warn` | `#F0B65A` | Approaching a limit (e.g., nearing sodium ceiling). |
| `--alert`| `#F2766E` | Over a ceiling / out of range. |
| `--good` | `#34D9A0` | A "passed" state that needs to read distinctly from cyan (e.g., healthy K:Na). |

**Rule:** the screen is mostly charcoal + grey type. Cyan appears sparingly — a ring fill, an active
tab, the primary button. If more than ~10% of a screen is cyan, it's too much.

### Type

- **Data / readout face (the personality):** a monospaced technical face with **tabular figures on**.
  Default: **Geist Mono** (already in your stack, free, clean). Optional upgrade for more instrument
  character: Martian Mono or Departure Mono. This face carries the identity — the big metric numbers
  are the design's voice.
- **UI / body face:** **Geist Sans** — deliberately neutral so the data face stands out.
- **Labels / units:** Geist Mono, uppercase, letter-spacing `+0.08em`, small (e.g., `KCAL`, `MG`,
  `G`, `K:NA`). Very instrument-panel.

Scale (mobile-first): readout-xl `44px` (the hero number) · readout `28px` · h1 `22px` ·
h2 `18px` · body `15px` · label `12px` (uppercase, tracked) · micro `11px`. Cap weights at
**three**: `400` body, `500` labels/UI, `600` readouts.

### Space, radius, elevation

- **Spacing:** 8pt grid — `4 / 8 / 12 / 16 / 24 / 32 / 48`.
- **Radius:** cards `12px`, controls/inputs `8px`. Full-round reserved for rings/gauges and avatars.
  No pill-shaped buttons.
- **Elevation:** no heavy drop shadows. Differentiate surfaces by lightness step + hairline border.
  The active/primary element only may carry a soft cyan glow (`0 0 0 1px var(--accent)` + a faint
  outer glow at low alpha). Glow is a signal of state, not decoration.

---

## Signature element: "the gauge"

Spend the boldness here and keep everything else quiet. The hero metrics — your existing macro rings
and micronutrient completeness — are rendered as **cockpit-style gauges**:

- A thin-track arc/ring with a **cyan fill** that animates to value.
- **Tick marks** at meaningful thresholds — RDA on micros, the UL / sodium **ceiling line**, the
  K:Na balance marker — so the structure encodes real data, not ornament.
- A centered **large tabular readout** with a unit micro-label beneath it.

This is the one memorable thing. It uses the app's real content, it's specific to a nutrition
instrument, and it can't be mistaken for a generic dark dashboard. The dashboard ("/") leads with it.

---

## Motion — "put together and smart," not flashy

Purposeful, orchestrated, once. Motion should always reflect data or state.

- **Load:** a brief staggered reveal of cards/readouts (fade + rise ~8–12px, ~220ms, ease-out),
  played once per view — like an instrument booting.
- **Readouts:** numbers **count up** to their value on first paint and tween on change (~700ms,
  ease-out). This single touch does most of the "smart" work.
- **Gauges:** arcs animate fill from 0 → value on load (~700ms, ease-out); smooth tween on change.
- **Micro-interactions:** press states, the Apply → "Applied ✓" transition, tab/toggle changes
  (150–200ms). Active element gains its cyan glow.
- **View transitions:** quick crossfade or short slide (~200ms).

**Restraint:** no parallax, floating particles, bouncing, or ambient loops — those read as
AI-generated. Always respect `prefers-reduced-motion` (drop count-ups/reveals; render final state
instantly).

---

## Anti-generic guardrails (read before building)

The frontend-design skill specifically flags "near-black background + one bright accent" as a default
AI look. We are committing to dark + cyan *on purpose*, so it must be differentiated by **character,
not avoided**:

1. **Type is the personality.** The tabular/mono numeric readouts + tracked uppercase unit labels are
   what make this an instrument, not a wallpaper. Lean in.
2. **Structure encodes meaning.** Every tick, divider, and threshold line maps to real data (RDA, UL,
   ceiling, K:Na). No decorative numbering or rules.
3. **Cyan is a glow, not a coat of paint.** Mostly charcoal; cyan marks state and the one primary
   action only.
4. **Precision over flash.** Elegance here is perfect spacing, aligned figures that don't jitter
   (tabular numerals everywhere numbers change), and disciplined hierarchy.

---

## Copy (design material, not decoration)

- **Active voice, named by what the user controls:** "Log food," "Apply targets," "Add weigh-in."
- **Consistent action vocabulary:** a button labeled "Apply" produces a toast that says "Applied."
- **Errors give direction, not mood:** say what happened and how to fix it, in the interface's voice.
- **Empty states invite action:** "No meals logged yet — add your first" beats a shrug.
- Sentence case, plain verbs, no filler.

---

## Quality floor (non-negotiable)

- Responsive down to mobile (this is a mobile-first PWA); 44px minimum touch targets.
- Visible keyboard focus on every interactive element.
- `prefers-reduced-motion` respected throughout.
- Tabular figures on for any number that updates, so readouts never shift width.

---

## References (study the *feel*, then translate)

- **Whoop** — the dark panel + single accent, big readouts, gauge language, ruthless restraint.
- **Oura** — calm dark, soft legible data viz, gentle motion.
- **Bevel** — premium dark health type hierarchy.
- **MacroFactor** — your closest comp; study how it presents trends and surfaces the adaptive
  coaching suggestion (directly relevant to your Wrapped "Improve" slide).
- **Linear** — borrow the *precision and spacing discipline*, not the look.

---

## How to run the pass (system first, screens second)

1. With the frontend-design skill active, have it read this file and propose a **token system +
   the gauge signature + an ASCII wireframe/plan for the dashboard only**, and critique that plan
   against the guardrails above. Review the plan before any code.
2. On go-ahead, implement the **tokens as the shared foundation** first.
3. Then apply **screen by screen, dashboard first** (it's the hero), committing per screen so each
   step is reviewable and revertible.
