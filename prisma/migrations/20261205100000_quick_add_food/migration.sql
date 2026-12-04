-- Quick add: calories and macros typed straight in.
--
-- Additive only: a new FoodSource value. Each quick add is stored as a log
-- entry backed by its own private food (owner_id = the user, source 'quick')
-- with the typed numbers as a 100 g profile and every micronutrient NULL
-- ("unknown", never 0). The app never lists these foods in search or in the
-- custom foods list, and deletes one when its last entry is deleted.

-- AlterEnum
ALTER TYPE "FoodSource" ADD VALUE 'quick';
