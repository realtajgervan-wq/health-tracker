# Deploying accounts (branch `accounts`)

The app is now multi-user. Everyone signs in with email and password through
Supabase Auth. Every API route checks the session, returns 401 without one,
and reads or writes only the signed-in person's rows. This file lists what
**you** have to do by hand, in order. Nothing here was run for you: no
migration applied, no data moved, nothing pushed.

Never paste real keys into this file or any committed file. They go in
`.env.local` (git-ignored) and in Vercel's environment settings only.

---

## 0. Before anything: back up the database

Supabase Dashboard → **Database → Backups**. Check that a recent backup exists.
On the free plan, also take your own dump:

```bash
pg_dump "$DIRECT_URL" --no-owner --format=custom -f backup-before-accounts.dump
```

## 1. Supabase dashboard settings

### Authentication → Sign In / Providers → Email
- **Enable Email provider**: ON
- **Confirm email**: ON. Keeps people from signing up with someone else's address.
- **Minimum password length**: 8. The app also enforces 8.
- **Secure email change**: ON (the default).
- **Leaked password protection**: ON if your plan offers it (optional).

### Authentication → URL Configuration
- **Site URL**: your production URL, for example `https://<your-app>.vercel.app`. You'll
  know it after the first Vercel deploy (step 4); come back and set it then.
- **Redirect URLs**: add each of these:
  - `https://<your-app>.vercel.app/auth/confirm`
  - `http://localhost:3100/auth/confirm`
  - (optional, for preview deploys) `https://*-<your-vercel-team>.vercel.app/auth/confirm`

### Authentication → Emails → Templates → **Confirm signup**
Replace the link in the template body with this one, so the confirmation works
when it's opened on any device and not only in the browser that signed up:

```html
<a href="{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=email&next=/welcome">Confirm your email</a>
```

The default template also works (`/auth/confirm` handles both), but only
in the same browser where the person signed up.

### Authentication → Emails → SMTP (recommended before inviting friends)
Supabase's built-in email sender is rate-limited to a few emails an hour and
is meant for testing only. If friends sign up around the same time, some
won't get the confirmation email. Add a custom SMTP sender (for example
Resend or Postmark) under **SMTP Settings**.

### Project Settings → JWT Keys (recommended)
If the project still uses the legacy JWT secret, switch to **asymmetric JWT
signing keys**. The server then verifies sessions locally, without calling the
Auth server on every request. It works either way; this is only for speed.

### Project Settings → Data API (optional, extra safety)
The app never uses the Data API (PostgREST); all data goes through Prisma on
the server. The migration below already enables Row-Level Security on every
app table with no policies, so the publishable key can't read anything. To
close that door entirely, you can also turn the Data API off here.

### Storage
No change. The `progress-photos` bucket must stay **private**. Photos are
now stored under `<user-id>/<file>`, and the server signs URLs only for the
signed-in user's own folder.

## 2. Environment variables

### Local (`.env.local`)
Add the three new ones (see `.env.example`):

```
NEXT_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=<publishable or legacy anon key>
NEXT_PUBLIC_SITE_URL=http://localhost:3100
```

