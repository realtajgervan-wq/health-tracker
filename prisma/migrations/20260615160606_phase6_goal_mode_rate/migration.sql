-- CreateEnum
CREATE TYPE "GoalMode" AS ENUM ('cut', 'maintain', 'lean_bulk');

-- AlterTable
ALTER TABLE "goals" ADD COLUMN     "mode" "GoalMode" NOT NULL DEFAULT 'maintain',
ADD COLUMN     "target_rate" DOUBLE PRECISION;
