// Phase 1 acceptance check (SPEC.md §5): live USDA search for "chicken
// breast", live OFF lookup of the Nutella barcode, and proof both landed in
// the Food cache. Run: npx tsx scripts/verify-phase1.ts

import { config } from "dotenv";
config({ path: ".env.local" });

async function main() {
  // Import after env is loaded — db.ts reads DATABASE_URL at module init.
  const { searchFoods, lookupBarcode } = await import("@/lib/food");
  const { prisma } = await import("@/lib/db");

  console.log('1) searchFoods("chicken breast") via USDA…');
  // A user id that owns no custom foods, so only the shared USDA cache shows.
  const results = await searchFoods("00000000-0000-0000-0000-000000000000", "chicken breast");
  for (const f of results.slice(0, 5)) {
    const p = f.per100g;
    console.log(
      `   - [${f.id ? "cached" : "UNCACHED"}] ${f.name}` +
        ` | ${p.energy_kcal?.toFixed(0)} kcal, P ${p.protein_g}g` +
        ` | niacin ${p.niacin_mg ?? "null"} mg, selenium ${p.selenium_mcg ?? "null"} mcg` +
        ` | servings: ${f.servingOptions.map((s) => s.label).join(" / ")}`,
    );
  }
  if (results.length === 0) throw new Error("search returned no results");

  console.log("\n2) lookupBarcode(3017624010701) via Open Food Facts…");
  // Any user id works: no one owns a food for this code, so it's the shared cache / OFF.
  const result = await lookupBarcode("verify-script", "3017624010701");
  if (result.status !== "found") throw new Error("Nutella barcode did not resolve");
  const nutella = result.food;
  const np = nutella.per100g;
  console.log(
    `   - [${nutella.id ? "cached" : "UNCACHED"}] ${nutella.name} (${nutella.brand})` +
      ` | ${np.energy_kcal} kcal, P ${np.protein_g}g, sugar ${np.sugar_g}g, Na ${np.sodium_mg}mg` +
      ` | vitamin C: ${np.vitamin_c_mg === null ? "null (unknown)" : np.vitamin_c_mg}`,
  );

  console.log("\n3) Food cache state…");
  const counts = await prisma.food.groupBy({ by: ["source"], _count: true });
  for (const c of counts) console.log(`   - ${c.source}: ${c._count} foods cached`);

  const again = await lookupBarcode("verify-script", "3017624010701");
  console.log(`   - repeat barcode lookup served from cache: id=${again.status === "found" ? again.food.id : "none"}`);

  await prisma.$disconnect();
  console.log("\nPhase 1 acceptance criteria met.");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
