-- CreateEnum
CREATE TYPE "FoodSource" AS ENUM ('usda', 'off');

-- CreateEnum
CREATE TYPE "Meal" AS ENUM ('breakfast', 'lunch', 'dinner', 'snack');

-- CreateEnum
CREATE TYPE "BiometricType" AS ENUM ('weight', 'sleep_h', 'water_ml', 'waist_cm', 'photo');

-- CreateEnum
CREATE TYPE "Sex" AS ENUM ('male', 'female');

-- CreateEnum
CREATE TYPE "ActivityLevel" AS ENUM ('sedentary', 'light', 'moderate', 'active', 'very_active');

-- CreateEnum
CREATE TYPE "Units" AS ENUM ('metric', 'imperial');

-- CreateTable
CREATE TABLE "foods" (
    "id" TEXT NOT NULL,
    "source" "FoodSource" NOT NULL,
    "source_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "brand" TEXT,
    "serving_options" JSONB NOT NULL DEFAULT '[]',
    "default_serving_g" DOUBLE PRECISION NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "foods_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "nutrient_profiles" (
    "id" TEXT NOT NULL,
    "food_id" TEXT NOT NULL,
    "energy_kcal" DOUBLE PRECISION NOT NULL,
    "protein_g" DOUBLE PRECISION NOT NULL,
    "carbs_g" DOUBLE PRECISION NOT NULL,
    "fat_g" DOUBLE PRECISION NOT NULL,
    "fiber_g" DOUBLE PRECISION,
    "sugar_g" DOUBLE PRECISION,
    "sat_fat_g" DOUBLE PRECISION,
    "vitamin_a_mcg" DOUBLE PRECISION,
    "vitamin_c_mg" DOUBLE PRECISION,
    "vitamin_d_mcg" DOUBLE PRECISION,
    "vitamin_e_mg" DOUBLE PRECISION,
    "vitamin_k_mcg" DOUBLE PRECISION,
    "thiamin_mg" DOUBLE PRECISION,
    "riboflavin_mg" DOUBLE PRECISION,
    "niacin_mg" DOUBLE PRECISION,
    "b6_mg" DOUBLE PRECISION,
    "folate_mcg" DOUBLE PRECISION,
    "b12_mcg" DOUBLE PRECISION,
    "calcium_mg" DOUBLE PRECISION,
    "iron_mg" DOUBLE PRECISION,
    "magnesium_mg" DOUBLE PRECISION,
    "phosphorus_mg" DOUBLE PRECISION,
    "potassium_mg" DOUBLE PRECISION,
    "sodium_mg" DOUBLE PRECISION,
    "zinc_mg" DOUBLE PRECISION,
    "copper_mg" DOUBLE PRECISION,
    "selenium_mcg" DOUBLE PRECISION,
    "manganese_mg" DOUBLE PRECISION,
    "omega3_g" DOUBLE PRECISION,

    CONSTRAINT "nutrient_profiles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "log_entries" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL DEFAULT 'local',
    "date" DATE NOT NULL,
    "meal" "Meal" NOT NULL,
    "food_id" TEXT NOT NULL,
    "grams_consumed" DOUBLE PRECISION NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "log_entries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "goals" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL DEFAULT 'local',
    "macro_targets" JSONB NOT NULL,
    "micro_targets" JSONB NOT NULL,
    "active_presets" JSONB NOT NULL DEFAULT '[]',
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "goals_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "biometric_entries" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL DEFAULT 'local',
    "date" DATE NOT NULL,
    "type" "BiometricType" NOT NULL,
    "value" DOUBLE PRECISION,
    "photo_url" TEXT,
    "note" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "biometric_entries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user_profiles" (
    "id" TEXT NOT NULL DEFAULT 'local',
    "age" INTEGER NOT NULL,
    "sex" "Sex" NOT NULL,
    "height_cm" DOUBLE PRECISION NOT NULL,
    "activity_level" "ActivityLevel" NOT NULL,
    "units" "Units" NOT NULL DEFAULT 'metric',

    CONSTRAINT "user_profiles_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "foods_source_source_id_key" ON "foods"("source", "source_id");

-- CreateIndex
CREATE UNIQUE INDEX "nutrient_profiles_food_id_key" ON "nutrient_profiles"("food_id");

-- CreateIndex
CREATE INDEX "log_entries_user_id_date_idx" ON "log_entries"("user_id", "date");

-- CreateIndex
CREATE UNIQUE INDEX "goals_user_id_key" ON "goals"("user_id");

-- CreateIndex
CREATE INDEX "biometric_entries_user_id_date_idx" ON "biometric_entries"("user_id", "date");

-- AddForeignKey
ALTER TABLE "nutrient_profiles" ADD CONSTRAINT "nutrient_profiles_food_id_fkey" FOREIGN KEY ("food_id") REFERENCES "foods"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "log_entries" ADD CONSTRAINT "log_entries_food_id_fkey" FOREIGN KEY ("food_id") REFERENCES "foods"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
