// One-shot PWA icon generator. Renders the app mark (charcoal field + cyan "HT")
// to PNGs that the manifest references. Run with: node scripts/gen-icons.mjs
import sharp from "sharp";
import { mkdir } from "node:fs/promises";

const BG = "#0C0F12"; // --bg
const ACCENT = "#2DE6D6"; // --accent
const OUT = "public/icons";

// Standard (with safe padding) and maskable (mark sits inside the ~80% safe
// zone so platform masks don't clip it).
function svg({ size, maskable }) {
  const r = maskable ? 0 : Math.round(size * 0.22); // squircle-ish for non-maskable
  const fontSize = Math.round(size * (maskable ? 0.34 : 0.42));
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
  <rect width="${size}" height="${size}" rx="${r}" ry="${r}" fill="${BG}"/>
  <text x="50%" y="50%" dy="0.02em" text-anchor="middle" dominant-baseline="central"
    font-family="ui-monospace, 'Geist Mono', 'SFMono-Regular', Menlo, monospace"
    font-size="${fontSize}" font-weight="600" letter-spacing="${size * 0.01}"
    fill="${ACCENT}">HT</text>
</svg>`;
}

async function render(name, size, maskable = false) {
  const buf = Buffer.from(svg({ size, maskable }));
  await sharp(buf).png().toFile(`${OUT}/${name}`);
  console.log(`wrote ${OUT}/${name} (${size}x${size}${maskable ? ", maskable" : ""})`);
}

await mkdir(OUT, { recursive: true });
await render("icon-192.png", 192);
await render("icon-512.png", 512);
await render("icon-maskable-512.png", 512, true);
await render("apple-icon-180.png", 180);
