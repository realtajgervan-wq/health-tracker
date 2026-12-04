// One-off: hand the single-user era's data (user id "local") to a real
// account. Run ONCE, after you have created your account in the deployed app
// and the accounts migration has been applied. See DEPLOY.md.
//
//   npx tsx scripts/migrate-local-data.ts <your-user-id>           # dry run: shows what would change
//   npx tsx scripts/migrate-local-data.ts <your-user-id> --apply   # does it
//
// Your user id: Supabase Dashboard → Authentication → Users → your row → "User UID".
//
// What it does (all scoped to rows whose owner is exactly "local"):
//   • log_entries, biometric_entries (non-photo): user_id "local" → <id>
//   • goals: the "local" row becomes yours. If your new account already has
//     a goal row (opening the app creates one with default targets), that
//     fresh row is replaced by your old one.
//   • user_profiles: same, the "local" profile becomes yours (replacing any
//     profile you entered in the first-run screen).
//   • custom foods (source = custom, no owner yet) → owned by <id>
//   • progress photos: storage objects move local/<file> → <id>/<file> and
//     each row is updated. Any other stray objects under local/ move too.
//
// Safe to re-run: a second run finds nothing left under "local". Database
// changes happen in one transaction; photos move one by one afterwards
// (storage can't join a DB transaction), each move followed by its row
// update, so an interrupted run can simply be run again.

import { config } from "dotenv";
config({ path: ".env.local" });

import { PrismaPg } from "@prisma/adapter-pg";
import { createClient } from "@supabase/supabase-js";
import { PrismaClient } from "../src/generated/prisma/client";

const LOCAL = "local";
const PHOTO_BUCKET = "progress-photos";
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function fail(message: string): never {
  console.error(`\n✗ ${message}\n`);
  process.exit(1);
}

