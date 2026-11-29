// scripts/_copy-xrated-dhl-header-bg-2026-11-29.mjs
//
// Owner directive 2026-11-29 · copy `C:/Users/Victus/Downloads/DHL
// Cargo Jet Cutout.png` into `public/nex-native/brand/` at
// `x-rated-tool-belts-header-background.png`, scaled to a sensible
// in-browser pixel density (max 720px wide) with PNG transparency
// preserved. Same local-public-asset pattern used by the existing
// X-Rated Tool Belts header logo, drawer background and vertical
// logo.

import sharp from "sharp";
import { statSync, writeFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const REPO = resolve(__dirname, "..");

const SRC = "C:/Users/Victus/Downloads/DHL Cargo Jet Cutout.png";
const DEST = resolve(
  REPO,
  "public",
  "nex-native",
  "brand",
  "x-rated-tool-belts-header-background.png",
);

console.log(`source ${(statSync(SRC).size / 1024).toFixed(1)} KB · ${SRC}`);

const buf = await sharp(SRC)
  .resize({ width: 720, withoutEnlargement: true, fit: "inside" })
  .png({ palette: true, quality: 90, compressionLevel: 9, effort: 10 })
  .toBuffer();

writeFileSync(DEST, buf);
console.log(`dest   ${(statSync(DEST).size / 1024).toFixed(1)} KB · ${DEST}`);
