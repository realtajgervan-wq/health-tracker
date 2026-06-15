# Health & Nutrition Tracker — Build Spec

A personal health app that tracks macros, micronutrients, biometrics, and health
goals. Main page is a daily overview of macros + micronutrient completeness, with
customizable macro goals and micronutrient targets aimed at a complete, balanced
micronutrient profile (skin health, reduced bloating, general wellbeing).

Design language: futuristic, minimalistic.

This document is the source of truth. Build in phases, in order. Do not start a
later phase until the current phase meets its acceptance criteria.

---

## 1. Core principles

1. **Do not build a food database from scratch.** Integrate two free sources and
   normalize them into one internal schema (see §4).
2. **The normalization layer is the keystone.** Build and test it in isolation
   before any UI sits on top of it.
3. **Vertical slices.** Each phase is independently testable end-to-end.
4. **Food-first, not megadosing.** Micronutrient targets are framed as "hit a
   complete, balanced profile from food," using established reference values. Do
   not encourage extreme restriction or supplement megadosing.

---

## 2. Recommended stack

- **Framework:** Next.js (App Router) + TypeScript
- **Styling:** Tailwind CSS (+ a small design-token layer, see §8)
- **Data fetching/cache:** TanStack Query (React Query)
- **Database + auth:** Supabase (hosted Postgres, free tier). Single-user is fine;
  Supabase Auth keeps it simple and lets you reach data from your phone.
- **ORM/migrations:** Prisma (or Supabase migrations) — schema must be versioned.
- **Barcode scan (PWA):** native `BarcodeDetector` API where available, fallback to
  `@zxing/browser`.
- **Charts:** lightweight (e.g. SVG/Recharts) — rings and bars, nothing heavy.
- **Hosting:** Vercel (app) + Supabase (data).
- **PWA:** installable, offline-tolerant for viewing logged days.

> Alternative path (defer): if automatic Apple Health / Google Fit biometric sync
> becomes a hard requirement, migrate to Expo / React Native. Start PWA; treat
> native as a later fork, not an upfront commitment.

---

## 3. Data sources

### USDA FoodData Central (micronutrient backbone)
- Free, public domain (CC0). ~380k foods.
- Foundation + SR Legacy entries carry 50–100+ nutrients (full vitamin/mineral
  profiles). Branded + Survey (FNDDS) also available.
- Free API key from `api.data.gov`; ~1,000 requests/hour.
- Two endpoints: **Food Search** and **Food Details** (by FDC ID).
- No barcode scanning, US-focused, quarterly data refresh.
- Optional: bulk-download the dataset and self-host for instant search later.

### Open Food Facts (packaged foods + barcodes)
- Free, Open Database License (ODbL). 3M+ products, 200+ countries.
- No auth required. Barcode lookup: `GET /api/v2/product/{barcode}.json`.
- Crowd-sourced — accuracy varies, fewer micronutrients (mostly label-required).
- Use the `fields=` query param to limit payloads.

### Source strategy
- **Whole/generic foods & micronutrient depth →** USDA first.
- **Packaged foods / barcode scans →** Open Food Facts.
- Store the source + source ID on every cached food so entries are reproducible.
- Keep API keys server-side only (never in the client bundle).

---

## 4. Data model

All nutrient values normalized to **per 100 g** internally; convert to serving at
display time. Use a single canonical nutrient key set so USDA and OFF map to the
same fields.

```
Food
  id (internal)
  source            'usda' | 'off'
  source_id         FDC ID or barcode
  name
  brand?
  serving_options   [{ label, grams }]   // e.g. "1 cup" -> 240g
  default_serving   grams
  per100g           NutrientProfile      // canonical, see below
  created_at

NutrientProfile (per 100g)
  energy_kcal
  protein_g, carbs_g, fat_g, fiber_g, sugar_g, sat_fat_g
  // micros (extend as needed):
  vitamin_a_mcg, vitamin_c_mg, vitamin_d_mcg, vitamin_e_mg, vitamin_k_mcg,
  thiamin_mg, riboflavin_mg, niacin_mg, b6_mg, folate_mcg, b12_mcg,
  calcium_mg, iron_mg, magnesium_mg, phosphorus_mg, potassium_mg,
  sodium_mg, zinc_mg, copper_mg, selenium_mcg, manganese_mg,
  omega3_g?

LogEntry
  id, user_id, date, meal ('breakfast'|'lunch'|'dinner'|'snack')
  food_id, grams_consumed
  // computed nutrients = per100g * grams/100

Goal
  user_id
  macro_targets     { kcal, protein_g, carbs_g, fat_g }
  micro_targets     { <nutrient_key>: { min, max? } }
  active_presets    [presetId]           // see §7

BiometricEntry
  id, user_id, date, type ('weight'|'sleep_h'|'water_ml'|'waist_cm'|'photo'|...)
  value | photo_url
  note?

UserProfile
  id, age, sex, height, activity_level, units ('metric'|'imperial')
```