async function main() {
  const args = process.argv.slice(2);
  const apply = args.includes("--apply");
  const userId = args.find((a) => !a.startsWith("--"));

  if (!userId) fail("Pass your Supabase user id: npx tsx scripts/migrate-local-data.ts <user-id> [--apply]");
  if (!UUID_RE.test(userId)) fail(`"${userId}" doesn't look like a Supabase user id (a UUID).`);

  const { DATABASE_URL, DIRECT_URL, SUPABASE_URL, SUPABASE_SECRET_KEY } = process.env;
  const dbUrl = DIRECT_URL ?? DATABASE_URL;
  if (!dbUrl) fail("Set DATABASE_URL (or DIRECT_URL) in .env.local.");
  if (!SUPABASE_URL || !SUPABASE_SECRET_KEY) fail("Set SUPABASE_URL and SUPABASE_SECRET_KEY in .env.local.");

  const supabase = createClient(SUPABASE_URL, SUPABASE_SECRET_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  // Refuse to hand data to an id that isn't a real account.
  const { data: account, error: accountError } = await supabase.auth.admin.getUserById(userId);
  if (accountError || !account?.user) {
    fail(`No Supabase Auth user with id ${userId}. Create your account in the app first, then copy its User UID.`);
  }
  console.log(`Account: ${account.user.email ?? "(no email)"}  (${userId})`);

  const prisma = new PrismaClient({
    adapter: new PrismaPg({ connectionString: dbUrl, ssl: { rejectUnauthorized: false } }),
  });

  try {
    const [logs, bios, photos, localGoal, localProfile, customFoods, targetGoal, targetProfile] = await Promise.all([
      prisma.logEntry.count({ where: { userId: LOCAL } }),
      prisma.biometricEntry.count({ where: { userId: LOCAL, NOT: { type: "photo" } } }),
      prisma.biometricEntry.findMany({ where: { userId: LOCAL, type: "photo" } }),
      prisma.goal.findUnique({ where: { userId: LOCAL } }),
      prisma.userProfile.findUnique({ where: { id: LOCAL } }),
      prisma.food.count({ where: { source: "custom", ownerId: null } }),
      prisma.goal.findUnique({ where: { userId } }),
      prisma.userProfile.findUnique({ where: { id: userId } }),
    ]);

    const { data: strayObjects } = await supabase.storage.from(PHOTO_BUCKET).list(LOCAL, { limit: 1000 });
    const referenced = new Set(photos.map((p) => p.photoUrl).filter(Boolean));
    const strays = (strayObjects ?? [])
      .filter((o) => o.id) // folders have no id
      .map((o) => `${LOCAL}/${o.name}`)
      .filter((path) => !referenced.has(path));

    console.log("\nWill move to your account:");
    console.log(`  food log entries        ${logs}`);
    console.log(`  biometric entries       ${bios}`);
    console.log(`  progress photos         ${photos.length}${strays.length ? ` (+${strays.length} unreferenced file(s) under local/)` : ""}`);
    console.log(`  custom foods            ${customFoods}`);
    console.log(`  goal row                ${localGoal ? "yes" : "none"}${localGoal && targetGoal ? "  (replaces the default goal your new account created)" : ""}`);
    console.log(`  profile                 ${localProfile ? "yes" : "none"}${localProfile && targetProfile ? "  (replaces the profile you entered at sign-up)" : ""}`);

    const nothing = !logs && !bios && !photos.length && !strays.length && !customFoods && !localGoal && !localProfile;
    if (nothing) {
      console.log('\nNothing is owned by "local". Already migrated? Nothing to do.');
      return;
    }
    if (!apply) {
      console.log("\nDry run: nothing changed. Re-run with --apply to do it.");
      return;
    }

    // 1) Database rows, all or nothing.
    await prisma.$transaction(async (tx) => {
      await tx.logEntry.updateMany({ where: { userId: LOCAL }, data: { userId } });
      await tx.biometricEntry.updateMany({ where: { userId: LOCAL, NOT: { type: "photo" } }, data: { userId } });
      await tx.food.updateMany({ where: { source: "custom", ownerId: null }, data: { ownerId: userId } });
      if (localGoal) {
        if (targetGoal) await tx.goal.delete({ where: { userId } });
        await tx.goal.update({ where: { userId: LOCAL }, data: { userId } });
      }
      if (localProfile) {
        if (targetProfile) await tx.userProfile.delete({ where: { id: userId } });
        await tx.userProfile.update({ where: { id: LOCAL }, data: { id: userId } });
      }
    });
    console.log("\n✓ Database rows reassigned.");

    // 2) Photos: move each object, then point its row at the new path.
    const bucket = supabase.storage.from(PHOTO_BUCKET);
    let moved = 0;
    const problems: string[] = [];
    for (const row of photos) {
      const from = row.photoUrl;
      if (!from) {
        // A row whose upload never finished; nothing to move.
        await prisma.biometricEntry.update({ where: { id: row.id }, data: { userId } });
        continue;
      }
      const file = from.slice(from.lastIndexOf("/") + 1);
      const to = `${userId}/${file}`;
      if (from !== to) {
        const { error } = await bucket.move(from, to);
        if (error) {
          // Already moved by an earlier interrupted run? Then just fix the row.
          const { data: there } = await bucket.list(userId, { search: file, limit: 1 });
          if (!there?.some((o) => o.name === file)) {
            problems.push(`${from}: ${error.message}`);
            continue;
          }
        }
      }
      await prisma.biometricEntry.update({ where: { id: row.id }, data: { userId, photoUrl: to } });
      moved++;
    }
    for (const from of strays) {
      const to = `${userId}/${from.slice(LOCAL.length + 1)}`;
      const { error } = await bucket.move(from, to);
      if (error) problems.push(`${from}: ${error.message}`);
    }
    console.log(`✓ ${moved} photo(s) moved to ${userId}/.`);
    if (problems.length) {
      console.log("\n! Some files didn't move (their rows still belong to \"local\"; re-run to retry):");
      for (const p of problems) console.log(`  - ${p}`);
      process.exitCode = 1;
    } else {
      console.log("\nDone. Open the app signed in as yourself; your history should all be there.");
    }
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
