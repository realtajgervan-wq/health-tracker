# New features

## Branch `planner-v2` (on top of `goal-onboarding-scan`), not pushed

| Commit | Part |
|---|---|
| `a62d36e` | 1. Smarter planner engine (muscle-gain focus) |
| `3322853` | 2. Interactive, personal onboarding |

Checks before each commit: lint, tsc, `vitest run` (538 tests), `next build`.
**No migration.** The name and the planner extras (lifting days, experience,
protein choice) are kept on the device, like the other planner prefill, and
cleared on sign out.

### 1. Planner engine (`src/lib/goals/plan.ts`)
- **New inputs:** training experience (under 1 year / 1–3 / 3+), lifting days
  a week, and protein base (current weight, goal weight or a lean estimate).
- **Muscle-gain pace by experience** (common coaching guidance, labelled as
  such, not trial results). The default is the middle of each band.
  - Under 1 year: about 1–1.5% of bodyweight a month.
  - 1–3 years: 0.5–1%.
  - 3+ years: 0.25–0.5%.
  - The weekly caps (gain 0.5%, loss 1%) are shown as safety limits only.
    They are never the default.
- **Surplus** is sized from the pace (about 7,700 kcal per kg) and shown as a
  percentage of maintenance.
- **Protein is a range, never one number.**
  - Three presets plus a slider: Evidence minimum (0.73 g/lb ≈ 1.6 g/kg),
    Recommended (0.9 g/lb), and High (1 g/lb).
  - It can be based on goal weight.
  - The copy says plainly that above about 1.6 g/kg, trials haven't shown
    extra muscle, and that going up to about 1 g/lb mostly costs money and
    fullness.
- **Fat and carbs:** fat is at least ~0.3 g/lb and 20% of calories (default
  ~0.4 g/lb or 25%). Carbs fill the rest, with ~2 g/kg kept for lifters when
  there's room. The split changes with goal and pace.
- **Projection:** the curve slows as training age grows. It has a slower and
  faster band, the time to goal as a range ("About 6–13 months"), and the
  lean share as a range. It is labelled an estimate that the weekly coach
  refines from real logs.
- **"Why these numbers":** every item is tagged as one of these:
  - **Research**, citing only papers I checked:
    - Mifflin & St Jeor 1990, for maintenance
    - Morton et al. 2018 (Br J Sports Med), for protein
    - Hall 2008, for "7,700 kcal per kg is only an approximation"
  - **Common coaching guidance**, for pace bands, activity factors, the
    1 g/lb ceiling, and the fat and carb rules
  - **How this app works**, for the safety limits
- **Guardrails kept:**
  - Under 18 gets maintenance only.
  - Calories stay at or above 1,500 for men, 1,200 for women, and never
    below BMR.
  - No loss goal under BMI 18.5, and no loss plan when you're already under
    it.
  - A test checks the copy for shame words, loss framing and appearance
    promises.
  - The not-medical-advice note stays.
  - New: if the calorie floor sits at or above maintenance, a loss plan holds
    steady and says so, instead of quietly becoming a surplus.
- **One protein floor everywhere:** the BMI-30 reference-weight rule is now
  one shared helper, so the planner, the saved goal and the adaptive coach
  always agree.

### 2. Onboarding (`/welcome`, and Goals → Update my goal → `/plan`)
- **One question per screen:** goal → name → age → sex → height and weight →
  activity → training → (goal weight → pace → protein) → your plan → summary.
- **Branching:**
  - Building muscle asks about experience and gets a monthly pace.
  - Losing fat gets a weekly pace and is never asked about experience.
  - Recomp skips weight goals.
  - Just track skips weight goals and pace.
  - Under 18 always gets the maintenance version, whatever goal was picked
    first, in the same warm tone.
- **Tap-first inputs:** big − / + steppers (hold to repeat, or tap the number
  to type), choice rows and chips. Defaults are sensible, and Continue
  accepts a stepper you didn't touch.
- **Each answer is reflected back,** e.g. "155 lb, lifting 4 days a week,
  aiming for 170 lb. That's a solid, realistic target." A far-off goal gets
  an honest "That's a big goal…".
- **Live preview dock:** a calorie ring split by macro, P/C/F and a projection
  spark. It fills in once your body numbers are in, and every later answer
  updates it. The pace slider changes the date range, chart and explainer
  instantly.
- **"Your plan" reveal:** the ring animates in, the macros count up, the
  projection band draws, and "Why these numbers" is one tap away.
- **Summary:** tap any answer to change it (Done brings you back), adjust
  every macro (Reset restores the recommendation), then **Save my plan**.
- **Navigation and motion:**
  - Thin progress line.
  - Slide transitions follow direction.
  - Back always keeps your answers.
  - Reduced motion turns the animation off.