**Normalization layer responsibilities (critical):**
- Map USDA nutrient numbers and OFF `nutriments` keys → canonical `NutrientProfile`.
- Convert all units to canonical (mg/mcg/g) — beware IU vs mcg for vitamins A/D/E.
- Derive serving options from source data; always keep a grams-based fallback.
- Cache every fetched food into `Food` so logging is instant and offline-tolerant.
- **Write unit tests** with 5–10 known foods (egg, chicken breast, banana, oats,
  a branded item via barcode) asserting macro + key micro values.

---

## 5. Phase plan

Each phase lists deliverables and acceptance criteria. Do not advance until met.

### Phase 0 — Foundations
- Next.js + TS + Tailwind project; Supabase project; Prisma schema for §4 models.
- Design tokens file (§8). `.env` for USDA key + Supabase keys (server-side).
- **Done when:** app builds, DB migrates, a seeded test row reads back in the UI.

### Phase 1 — Food data layer (keystone)
- Server routes: `searchFoods(query)` (USDA) and `lookupBarcode(code)` (OFF).
- Normalization layer + cache into `Food`.
- Unit tests on normalization with known foods.
- **Done when:** searching "chicken breast" returns normalized results with correct
  macros AND micros; a real barcode resolves; tests pass. No UI required yet.

### Phase 2 — Logging
- Food search UI → pick food → choose serving/grams → add to a meal on a date.
- Day view lists entries grouped by meal with per-entry + running totals.
- Edit/delete entries.
- **Done when:** you can log a full day and totals are correct.

### Phase 3 — Dashboard (main page)
- Today's overview: macro rings/bars vs goals (kcal, protein, carbs, fat).
- **Micronutrient completeness**: each tracked micro shown as % of target, plus a
  single "profile completeness" score. Highlight gaps.
- Date switcher; quick-add shortcut.
- **Done when:** dashboard reflects logged data live and reads at a glance.

### Phase 4 — Goals
- Editable macro targets (manual; optionally suggest from profile + activity).
- Micronutrient targets: default to reference values (RDA/AI) by age/sex from
  profile, with per-nutrient override.
- "Looksmaxx" goal presets (§7) that adjust which micros are emphasized.
- **Done when:** changing goals updates the dashboard rings and micro targets.

### Phase 5 — Biometrics & health goals
- Manual entry: weight, sleep, water, measurements (waist/etc.), progress photos.
- Trend charts over time; simple goal lines (e.g. target weight).
- **Done when:** entries persist and trends render.

### Phase 6 — Polish
- Futuristic/minimal design pass (§8), PWA install + offline view, empty states,
  micro-interactions, haptics where available.
- **Done when:** it feels like a product, installs to home screen, looks intentional.

---

## 6. Micronutrient target logic

- Base targets on established reference intakes (RDA / AI) selected by the user's
  age + sex from `UserProfile`. Store as `{ min, max? }` per nutrient.
- Track at least: vitamins A, C, D, E, K, B-complex (thiamin, riboflavin, niacin,
  B6, folate, B12), and minerals calcium, iron, magnesium, potassium, sodium,
  zinc, copper, selenium, plus omega-3 if data allows.
- Show **min** (deficiency risk) and optionally **upper guidance** (don't massively
  overshoot fat-soluble vitamins / minerals like A, D, E, iron, zinc, selenium).
- Sodium is a *ceiling*, not a target to maximize.
- "Profile completeness" = share of tracked micros at/above their min for the day.

---

## 7. "Looksmaxx" goal presets

Presets are templates that re-weight which micros the dashboard emphasizes. They
adjust emphasis/targets within healthy ranges; they never recommend extreme
restriction or megadosing.

