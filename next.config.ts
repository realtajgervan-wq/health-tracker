import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  turbopack: {
    // A package-lock.json in the home directory makes Next infer the wrong
    // workspace root; pin it to this project.
    root: __dirname,
  },
  // `pg`/`@prisma/client` are auto-externalized, but `@prisma/adapter-pg` (our
  // runtime DB adapter, src/lib/db.ts) is NOT — so Turbopack bundled it and its
  // internal `import "pg"` became a hashed external that failed to load in some
  // route chunks (ERR_MODULE_NOT_FOUND pg-<hash>, surfaced first on the DELETE
  // [id] route). Externalizing the adapter makes that `pg` import resolve via
  // native require.
  serverExternalPackages: ["@prisma/adapter-pg", "pg"],
};

export default nextConfig;
