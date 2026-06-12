import { config } from "dotenv";
import { defineConfig } from "prisma/config";

// Prisma CLI doesn't read .env.local on its own; Next.js does at runtime.
config({ path: ".env.local" });

export default defineConfig({
  schema: "prisma/schema.prisma",
  // Migrations need the DIRECT (non-pooled) Supabase connection, port 5432.
  datasource: {
    url: process.env.DIRECT_URL,
  },
  migrations: {
    seed: "tsx prisma/seed.ts",
  },
});