### Vercel → Project → Settings → Environment Variables
Set each one for **Production** (and **Preview** if you'll use preview deploys):

| Name | Value | Notes |
|---|---|---|
| `DATABASE_URL` | Supabase **transaction pooler** URL (port 6543, `?pgbouncer=true`) | Mark **Sensitive** |
| `USDA_API_KEY` | your USDA key | Mark **Sensitive** |
| `SUPABASE_URL` | `https://<project-ref>.supabase.co` | |
| `SUPABASE_SECRET_KEY` | the **secret** key (`sb_secret_…`) or legacy `service_role` | Mark **Sensitive**. Server only, never `NEXT_PUBLIC_` |
| `NEXT_PUBLIC_SUPABASE_URL` | same as `SUPABASE_URL` | Public by design |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | the **publishable** key (`sb_publishable_…`) or legacy `anon` | Public by design. Never the secret key |
| `NEXT_PUBLIC_SITE_URL` | `https://<your-app>.vercel.app` (no trailing slash) | Where email links land |

`DIRECT_URL` is **not** needed on Vercel. It's only for running migrations
from your machine. `NEXT_PUBLIC_*` values are inlined at build time, so
**redeploy** after changing any of them.

## 3. Apply the database migration (from your machine)

The migration is `prisma/migrations/20261204120000_accounts_per_user`. It:
- removes the `"local"` default from every `user_id`, so a write can never
  silently land in a shared bucket again;
- adds `foods.owner_id`, which makes custom foods private to the person
  who created them;
- enables Row-Level Security, with no policies, on every app table. Prisma
  connects as the table owner and isn't affected; this only blocks the
  browser-visible publishable key from the Data API.

```bash
npx prisma migrate deploy      # uses DIRECT_URL from .env.local
```

From this point the **old** code (`main`) can no longer create rows, because
there is no default user id any more. Deploy the new code right after.

## 4. Deploy

1. Push the `accounts` branch yourself. I did not push anything.
2. In Vercel, deploy it: either as a Preview of `accounts`, or merge to
   `main` for Production. That choice is yours; I didn't touch `main`.
3. Copy the deployment URL into Supabase **Site URL** and **Redirect URLs**
   (step 1), and into `NEXT_PUBLIC_SITE_URL` in Vercel. Then redeploy.

## 5. Move your existing data to your account

1. Open the deployed app and **create your account**. Confirm the email.
   You can skip the first-run questions; your old profile replaces anything
   you enter there.
2. Supabase → **Authentication → Users** → your row → copy the **User UID**.
3. From your machine, with `.env.local` pointing at the production database:

   ```bash
   npx tsx scripts/migrate-local-data.ts <your-user-uid>           # dry run, changes nothing
   npx tsx scripts/migrate-local-data.ts <your-user-uid> --apply   # does it
   ```

   The script:
   - refuses ids that aren't real accounts;
   - reassigns every `"local"` row (log, biometrics, goal, profile) to you;
   - makes the existing custom foods yours;
   - moves the photos from `local/…` to `<your-uid>/…` in Storage.

   It's safe to run again.

4. Reload the app. Today, Trends, Body, Goals and your photos should all be there.

Until the script has run, your old photos won't show in the app. This is
deliberate: the server only signs files inside the signed-in person's folder.

## 6. Invite friends

Send them the URL. They sign up, confirm, answer the four quick questions, and
start with an empty, private account. Once everyone's in, you can turn off
**Authentication → Sign In / Providers → Allow new users to sign up** to
keep it invite-only.

---

## Choices I made where it was risky or ambiguous (safer option taken)

- **A real migration, not "just a string".** User ids were already strings,
  but two things needed schema changes:
  - Custom foods had no owner, so friends would have seen and been able to
    edit each other's custom foods. Adding `owner_id` was the minimal fix.
  - Dropping the `"local"` defaults means a forgotten id fails loudly
    instead of leaking into a shared bucket.
- **Row-Level Security on every table.** The browser now holds the
  publishable key. Without RLS that key could read every table through the
  Data API. RLS is on with no policies; the app itself is unaffected.
- **Shared food cache stays shared.** USDA and Open Food Facts lookups aren't
  personal, so they stay one shared cache. Only custom foods are private.
  Logging someone else's custom food by id is rejected.
- **Email confirmation on.** Sign-up messages never reveal whether an
  address already has an account.
- **The migration script dry-runs by default** and needs `--apply`. It also
  checks that the user id is a real account first.
- **Sign out clears this device's personal data.** That covers coach
  history, Wrapped memory, the celebration ledger and remembered servings.
  The sound setting stays. This way a shared phone doesn't show one person's
  coaching history to the next.
- **A 401 anywhere in the app sends you back to sign-in.** It covers an
  expired session and signing out in another tab.
- **First-run targets are maintenance only.** The flow asks age, sex, height
  with units, activity, and an optional weight. Weight is needed to size
  energy and protein; skipping it gives general targets. There's no goal
  weight and no deficit in onboarding. Changing goals is a deliberate choice
  in Settings later, with the existing guardrails and "not medical advice".
- **Weekly Wrapped stays hidden until something is logged** in the last seven
  days, so a brand-new account isn't told "your week is ready" with nothing
  in it.
- **No account deletion in the app yet.** To remove a friend, delete them in
  Supabase → Authentication → Users, then delete their rows:
  ```sql
  delete from log_entries where user_id = '<uid>';
  delete from biometric_entries where user_id = '<uid>';
  delete from goals where user_id = '<uid>';
  delete from user_profiles where id = '<uid>';
  delete from foods where owner_id = '<uid>';
  ```
  Then delete their `<uid>/` folder in the `progress-photos` bucket.

---

# Goal planner, barcode scanning, label photos (branch `goal-onboarding-scan`)

See NEW-FEATURES.md for what shipped and what to test.

## A. Environment variable (Vercel → Settings → Environment Variables)

| Name | Value | Environments |
|---|---|---|
| `ANTHROPIC_API_KEY` | your Anthropic API key | Production (and Preview if you test there) |

Server-only: do **not** add a `NEXT_PUBLIC_` version. Until it's set, the
label-photo option is hidden and manual entry works as before. Redeploy after
adding it.

## B. Migration `20261204180000_label_scans` (additive, NOT applied yet)

Creates one table, `label_scans` (id, user_id, created_at), with RLS on and
no policies, for the 30-label-reads-per-day limit. It stores no images and no
nutrition data. Nothing else changes. Apply it the same way as before
(after a backup):

```bash
npx prisma migrate deploy
```

Until it's applied, the limit still works but is counted per server
instance (so a person could get somewhat more than 30 a day across
instances). Apply it before inviting many people to use label photos.

The goal planner (Part A) and barcode scanning (Part B) need no migration.

## Choices made where it was risky or ambiguous (safer option taken)

- **Label photos are never stored.** The photo is downscaled in the browser,
  sent once, held in memory for the model call, and dropped. Nothing about
  the image is logged; errors log only a short reason code.
- **Never saved without review.** The reader fills the custom-food form; the
  person checks and edits the numbers and taps Save themselves.
- **Model output is validated like user input**: impossible or negative
  values are dropped, %DV-only nutrients stay empty rather than estimated.
- **A failed read doesn't use up a scan**; an unreadable photo does (the
  model was still called).
