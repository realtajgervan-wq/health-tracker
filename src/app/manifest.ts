import type { MetadataRoute } from "next";

// Next 16 serves this at /manifest.webmanifest and injects the <link rel="manifest">
// automatically. Colors match the --bg design token so the install splash and
// status bar stay in the instrument-panel charcoal.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Health Tracker",
    short_name: "Health Tracker",
    description: "Macros, micronutrients, biometrics, and health goals",
    start_url: "/",
    display: "standalone",
    background_color: "#0C0F12",
    theme_color: "#0C0F12",
    icons: [
      {
        src: "/icons/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-maskable-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
