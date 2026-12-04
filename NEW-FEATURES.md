# New features (branch `goal-onboarding-scan`)

Three commits on top of `main` (c8f87a7), not pushed:

| Commit | Part |
|---|---|
| `0d29eb7` | A. Goal-based onboarding and targets |
| `64f553f` | B. Barcode scanning (Open Food Facts) |
| `ed7c483` | C. Nutrition label from a photo |

Checks before every commit: lint, tsc, `vitest run` (505 tests), `next build`.

## What shipped

### A. Goal-based onboarding and targets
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