- **Barcode foods people add themselves are private**: stored as their own
  custom food (`bc:<code>:<user id>`), never added to the shared cache.
- **Goal guardrails** are in one pure, tested module (lib/goals/plan):
  under-18 maintenance only, pace caps, calorie floors, BMI 18.5 floor.
- **Lifting frequency and "my own maintenance" are kept on the device**
  (as prefill), not in the database, so no migration was needed for Part A.

---

# Time-based log, quick add, food icons (branch `timeline-log`)

Nothing here was applied for you. The branch adds small, **additive**
migrations: new columns and an enum value only, nothing dropped or renamed.
Old code keeps working against the migrated database, so you can apply them
before or after deploying.

Back up first (step 0 above), then from your machine:

```bash
npx prisma migrate deploy      # uses DIRECT_URL from .env.local
```

## A. `20261205090000_log_logged_at`: when each entry was eaten

- Adds `log_entries.logged_at`, the time eaten, as **local wall-clock time**
  (like the `date` column beside it: 8:15 means 8:15 on the person's own
  clock). Default `now()`.
- Backfills every existing row:
  1. `created_at` in local time, when that falls on the entry's own `date`
     (it was logged the day it was eaten, so the clock time is real);
  2. otherwise a typical time for its old meal: breakfast 08:00, lunch 12:30,
     snack 15:30, dinner 18:30.
- Adds an index on `(user_id, date, logged_at)` for the day view.
- Keeps `meal`. The app no longer asks for one; it derives it from the time,
  so old data, old clients and anything reading `meal` keep working.

**Before applying, check the timezone.** Step 1 needs one timezone to turn
`created_at` (stored in UTC) into local time. The migration uses
`'America/Toronto'`. If you're elsewhere, open
`prisma/migrations/20261205090000_log_logged_at/migration.sql` and replace both
`'America/Toronto'` with your zone (e.g. `'America/Vancouver'`). A wrong zone can
only shift backfilled clock times. It never moves an entry to another day,
because rows whose converted time lands on a different day fall back to the
meal's typical time. Friends in other timezones get the same treatment for
their old rows; everything logged after the deploy uses each phone's own clock.

To check afterwards:

```sql
select date, meal, logged_at from log_entries order by logged_at desc limit 20;
```

## B. `20261205100000_quick_add_food`: quick add

- Adds `'quick'` to the `FoodSource` enum. Nothing else.
- A quick add (calories and macros typed in) is stored as a normal log entry
  backed by its own **private** food: `source = 'quick'`, `owner_id` = the
  person, the typed numbers as its 100 g profile, every vitamin and mineral
  `NULL` ("unknown", never 0). These foods never appear in search, in the
  custom foods list or in Recent, and the app deletes one when its last entry
  is deleted.
- Postgres can't remove an enum value later without rebuilding the type, so
  treat this one as permanent (it's harmless if unused).

## C. `20261205110000_food_category`: food icons

- Adds one nullable column, `foods.category` (text). Nothing is backfilled:
  existing foods keep `NULL` and get their icon from their name alone, which
  covers almost everything. A food picks up its category the next time it's
  fetched from USDA (food category) or Open Food Facts (category tags).
- Only the icon reads it. Safe to apply before or after deploying the code.

### Apply them (in order)

```bash
npx prisma migrate deploy
```

Prisma applies every pending migration in name order:
`20261204180000_label_scans` (from the planner branch, above),
`20261205090000_log_logged_at`, `20261205100000_quick_add_food` and
`20261205110000_food_category`. Before the first one, change
`'America/Toronto'` in `20261205090000_log_logged_at/migration.sql` if your
entries were logged somewhere else (see section A).
