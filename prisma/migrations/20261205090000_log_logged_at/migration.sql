-- Time-based food log: log_entries.logged_at.
--
-- Additive only. Old rows keep their meal; old code keeps working (it never
-- reads logged_at, and the column has a default).
--
-- logged_at is LOCAL wall-clock time, exactly like the date column next to
-- it: "2026-12-04 08:15" means 8:15 on the person's own clock that day. The
-- app sends it already in local time and the server stores it as-is.
--
-- Backfill, per row:
--   1. created_at, converted to local time, when it falls on the entry's own
--      date (the entry was logged the day it was eaten, so the clock time is
--      real);
--   2. otherwise a typical time for the old meal on that date:
--      breakfast 08:00, lunch 12:30, snack 15:30, dinner 18:30.
--
-- created_at is stored in UTC. Converting it to local time needs ONE
-- timezone for the whole backfill: BACKFILL_TZ below. Change it to yours
-- before applying (any IANA name, e.g. 'America/Vancouver', 'Europe/London').
-- Entries whose created_at lands on another day in that zone simply get the
-- meal's typical time, so a wrong zone can shift times but never days.

-- AlterTable
ALTER TABLE "log_entries" ADD COLUMN "logged_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- Backfill (BACKFILL_TZ = 'America/Toronto')
UPDATE "log_entries" AS e
SET "logged_at" = CASE
  WHEN ((e."created_at" AT TIME ZONE 'UTC') AT TIME ZONE 'America/Toronto')::date = e."date"
    THEN date_trunc('minute', (e."created_at" AT TIME ZONE 'UTC') AT TIME ZONE 'America/Toronto')
  ELSE e."date" + CASE e."meal"
    WHEN 'breakfast' THEN TIME '08:00'
    WHEN 'lunch'     THEN TIME '12:30'
    WHEN 'snack'     THEN TIME '15:30'
    WHEN 'dinner'    THEN TIME '18:30'
  END
END;

-- The day view reads one person's day in time order.
CREATE INDEX "log_entries_user_id_date_logged_at_idx" ON "log_entries"("user_id", "date", "logged_at");
