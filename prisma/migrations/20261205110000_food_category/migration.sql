-- Food icons: keep the source's category next to each food.
--
-- Additive only: one nullable column. Filled in as foods are fetched or
-- re-fetched (USDA food category, Open Food Facts category tags); existing
-- rows stay NULL and their icons come from the food's name alone. Only the
-- icon reads it.

-- AlterTable
ALTER TABLE "foods" ADD COLUMN "category" TEXT;
