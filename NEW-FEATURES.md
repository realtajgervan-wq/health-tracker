# New features

## Branch `timeline-log` (from `main`, with `planner-v2` merged in), not pushed

| Commit | Part |
|---|---|
| `ee019c7` | A. Time-based log: timeline, eating moments, move and copy |
| `c882f33` | B. Add sheet (Search, Scan, Quick add, Photo of label) and quick add |
| `4635d4f` | C. Food icons |
| merge | `planner-v2` (and `goal-onboarding-scan`) merged in: the camera scanner and label reader now sit in this add sheet |

Checks before each commit: lint, tsc, `vitest run` (721 tests; 818 after the merge), `next build`.

### Migrations to apply (not applied; details in DEPLOY.md)

All are additive. `npx prisma migrate deploy` applies them in this order:

0. `20261204180000_label_scans` (from `goal-onboarding-scan`): the label
   reader's daily limit table.
1. `20261205090000_log_logged_at`
   - Adds `log_entries.logged_at` and backfills it. If the entry was created
     on the day it's logged to, it uses `created_at`. Otherwise it uses a
     typical time for its old meal: breakfast 8:00, lunch 12:30, snack 15:30,
     dinner 18:30.
   - **It assumes `America/Toronto`.** Change that one string first if your
     entries were logged in another time zone.
2. `20261205100000_quick_add_food`: adds `'quick'` to `FoodSource`. An enum
   value can't be removed later, so this one is permanent.
3. `20261205110000_food_category`: adds a nullable `foods.category` column.
   It needs no backfill.

The code needs migrations 1 and 2 before it runs. Migration 3 can be applied
before or after.

### A. Time-based log
- **Every entry has a time.** It's stored as local wall-clock time on the
  entry's day.
  - The meal column stays, but nothing asks for a meal any more.
  - The meal is worked out from the time: before 10:30 is breakfast, before
    15:00 lunch, before 17:00 a snack, and before 21:30 dinner.
  - Older clients that still send only a meal get that meal's typical time.
- **Today shows a timeline** in time order, with the time on each row.
  - Entries close together (within 45 min of each other, 90 min from first
    to last) form an **eating moment**.
  - A moment has a soft label (Morning, Midday, Afternoon, Evening, Late
    evening), its time span and its total.
- **Tap an entry** to open a sheet. From there you can:
  - Change the amount.
  - Change the time, with a time picker and "Now / 15 min / 30 min / 1 hr /
    2 hr ago" chips.
  - **Move** it to another time or day.
  - **Copy** it to another time or day.
  - **Log again** now (today only).
  - **Delete** it (tap twice).
- **Tap a moment's label** to copy or move the whole meal ("Copy this meal
  to…") or log it again.
  - The first item lands at the chosen time and the rest keep their spacing.
- **API:**
  - `PATCH /api/log/[id]` accepts `loggedAt`, which moves the entry, and
    may also change its day.
  - `POST /api/log/move` and `POST /api/log/copy` take `{ ids, loggedAt }`.
    Each is all-or-nothing in one transaction.
  - Every route checks sign-in and only touches the signed-in user's rows.
    Isolation tests prove user B can't move or copy user A's entries, alone
    or mixed in with B's own.

### B. Add sheet and quick add
- **The + button opens the add sheet on any screen**, without leaving the
  page.
  - It logs onto the day you're looking at.
  - At the top is **When**, which defaults to now; tap it for the time wheel.
  - Below that: **Search**, **Scan barcode**, **Quick add** (rocket), and
    **Photo of label**. The label option only shows when the label reader is
    enabled (`ANTHROPIC_API_KEY` set on the server). It opens the camera and
    fills a new custom food from the photo, for you to check and save.
  - Recent chips still log in one tap, with Undo.
  - The keyboard stays down until you tap Search, so the choices aren't
    hidden.
- **Quick add:** type calories, and optionally protein, carbs, fat, a name
  and a time, then save. That's two taps.
  - "Use N", next to the macros, fills calories in from the macros
    (4/4/9 kcal per gram).
  - If the two are more than 20% and 50 kcal apart, a gentle note shows the
    macro total and mentions fibre, alcohol and rounding.
  - It's stored as a log entry backed by a private, hidden quick-add food.
    Vitamins and minerals are stored as unknown, not zero.
  - It never shows in search, custom foods or Recent.
  - The timeline shows "Quick add" (or the name you gave it) with the rocket.
  - Tap it to edit the numbers.