- **Skin health:** emphasize vitamin A, C, E, zinc, selenium, vitamin D, omega-3,
  and adequate protein. (Collagen synthesis leans on vitamin C + protein.)
- **Debloat:** emphasize potassium and magnesium adequacy, flag high sodium days,
  prompt adequate fiber + hydration (water biometric), surface very-high-sodium
  foods in the day view.
- **General wellbeing / complete profile:** all tracked micros weighted evenly to
  their reference min.

Each preset = a named set of nutrient weightings + any target adjustments + which
biometrics it surfaces (e.g. debloat surfaces water + sodium).

---

## 8. Design direction (futuristic / minimal)

- **Palette:** near-black or deep charcoal base, one cool accent (electric
  cyan/violet), generous negative space. Avoid clutter and heavy borders.
- **Type:** one clean geometric/grotesque sans (e.g. Inter, Geist, or similar);
  tight, confident hierarchy; tabular numbers for nutrient values.
- **Data viz:** thin concentric rings for macros; slim horizontal bars for micros;
  subtle glow/gradient on the accent only. Motion is quick and restrained.
- **Layout:** mobile-first, single primary action per screen, large tap targets.
- **Feel:** instrument-panel calm, not gamified noise.

---

## 9. Working with Claude Code (handoff notes)

- Keep this file in the repo as `SPEC.md` and reference it each session.
- **One phase per session.** Start each by stating the phase and its acceptance
  criteria, and ask for a short plan before code.
- For Phase 1, explicitly instruct: build the normalization layer + tests FIRST,
  prove it with sample foods in a script, *then* wire up search UI in Phase 2.
- Have it write migrations (never hand-edit the DB) and keep secrets in env.
- Ask for tests on the normalization layer and the nutrient math (grams scaling).
- Use a stronger model for the architecture-heavy phases (1, 4); a faster model is
  fine for UI assembly (2, 3, 5) and polish (6).
- Commit at the end of each working slice so you can roll back.

---

## 10. Risks / watch-outs

- **Unit conversions** (IU vs mcg for A/D/E; mg vs mcg) are the most common source
  of wrong micro values — cover with tests.
- **USDA rate limit** (~1k/hr): cache aggressively; consider bulk-hosting the
  dataset later for instant search.
