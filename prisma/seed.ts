import { config } from "dotenv";
config({ path: ".env.local" });

import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });
const prisma = new PrismaClient({ adapter });

// Banana, raw — USDA SR Legacy 09040 (FDC ID 173944), values per 100 g.
async function main() {
  const banana = await prisma.food.upsert({
    where: { source_sourceId: { source: "usda", sourceId: "173944" } },
    update: {},
    create: {
      source: "usda",
      sourceId: "173944",
      name: "Banana, raw",
      servingOptions: [
        { label: "1 medium (7\" to 7-7/8\")", grams: 118 },
        { label: "1 cup, sliced", grams: 150 },
        { label: "100 g", grams: 100 },
      ],
      defaultServingG: 118,
      per100g: {
        create: {
          energy_kcal: 89,
          protein_g: 1.09,
          carbs_g: 22.84,
          fat_g: 0.33,
          fiber_g: 2.6,
          sugar_g: 12.23,
          sat_fat_g: 0.112,
          vitamin_a_mcg: 3,
          vitamin_c_mg: 8.7,
          vitamin_d_mcg: 0,
          vitamin_e_mg: 0.1,
          vitamin_k_mcg: 0.5,
          thiamin_mg: 0.031,
          riboflavin_mg: 0.073,
          niacin_mg: 0.665,
          b6_mg: 0.367,
          folate_mcg: 20,
          b12_mcg: 0,
          calcium_mg: 5,
          iron_mg: 0.26,
          magnesium_mg: 27,
          phosphorus_mg: 22,
          potassium_mg: 358,
          sodium_mg: 1,
          zinc_mg: 0.15,
          copper_mg: 0.078,
          selenium_mcg: 1,
          manganese_mg: 0.27,
          omega3_g: 0.027,
        },
      },
    },
  });
  console.log(`Seeded: ${banana.name} (${banana.source}:${banana.sourceId})`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