- **Resume:** leave mid-way and the next visit picks up where you were,
  saying "Welcome back, Sam" with a **Start over** button. Drafts last 14
  days and are cleared on save and on sign out.
- **Existing accounts** are never sent through it. They reach it from Goals →
  Update my goal, prefilled from their profile and last plan.

### Test on your phone (planner-v2)
1. Sign up a test account. `/welcome` starts on "What's your main goal?".
   Pick **Build muscle**, enter a name, then use the steppers (try holding
   +).
2. On height and weight, check that the dock at the top fills in. On
   training, pick 4 days and "Under 1 year", and read the reflection.
3. On goal weight, step it up and watch the small chart and the "realistic
   target" line change. On pace, drag the slider and check that the months,
   surplus %, card and chart all move together.
4. On protein, tap the three presets and **Goal weight**.
5. On the reveal, open **Why these numbers**. Check the Research and
   coaching tags and that the links open.
6. On the summary, tap **Activity**, change it, tap **Done**, then edit
   Protein, then **Save my plan**. Check that Today shows the new targets.
7. Close Safari halfway through a fresh onboarding and reopen `/welcome`.
   It should say "Welcome back" and keep your answers.
8. Try age **16**: no goal weight or pace screens, and a maintenance plan.
   Try **Lose fat**: a weekly pace, and no experience question.
9. In iOS Settings → Accessibility → Motion, turn on Reduce Motion and check
   that everything is still readable with no sliding.

---

## Branch `goal-onboarding-scan`


Three commits on top of `main` (c8f87a7), not pushed:

| Commit | Part |
|---|---|
| `0d29eb7` | A. Goal-based onboarding and targets |
| `64f553f` | B. Barcode scanning (Open Food Facts) |
| `ed7c483` | C. Nutrition label from a photo |

Checks before every commit: lint, tsc, `vitest run` (505 tests), `next build`.

## What shipped

### A. Goal-based onboarding and targets
> Superseded on `planner-v2` by the engine and onboarding above.

- **Where:** new accounts land in the planner (`/welcome`). Existing accounts
  aren't pushed through it; it's under **Goals → Update my goal** (`/plan`), and
  Settings → Macro targets → **Recalculate from my goal**.
- **Questions:** age, sex, units, height, weight, activity (or **I know my
  maintenance calories**), lifting (how often), goal (lose / maintain / gain),
  goal weight, and pace (Slow / Moderate / Fast plus a slider).
- **Engine** (`src/lib/goals/plan.ts`, pure and unit-tested):
  - Maintenance is Mifflin-St Jeor × your activity factor.
  - Calories are maintenance ± your pace, at 7,700 kcal per kg.
  - Protein is 1.6–2.2 g/kg, higher on a cut and when you lift. Above BMI 30 it
    uses a reference weight instead of your full weight.
  - Fat is at least 0.7 g/kg, and carbs fill the rest.
  - Sanity check: a 175 lb man who lifts 3–4×/week and is gaining gets 159 g
    protein, 405 g carbs and ~3,010 kcal.
- **Guardrails:**
  - Under 18 gets maintenance only (no goal weight, no pace).
  - Pace is capped at 1%/week for loss and 0.5%/week for gain, and the cap is
    shown under the slider.
  - Calories never go below 1,500 for men, 1,200 for women, or your BMR.
  - No loss plan with a goal weight under BMI 18.5. You get a kind note and a
    one-tap "use the lowest healthy weight".
  - Copy is checked by a test for shame and appearance words, and the "not
    medical advice" note is kept.
- **Explainer cards** change as the pace moves:
  - faster gain means more fat
  - slower is leaner but takes longer
  - why protein is where it is
  - what carbs and fat do
- **Time to goal:** a weekly projection chart, labelled as an estimate that
  sharpens as you log.
- **Your own targets:** "Recommended" vs "Yours" with sliders. Moving a macro
  re-sums the calories live, and **Reset** puts the recommendation back. They
  can't go below the calorie, protein or fat floors, and they save as your
  targets.
- **Fix along the way:** the Goals journey had read the lean-bulk pace as
  lb/week while the coach read it as %/week. Both now read %/week.

### B. Barcode scanning (no key needed)
- **Scan button** next to search in the add-food sheet. It decodes in the
  browser with **@zxing/browser** (a new dependency, loaded only when the camera
  opens), because Safari has no BarcodeDetector.
- **Formats:** EAN-13, EAN-8, UPC-A and UPC-E. Every form of a code is tried
  (12 ↔ 13 digits, short UPC-E expanded), so Canadian and US products resolve.
  It looks first at your own food for that code, then the shared cache, then
  the Open Food Facts world database.