- **Scan barcode** is the camera scanner from `goal-onboarding-scan` (works
  in iPhone Safari; the digits can be typed too). A found product goes to the
  serving step; a missing one offers **Add it yourself**, by hand or from a
  label photo, saved as your private food for that barcode.
- Labels in the logging screens are now sentence-case sans, not mono caps.

### C. Food icons
- Each food gets an icon from rules in `src/lib/food/icons.ts`. No AI is
  involved.
  - Rules are checked top to bottom, and the first matching word in the
    food's name wins.
  - If the name doesn't match, the source category decides: USDA's food
    category or Open Food Facts' category tags.
  - Otherwise the food gets a fork and knife.
- There are 48 kinds, drawn as thin-stroke lucide glyphs plus two drawn to
  match (potato, raw cut), each in a small glass circle.
- Raw meat, cooked chicken and fish each get their own icon.
- Matching ignores accents and handles plurals and French shelf names
  (poulet, œufs, pâtes, fromage, croustilles…).
- **To add a rule:** add the word to the right list, or add a new rule above
  the more general one it should beat. Then add a sample to
  `src/lib/food/__tests__/icons.test.ts`, which already has 180+ foods,
  including Canadian grocery items.
- Icons show on every timeline row, in the entry and moment sheets, and in
  search results.

### Test on a phone
1. **Timeline:** log three foods within a few minutes of each other. They
   should group into one moment with a soft label. Log one 2 hours later; it
   should start a new moment.
2. **Time:** tap +, tap **When**, pick 7:30 am, and add a food. It should
   land in the morning, and the toast should say the time.
3. **Edit:** tap an entry and change the grams. Tap **30 min ago** and save.
   The row should move to its new place.
4. **Move:** tap an entry, then **Move**, then **Yesterday**, then pick a
   time, then confirm. It should leave today. Tap the date and go back a day
   to find it at that time.
5. **Copy a meal:** tap a moment's label, then **Copy to…**, then
   **Tomorrow**. Go to tomorrow: all the items should be there, with the same
   spacing.
6. **Quick add:** tap +, then **Quick add**. Type 380, then 32 / 45 / 9.
   Change calories to 200; the gentle note should appear. Tap **Use 389**,
   then add. The timeline should show the rocket. Tap the entry and edit the
   numbers.
7. **Scan:** tap +, then **Scan barcode**, allow the camera, and scan a real
   package (e.g. a Canadian cereal box). It should go to the serving step.
   Then type a made-up code; it should offer **Add it yourself**.
8. **Photo of label** (only with `ANTHROPIC_API_KEY` set): tap +, then
   **Photo of label**, and photograph a Nutrition Facts table. The custom
   food form should fill in for you to check and save.
9. **Icons:** search "chicken breast raw", "salmon", "kraft dinner",
   "coffee crisp" and "lait". Each should get a sensible icon in the results
   and on the timeline.
10. **Undo:** add a Recent chip and tap **Undo** in the toast. The entry
   should disappear.
11. **Two accounts (if you have a second one):** entries, quick adds and
    copies never show up in the other account.

### Merging `planner-v2`
- The add sheet keeps this branch's layout. planner-v2's search-bar scan
  button became the **Scan barcode** option, and its label reader is reached
  from **Photo of label** as well as from the custom food form and a
  not-found barcode.
- This branch's stand-in scanner (typed digits plus BarcodeDetector) and its
  label-reader probe were removed in favour of planner-v2's.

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
1. **+** → **Scan barcode** → allow the camera. Scan something from your
   pantry, ideally a Canadian product. It should land on the serving step.
2. Scan or type a code that isn't in Open Food Facts → **Enter the numbers** →
   save. Then scan it again: it should find your food straight away.
3. In iOS Settings › Safari › Camera, set access to Deny, reopen the scanner,
   and check the "Camera access is off" message and the type-it box. Set it
   back afterwards.

**Label photo** (after adding the key and redeploying)
1. **+** → **Photo of label** (or **Create custom food** → **Fill from a photo of the label**).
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
