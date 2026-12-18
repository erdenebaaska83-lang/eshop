// Generates the placeholder SVGs referenced by src/db/seed-data.ts into public/placeholder/.
// Temporary art until licensed product photography exists (plan R9). Run: node scripts/placeholders.mjs
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

const src = readFileSync(new URL("../src/db/seed-data.ts", import.meta.url), "utf8");
const names = [...new Set([...src.matchAll(/img\("([a-z0-9-]+)"\)/g)].map((m) => m[1]))].sort();

// Warm neutrals from the design tokens (sand, oat, caramel, espresso).
const palettes = [
  ["#efe6da", "#d8c7b0"],
  ["#ece3d6", "#c9b49a"],
  ["#f1e9df", "#dcc9b3"],
  ["#e9ded0", "#bfa385"],
  ["#f3ece3", "#d4bfa6"],
  ["#e6d9c8", "#a88a6a"],
];
const hash = (s) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);

mkdirSync(new URL("../public/placeholder/", import.meta.url), { recursive: true });
for (const name of names) {
  const [a, b] = palettes[hash(name) % palettes.length];
  const label = name.replace(/-2$/, "").replace(/^cat-/, "").replace(/-/g, " ");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 1000" role="img" aria-label="${label}">
  <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs>
  <rect width="800" height="1000" fill="url(#g)"/>
  <g fill="none" stroke="#2b211c" stroke-opacity=".18" stroke-width="6" stroke-linejoin="round">
    <path d="M300 440h200v190a26 26 0 0 1-26 26H326a26 26 0 0 1-26-26z"/>
    <path d="M352 480v-72a48 48 0 0 1 96 0v72" stroke-linecap="round"/>
  </g>
  <text x="400" y="760" text-anchor="middle" font-family="Georgia, serif" font-size="34" fill="#2b211c" fill-opacity=".45">${label}</text>
</svg>
`;
  writeFileSync(new URL(`../public/placeholder/${name}.svg`, import.meta.url), svg);
}
// Landscape art for the home page: the hero (until the day→night video exists) and the Gift Edit promo.
const wide = { hero: ["#f3ece3", "#c9b49a"], "gift-edit": ["#efe6da", "#bfa385"] };
for (const [name, [a, b]] of Object.entries(wide)) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 1000" role="img" aria-label="${name}">
  <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs>
  <rect width="1600" height="1000" fill="url(#g)"/>
  <g fill="none" stroke="#2b211c" stroke-opacity=".14" stroke-width="6" stroke-linejoin="round">
    <path d="M1060 520h260v250a30 30 0 0 1-30 30h-200a30 30 0 0 1-30-30z"/>
    <path d="M1130 570v-90a60 60 0 0 1 120 0v90" stroke-linecap="round"/>
    <path d="M0 820h1600"/>
  </g>
</svg>
`;
  writeFileSync(new URL(`../public/placeholder/${name}.svg`, import.meta.url), svg);
}
console.log(`Wrote ${names.length + Object.keys(wide).length} placeholder SVGs to public/placeholder/`);
