# New features

## Branch `timeline-log` (from `main`), not pushed

| Commit | Part |
|---|---|
| `ee019c7` | A. Time-based log: timeline, eating moments, move and copy |
| `c882f33` | B. Add sheet (Search, Scan, Quick add, Photo of label) and quick add |
| `4635d4f` | C. Food icons |

Checks before each commit: lint, tsc, `vitest run` (721 tests), `next build`.

### Migrations to apply (not applied; details in DEPLOY.md)

All three are additive. Apply them in order with `npx prisma migrate deploy`:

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
    **Photo of label**. The label option only shows when the server says the
    label reader is enabled.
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
- **Scan barcode (on this branch):**
  - Type the digits under the bars, on any phone.
  - Or use the camera, where the browser has the Shape Detection API: Chrome
    on Android, yes; iPhone Safari, not today.
  - The product comes from Open Food Facts. If it's missing, the sheet offers
    to create a custom food.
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
7. **Scan:** tap +, then **Scan barcode**, and type a real barcode from a
   package (e.g. a Canadian cereal box). It should go to the serving step.
   Then try a made-up code; it should offer a custom food.
8. **Icons:** search "chicken breast raw", "salmon", "kraft dinner",
   "coffee crisp" and "lait". Each should get a sensible icon in the results
   and on the timeline.
9. **Undo:** add a Recent chip and tap **Undo** in the toast. The entry
   should disappear.
10. **Two accounts (if you have a second one):** entries, quick adds and
    copies never show up in the other account.

### Not on this branch
- The barcode **camera scanner** and the **label photo reader** are on
  `goal-onboarding-scan` / `planner-v2`, not `main`.
  - Here, Scan barcode is typed digits plus the camera on browsers that
    can read barcodes natively.
  - Photo of label only appears if `/api/foods/label` says it's enabled. On
    this branch it never is.
  - Expect a merge conflict in `src/components/log/AddFoodOverlay.tsx` when
    combining branches. Keep this sheet's layout and wire the scanner and
    label reader into its Scan and Photo of label options.
- `NEW-FEATURES.md` also exists on those branches. Combine the sections when
  merging.