- **Camera problems:** permission denied, no camera, camera busy, insecure page
  and unsupported browser each get a plain explanation. You can always type the
  barcode instead.
- **Not found** (or found without nutrition facts): a clear screen with **Add it
  yourself**. You can enter the numbers by hand, or take a label photo (Part C).
  It's saved as **your private food for that barcode**, so your next scan finds
  it, and nobody else ever sees it.

### C. Nutrition label from a photo
- **Route:** `/api/foods/label`.
  - It sends the photo to **Claude Opus 5.5** (`claude-opus-5-5`, low effort,
    with an automatic fallback if a request is declined), constrained to a
    strict schema.
  - The schema covers the serving size and every nutrient the app tracks
    (calories, protein, carbs, fat, sugar, fibre, saturated fat, sodium,
    vitamins, minerals…).
  - Values shown only as a %DV are left blank rather than guessed.
- **Review before saving:** the numbers fill the custom-food form for you to
  check, with notes such as "the label is in mL, enter grams" or "calories don't
  add up with the macros". **Nothing is saved until you tap Save.** Scanned
  foods are private to your account.
- **Limits and handling:**
  - Signed out gets a 401.
  - JPEG/PNG/WebP only, checked from the file's bytes.
  - 4 MB max; the browser shrinks the photo to about 1600 px first.
  - **30 reads per person per day.** A failed read doesn't count.
- **The photo is never stored:** it's held in memory for the one call, then
  dropped.
- **Without the key:** the photo option is hidden and manual entry works.

## What needs `ANTHROPIC_API_KEY` in Vercel

Only Part C. In Vercel → Settings → Environment Variables, add
`ANTHROPIC_API_KEY` for Production (and Preview if you test there), then
redeploy. It's server-only: **don't** add a `NEXT_PUBLIC_` copy. Parts A and B
need nothing new.

## Migration

**One additive migration: `20261204180000_label_scans`. It is not applied.**
- It creates a `label_scans` table (id, user_id, created_at), with RLS on, to
  back the 30-a-day limit.
- It stores no images or nutrition data.
- Apply it with `npx prisma migrate deploy` after a backup (DEPLOY.md, section B).
- Until it's applied, the limit is counted per server instance, so it's looser
  but still on.

## Test on your phone

**Goal planner**
1. Open **Goals → Update my goal**. Your age, height, weight and units are
   prefilled, and the tab bar is hidden.
2. Pick **Gain**. Drag the pace slider from Slow to the end:
   - the explainer card changes ("Faster, with more fat")
   - the "Capped at 0.5%…" line is shown
   - the time-to-goal estimate shortens
3. Pick **Lose** with a goal weight far below a healthy weight. Check that the
   note is kind and that **Use … lb** fills in the lowest healthy goal.
4. On **Your daily targets**, drag Protein up. Check that the calories go up
   live, "rec." appears, and **Reset** brings it back. Save, then check Today
   and Settings show the new targets.
5. Try age 16. Only **Maintain** is selectable, and there's no pace step.
6. With a new account (or after signing up a test email), check that
   `/welcome` is the planner and that **Skip setup for now** works.

**Barcode**
1. Add food → barcode button → allow the camera. Scan something from your
   pantry, ideally a Canadian product. It should land on the serving step.
2. Scan or type a code that isn't in Open Food Facts → **Enter the numbers** →
   save. Then scan it again: it should find your food straight away.
3. In iOS Settings › Safari › Camera, set access to Deny, reopen the scanner,
   and check the "Camera access is off" message and the type-it box. Set it
   back afterwards.

**Label photo** (after adding the key and redeploying)
1. Add food → **Create custom food** → **Fill from a photo of the label**.
   Take a photo of a Nutrition Facts table.
2. The fields fill in with an accent outline. Check them against the label,
   fix anything, then **Save**. Nothing should save before that tap.
3. Try a blurry photo, or a photo of something that isn't a label. You should
   get a friendly "try again" and nothing saved.
4. Scan an unknown barcode → **Take a photo of the label**. The form opens
   already reading the photo, and the saved food is linked to that barcode.

## Notes
- **New dependencies:** `@zxing/browser` + `@zxing/library` (Part B) and
  `@anthropic-ai/sdk` (Part C). `npm audit` shows only findings that were
  already there before this branch; none come from these packages.
- **npm cache:** some files in your `~/.npm` cache are owned by root, so
  `npm install` failed with EACCES. I installed with a temporary cache instead
  of using sudo. To fix it for good: `sudo chown -R 501:20 ~/.npm`.
- **Lifting frequency and own-maintenance** are remembered on the device as
  prefill for the planner. They aren't stored in the database, which avoided a
  migration for Part A.
