-- Additive: one table for the nutrition-label reader's per-user daily limit.
-- No image or extracted data is stored, only who scanned and when.
-- Safe to apply at any time; the app falls back to a per-server-instance
-- limit until it exists (see DEPLOY.md).

-- CreateTable
CREATE TABLE "label_scans" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "label_scans_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "label_scans_user_id_created_at_idx" ON "label_scans"("user_id", "created_at");

-- Lock the Data API out, like every other app table (the app connects as
-- the database owner through Prisma, which RLS doesn't restrict).
ALTER TABLE "label_scans" ENABLE ROW LEVEL SECURITY;