- **OFF data quality** varies — show source and let entries be corrected/overridden.
- **Scope creep:** adaptive TDEE / "coaching" algorithms (MacroFactor's signature)
  are a v2. Ship logging + dashboard + goals + biometrics first.
- **Wellbeing framing:** keep targets food-first and balanced; avoid anything that
  nudges toward restriction or supplement megadosing.

---

## 11. Custom foods (manual entry + label scan)

Lets the user create a food when it isn't in USDA / Open Food Facts, or when the
found record has incomplete data. Custom foods are stored, reusable, and editable,
and they're the primary tool for closing micronutrient data gaps the user cares
about. Built in two parts: (A) manual entry, then (B) a label scanner that pre-fills
the manual form. Sequencing: this slice comes AFTER Phase 3 (dashboard) and BEFORE
Phase 4 (goals). Build Part A and prove it before Part B.

### Data approach
- Extend `Food.source` to a third value: `custom` (alongside `usda`, `off`).
- Custom foods use the SAME canonical `NutrientProfile` schema and live in the same
  `Food` + `NutrientProfile` tables as fetched foods — they flow through the existing
  logging path unchanged.
- `source_id` is a generated id. If the user reached custom entry after scanning a
  barcode that OFF didn't have, key the custom food to that barcode instead, so a
  future scan of the same product resolves locally.
- **Null discipline carries through:** the user fills in only what the label shows;
  every unfilled nutrient is stored as `null` (unknown), never `0`.

### Per-serving → per-100g (critical)
- Nutrition labels report values PER SERVING; internal storage is PER 100 g.
- The entry form collects: serving size in grams + the label's per-serving values.
  Convert to per-100g for storage using the existing scale helper (inverted).
- Internal storage stays per-100g for every food, custom included. Getting this
  backwards silently corrupts all custom-food math, so it must be unit-tested as a
  round-trip (enter per-serving + grams → store per-100g → log that serving → the
  original per-serving numbers come back out).

### Search integration
- Search checks local custom foods first, so once entered, a custom food appears
  instantly in future searches.
- Custom foods are editable after creation; edits re-run the per-100g conversion.

### Part A — manual entry
- Reachable from the add-food flow, and surfaced when a search returns nothing
  ("Can't find it? Create a custom food").
- Form fields: name; optional brand; serving size (g); macro fields; an expandable
  set of micronutrient fields (label-required micros shown first, full canonical list
  available). Validate values are non-negative.
- On save: convert to per-100g, store as `source='custom'` with a generated id, and
  return the new food straight into the add flow so it can be logged immediately.

### Part B — label scanner (accelerator, built on top of Part A)
- The scanner NEVER writes a food directly. It only pre-fills the Part A form, which
  the user reviews and corrects before saving. Part A works on its own regardless.
- Flow: take/upload a photo of a nutrition label → send the image server-side to a
  vision model (the Anthropic API) that returns structured JSON of the label's values
  (serving size + per-serving macros/micros) → pre-fill the Part A form → user
  confirms/edits → save.
- Prefer a vision model over raw OCR; nutrition-label OCR is unreliable on small text.
- Handle partial/unreadable labels gracefully: unread fields stay blank (→ null), and
  the user can fill them in manually. Confirmation is always required before save.

### Acceptance criteria
- Part A: create a custom food by typing a label; log it immediately; find it again in
  search; edit it; and confirm a logged serving shows the exact per-serving numbers
  entered (per-100g conversion correct, verified by unit test).
- Part B: photographing a real label pre-fills the form with correct values that can be
  edited, and saving produces a usable, loggable custom food.
```

---

## 12. Evidence-based looksmaxx presets

Upgrades the §7 presets from generic emphasis to targets grounded in published
evidence (meta-analyses / systematic reviews). Builds on the Phase 4 preset system:
presets = emphasized nutrient keys + bounded target nudges that can ONLY raise a min
or lower a ceiling, everything stays within RDA↔UL, and sodium is ceiling-only. This
section adds one new capability (ratio targets) and refines the Skin and Debloat
presets plus an optional new Clear-skin preset.

Sequencing: this is logic + small UI work (NOT pure styling). Do it after the current
frontend styling slice. Extends the existing preset-safety tests.

### New capability — ratio targets
- Add support for a derived "ratio target" alongside per-nutrient min/max: a target on
  the ratio of two nutrients' daily totals.
- First use: **potassium : sodium, by mass**, computed from the day's summed totals.
- It's a SURFACED metric (shown in the debloat focus strip), NOT folded into the
  headline completeness score — keep the score simple.
- Null handling: if either nutrient's daily total is null/unknown, show the ratio as
  "unknown", never a misleading number.

### Debloat preset (fastest-acting — effects in days)
Goal: reduce fluid retention / facial puffiness.
- **Potassium:** raise the min toward ~3,500 mg (WHO guidance). Never below the AI.
- **Sodium:** tighten the ceiling toward ~2,000 mg (WHO <2,000; AHA ideal 1,500).
  Stays ceiling-only. Soft note: don't crash below ~1,500 mg AI — very low sodium can
  paradoxically worsen retention.
- **Potassium:sodium ratio (NEW):** target potassium ≥ ~1.5× sodium by mass (reflects
  ~3,500 mg K / ~2,000 mg Na). Surface prominently in the debloat focus strip.
- **Hydration:** surface a water target (default ~2.5–3 L/day, or ~30–35 ml/kg
  bodyweight; adjustable). Adequate water reduces retention.
- Optional: flag high total sugar (refined carbs bind water) — see caveat below.

### Skin preset (slower — weeks to months)
Goal: skin quality, elasticity, barrier, clarity.
NOTE: most skin nutrients have upper limits, so "emphasize" mostly means **ensure the
RDA is met and surface these nutrients first**, NOT push them high. Only the safe
water-soluble / no-default-target ones get nudged up.
- **Vitamin C:** nudge min toward ~120 mg (water-soluble, safe; collagen cofactor).
- **Protein:** ensure adequate (collagen substrate) — already a macro; surface adequacy.
- **Omega-3 (EPA/DHA):** set a target (~250–500 mg/day); no default min exists, and it
  has the strongest dietary wrinkle/barrier evidence.
- **Zinc, vitamin A, vitamin E, selenium, carotenoids:** emphasize *hitting* RDA; flag
  if a day exceeds the UL. Do NOT push above RDA — more isn't better, and excess zinc
  blocks copper/iron absorption.
- **Hydration:** surface a water target (modest but real skin-hydration benefit).

### Clear-skin preset (NEW, optional — weeks)
Goal: fewer breakouts.
- **Zinc:** ensure RDA met (best-supported nutrient lever for inflammatory acne).
- **Sugar:** soft ceiling on total sugar (low-glycemic-load diets have moderate RCT
  support). CAVEAT: the app tracks total sugar, not added sugar or glycemic load, so
  this is an imperfect proxy — implement as a soft flag, not a hard rule, and don't
  heavily penalize whole-food sugars. (Future refinement: estimate glycemic load.)
- **Dairy:** intentionally NOT targeted — the evidence is too mixed.

### Safety guardrails (reinforced)
- Every adjustment stays within RDA→UL; presets can only raise a min or lower a ceiling
  (existing Phase 4 invariant); sodium never gets a min.
- Flag UL exceedances for fat-soluble vitamins (A/D/E) and zinc/selenium/iron.
- Food-first: targets describe food intake, not a prompt to take supplements.
- Optional honest-timeline UI copy: debloat = days, clear skin = weeks, skin
  elasticity/collagen = months. Set realistic expectations rather than overpromising.

### Evidence basis (brief, for traceability)
- Fluid retention & Na:K — sodium expands extracellular fluid volume; a higher
  potassium:sodium ratio is associated with faster edema resolution. (Circulation;
  PubMed K:Na & edema; low-Na/high-K BP reviews.)
- Skin ageing — 2025 meta-analysis of 61 studies: collagen, omega-3/lipids, and
  polyphenols reduce wrinkles; carotenoids/collagen/lipids/polyphenols map to
  redness/elasticity/pigment/barrier. Key skin nutrients: vit A/C/D/E, zinc, omega-3/6,
  polyphenols, copper, selenium, silicon. (J Physiol Anthropol 2025; Nutrients review.)
- Acne — high glycemic load associated with acne severity (RCT-supported, JAAD 2022;
  mixed in a small 2025 meta); zinc supplementation reduces inflammatory papules
  (meta-analysis, 25 studies). Dairy mixed.
- Hydration — modest skin-hydration/elasticity benefit, mainly in low-baseline
  drinkers. (Skin Res Technol systematic review, 2018.)

### Acceptance criteria
- The goals system supports a potassium:sodium ratio target, computed from daily totals,
  surfaced in the debloat focus strip, with null handling.
- Debloat, Skin, and the new Clear-skin presets apply the adjustments above, all
  provably within RDA→UL (extend the preset-safety tests to cover them).
- Toggling any preset updates the dashboard emphasis and the debloat focus strip live,
  consistent with Phase 4.

## 13. Weekly Wrapped + adaptive macro coaching

A weekly "Wrapped"-style recap that pulls the whole app together — wins, progress
photos, and weight/sleep/macro/micro trends — leads with what went well, then offers
a few constructive nudges, including (Part B) MacroFactor-style adaptive macro
suggestions based on the week's weight trend vs the user's goal. Also becomes the home
for the ongoing progress graphs.

This REPLACES the idea of in-the-moment "implications" popups: the per-nutrient
over/under color flags stay as quiet dashboard markers, and all the educational /
improvement feedback is batched into this calmer, more motivating weekly recap.

Build in two parts: Part A (aggregation + progress graphs + the recap, NO adaptive
coaching) first; Part B (the adaptive macro algorithm) second, on its own, with tests.
Builds on §12 (targets / ratio / ULs) and Phase 5 (biometrics, photos).

### Shared: weekly aggregation layer (pure lib, tested)
For a given date range, compute from EXISTING logged data (no new storage):
- Per-day: macro totals + % of goal; micro completeness %; which nutrients ran
  under-min or over-UL (this is the "background note" the circle flags feed).
- Weight: a SMOOTHED trend (moving average or linear regression — never raw
  first/last points) + net change over the range.
- Averages: sleep, water; logging adherence (days logged ÷ days).
- Streaks & counts: days hitting protein/calorie goal, consecutive logged days.
- K:Na ratio average; days over the sodium ceiling.
Pure functions over fetched data, unit-tested. Feeds both the progress graphs and the
Wrapped so the math lives in one place.

### Part A — Progress area + Weekly Wrapped
**Progress graphs (folds in the earlier "progress tab" idea):** a Progress area with
over-time line charts — weight (smoothed), sleep, macro completion %, micro
completeness % — with a range selector. Reuse the existing dependency-free SVG LineChart.

**Weekly Wrapped recap:** a card/slide sequence (Spotify-Wrapped style) for the past
7 days, openable anytime, with a gentle "your week is ready" entry point at the week
boundary. Sections, in order:
1. **Opener** — "Your week, [range]" + one headline stat (e.g., logged X/7 days).
2. **Wins first** — streaks, goals hit, best completeness day, weight progress toward
   goal. ALWAYS lead here.
3. **Progress photos** — the week's photos together; optional side-by-side vs the
   prior week.
4. **The numbers** — weight trend, avg sleep, water, macro %, micro completeness %,
   K:Na ratio.
5. **Improve** — 1–3 constructive nudges, wins-first framing (e.g., "your sodium ran
   about 2× your potassium — a few more potassium-rich foods would balance it").
   Never guilt; phrase as "try", never "you failed".
6. **Optional week grade** — a simple, encouraging composite (logging consistency +
   goals hit + completeness). Absorbs the earlier "overall score" idea. Motivating by
   design — no harsh/punitive feel.

### Part B — Adaptive macro coaching (the brain of "Improve")
MacroFactor-style suggestions to adjust macros based on weight trend vs goal.

**New concept — goal mode + target rate** (small Goal addition):
- `mode` ∈ { cut, maintain, lean_bulk }.
- `targetRate` — e.g., %/week (cut) or lb/week (lean_bulk). Sensible defaults
  (cut ~0.5%/wk; lean_bulk ~0.25–0.3 lb/wk).

**Algorithm — estimate expenditure, then suggest:**
1. Over a trailing window (≥1–2 weeks): average daily calories logged + smoothed
   weight change.
2. Estimate TDEE ≈ avg daily intake − (energy of weight change ÷ days)
   (~3,500 kcal/lb, ~7,700 kcal/kg).
3. New calorie target = estimated TDEE + the surplus/deficit implied by the goal rate.
4. Distribute: keep the protein target, apply the calorie change to carbs/fat.
5. Present as a SUGGESTION: "Based on your trend + [goal], consider [new targets].
   Apply / Not now." NEVER auto-apply.

**Anti-noise / trustworthiness (make-or-break):**
- Use the SMOOTHED weight trend, never raw endpoints — daily weight bounces from
  water/sodium/food volume and would whipsaw the targets.
- Require enough data first: ≥1 full week of weights AND minimum logging adherence
  (e.g., ≥5 logged days); otherwise show "not enough data yet" rather than guessing.
- Cap each adjustment (e.g., ≤ ±200–250 kcal or ±10% per week) to prevent whipsaw.

**Safety guardrails (required):**
- Never suggest a calorie target below the user's estimated BMR (Mifflin–St Jeor),
  and never below a hard sane floor.
- Clamp goal rate to healthy ranges (loss ≤ ~1%/wk; lean-bulk ≤ ~0.5 lb/wk); warn if
  the user requests something more aggressive.
- Suggestions only — the user approves before any target changes.
- General guidance, not medical/clinical advice.

### Wellbeing & framing guardrails (whole feature)
- Lead with wins; frame every improvement as a gentle "try", never a failure.
- No streak-shaming or pressure that could drive obsessive logging; a missed day is fine.
- The week grade (if used) is encouraging by design — never punitive.
- Adaptive suggestions support the user's chosen, sustainable goal; the floors/caps
  above keep the feature from enabling aggressive restriction.
- Nothing here is medical advice.

### Data model additions
- `Goal`: add `mode` (cut | maintain | lean_bulk) and `targetRate`. Default maintain.
  Editable on /goals.
- No other schema changes — everything else is computed from existing logs /
  biometrics / photos.

### Acceptance criteria
- **Part A:** the Progress area renders over-time charts from the aggregation layer;
  the Weekly Wrapped shows wins, the week's photos, the numbers, and constructive
  nudges for the last 7 days; the aggregation layer is unit-tested.
- **Part B:** with a goal mode + rate set and ≥1 week of data, the recap surfaces a
  sound, smoothed adaptive macro suggestion within the safety floors/caps that I can
  apply or decline; with insufficient data it clearly says so; the algorithm and its
  guardrails are unit-tested.
