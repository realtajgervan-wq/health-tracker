import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  turbopack: {
    // A package-lock.json in the home directory makes Next infer the wrong
    // workspace root; pin it to this project.
    root: __dirname,
  },
};

export default nextConfig;
