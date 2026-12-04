# Health Tracker

A mobile-first nutrition and body-tracking app. It logs macros **and** the full micronutrient profile, then coaches your targets from your own weight trend. Built as an installable PWA.

> Personal project. General information only, not medical or nutrition advice.

## What it does

- **Food logging.** Search ~380k foods from USDA FoodData Central (full micronutrients) and Open Food Facts (barcodes, packaged foods), or add your own custom foods.
- **Dashboard.** A 270-degree calorie gauge, macro gauges, and a micronutrient completeness readout with gaps listed first and ceiling nutrients (like sodium) tracked separately.
- **Goals.** Macro and micronutrient targets derived from RDA by sex and age, with presets (Debloat, Skin, Clear skin) and manual overrides that always win.
- **Biometrics.** Weight, sleep, water, body measurements, and private progress photos.
- **Progress and Weekly Wrapped.** Smoothed weight trend, streaks, and a wins-first weekly recap with at most three constructive nudges.
- **Adaptive macro coaching.** Pick cut, maintain, or lean bulk, and the app suggests calorie and macro changes from your actual trend. It only suggests. You choose whether to apply.

## The interesting engineering

**Nutrition data**
- USDA and Open Food Facts are normalized into one canonical per-100g `NutrientProfile`.
- Unknown is never zero. A missing nutrient stays `null`, is excluded from completeness scoring, and coverage is tracked separately.
- Potassium to sodium is computed as a ratio of weekly totals, not a mean of daily ratios.

**Coaching engine** (`src/lib/progress/coach.ts`, pure and unit-tested)
- Works from the smoothed weight trend (least-squares fit), never raw endpoints.
- Needs at least 4 weigh-ins across 7+ days and 5+ logged days, otherwise it says "not enough data yet".
- Estimates TDEE as average intake minus the energy implied by the smoothed weight change.
- Guardrails, applied in order: clamp the requested rate (cut up to 1% of bodyweight per week, lean bulk up to 0.5%), cap each change at the smaller of 250 kcal or 10% per week, then floor at the larger of Mifflin-St Jeor BMR or 1,200 kcal. The floor always wins.
- Protein is held fixed (and floored at 1.6 g/kg for cut and lean bulk); carbs and fat absorb the change.

## Tech stack

- Next.js 16 (App Router) and TypeScript
- Tailwind CSS v4
- Prisma 7 with `@prisma/adapter-pg` on Supabase Postgres
- Supabase Storage (private bucket, server-signed URLs) for progress photos
- TanStack Query
- Hand-rolled SVG gauges and charts (no chart library)
- Vitest

## Getting started

You need Node 20+, a Supabase project, and a free [USDA FoodData Central API key](https://fdc.nal.usda.gov/api-key-signup).

```bash
git clone https://github.com/realtajgervan-wq/health-tracker.git
cd health-tracker
npm install
cp .env.example .env.local   # then fill in the values
npx prisma generate
npx prisma migrate deploy
npm run dev
```

Open http://localhost:3000 and create an account. Each account's data is private to it (Supabase Auth; see `DEPLOY.md` for the dashboard settings, env vars and deploy order).

Run the tests with `npx vitest run`.

### Environment variables

See `.env.example`. You need:

| Variable | What it is |
|---|---|
| `DATABASE_URL` | Supabase **pooled** connection string (port 6543, `?pgbouncer=true`). Used at runtime. |
| `DIRECT_URL` | Supabase **direct** connection string (port 5432). Used for migrations. |
| `USDA_API_KEY` | api.data.gov key for FoodData Central. |
| `SUPABASE_URL` | Your Supabase project URL. |
| `SUPABASE_SECRET_KEY` | Server-only Supabase secret key (never expose to the browser). |

Progress photos need a private storage bucket. Run `scripts/setup-storage.ts` once to create it.

### Deploying

The app deploys to Vercel as-is. Add the five environment variables above in the Vercel dashboard (values without quotes), and make sure `DATABASE_URL` is the pooled URL, since serverless functions need the pooler.

## Project structure

```
src/
  app/            Pages and API routes (/, /log, /goals, /progress, /biometrics)
  components/     UI: dashboard, log, goals, biometrics, progress, shared gauge primitives
  lib/
    food/         USDA + Open Food Facts clients and normalization
    goals/        RDA tables, presets, derived metrics, completeness scoring
    progress/     Weekly aggregation, Wrapped, adaptive coaching
    biometrics/   Weight, sleep, water, measurements, photos
prisma/           Schema and migrations
scripts/          One-off setup scripts
SPEC.md           Full product spec
DESIGN.md         Visual design brief
```

## Design

Dark instrument-panel look: charcoal surfaces, a single cyan accent used as a state signal, tabular monospaced readouts, and motion that reflects data. See [DESIGN.md](DESIGN.md) for the full brief.

## Status

Single-user by design: there is no sign-in yet, and the schema is auth-ready. Native Apple Health sync and a nutrition-label scanner are deliberately out of scope for now.

## Data sources and attribution

- [USDA FoodData Central](https://fdc.nal.usda.gov/), public domain (CC0).
- [Open Food Facts](https://world.openfoodfacts.org/), database under the [ODbL](https://opendatacommons.org/licenses/odbl/1-0/); attribution required.
