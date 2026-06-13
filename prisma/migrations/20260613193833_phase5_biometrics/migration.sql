-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "BiometricType" ADD VALUE 'chest_cm';
ALTER TYPE "BiometricType" ADD VALUE 'hips_cm';
ALTER TYPE "BiometricType" ADD VALUE 'thigh_cm';
ALTER TYPE "BiometricType" ADD VALUE 'arm_cm';
ALTER TYPE "BiometricType" ADD VALUE 'neck_cm';

-- AlterTable
ALTER TABLE "goals" ADD COLUMN     "weight_target_kg" DOUBLE PRECISION;
