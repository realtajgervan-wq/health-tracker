-- Accounts: per-user data (Supabase Auth).
--
-- 1. user_id columns lose their "local" default, so a write that forgets to
--    pass the signed-in user's id fails loudly instead of landing in a shared
--    bucket.
-- 2. foods.owner_id marks a custom food as private to the user who made it.
--    USDA / Open Food Facts rows are a shared nutrient cache and stay NULL.
-- 3. Row-Level Security is switched ON for every app table with NO policies.
--    The app talks to Postgres through Prisma as the table owner, which
--    bypasses RLS, so nothing changes for the app. What it blocks is the
--    Supabase Data API (PostgREST): the publishable/anon key now ships to the
--    browser for sign-in, and without RLS that key could read these tables
--    directly.

-- AlterTable
ALTER TABLE "foods" ADD COLUMN     "owner_id" TEXT;

-- AlterTable
ALTER TABLE "log_entries" ALTER COLUMN "user_id" DROP DEFAULT;

-- AlterTable
ALTER TABLE "goals" ALTER COLUMN "user_id" DROP DEFAULT;

-- AlterTable
ALTER TABLE "biometric_entries" ALTER COLUMN "user_id" DROP DEFAULT;

-- AlterTable
ALTER TABLE "user_profiles" ALTER COLUMN "id" DROP DEFAULT;

-- CreateIndex
CREATE INDEX "foods_owner_id_idx" ON "foods"("owner_id");

-- Lock the Data API out of every app table (see note 3 above).
ALTER TABLE "foods" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "nutrient_profiles" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "log_entries" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "goals" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "biometric_entries" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "user_profiles" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "_prisma_migrations" ENABLE ROW LEVEL SECURITY;
