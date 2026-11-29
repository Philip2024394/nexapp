// scripts/set-xrated-scaffolders-first-image-belt-2-2026-11-29.mjs
//
// Owner directive 2026-11-29 · "category scaffolding belt rigs · add
// this product for first image · c:/Users/Victus/Pictures/belt 2.png".
//
// Inspection on 2026-11-29 confirmed every product in the Scaffolders
// Rig Belts section (XRTB-001..017) has image_url = NULL · hence no
// card image renders on /nex-native/x-rated-tool-belts and the product
// detail pages all render the empty "IMAGE HERE" placeholder.
//
// This script:
//   1. Compresses belt 2.png (3.5 MB PNG) under the 2 MiB bucket cap.
//   2. Uploads it to `nex-business-assets/x-rated-tool-belts/products/
//      scaffolders-rig-belt-primary.{ext}` (upsert · idempotent).
//   3. Sets image_url on XRTB-001 (Classic Leather Tool Belt · 8-Pocket),
//      the first-ordered product in the Scaffolders Rig Belts section,
//      so it shows up BOTH on the home-page first card AND on the
//      product detail page hero.
//
// Sandbox-only · hard refuses prod `ijvqdvsvwtwxzcqmoqit`. Idempotent.

import { readFileSync, writeFileSync, mkdirSync, statSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import pg from "pg";
import sharp from "sharp";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const __dirname = dirname(fileURLToPath(import.meta.url));
const REPO = resolve(__dirname, "..");

function readEnv(k) {
  for (const l of readFileSync(resolve(REPO, ".env.local"), "utf8").split(/\r?\n/)) {
    const m = l.match(/^([A-Z0-9_]+)=(.*)$/);
    if (m && m[1] === k) return m[2].replace(/^"|"$/g, "");
  }
  return null;
}

const SB_URL = process.env.SANDBOX_SUPABASE_URL ?? readEnv("SANDBOX_SUPABASE_URL");
const SB_KEY = process.env.SANDBOX_SUPABASE_SERVICE_ROLE_KEY ?? readEnv("SANDBOX_SUPABASE_SERVICE_ROLE_KEY");
const PG_URL = process.env.SANDBOX_DATABASE_URL ?? readEnv("SANDBOX_DATABASE_URL");

if (!SB_URL || !SB_KEY || !SB_URL.includes("kdstoyyeygcopkogqsyv")) {
  console.error("REFUSED · SANDBOX_SUPABASE_URL not sandbox");
  process.exit(2);
}
if (!PG_URL || !PG_URL.includes("kdstoyyeygcopkogqsyv")) {
  console.error("REFUSED · SANDBOX_DATABASE_URL not sandbox");
  process.exit(3);
}
if (SB_URL.includes("ijvqdvsvwtwxzcqmoqit") || PG_URL.includes("ijvqdvsvwtwxzcqmoqit")) {
  console.error("REFUSED · prod ref detected");
  process.exit(4);
}

const SRC = "C:/Users/Victus/Pictures/belt 2.png";
const BUCKET = "nex-business-assets";
const PRODUCT_ID = "b5f037d2-0edc-499c-888f-410f259170ac"; // XRTB-001

console.log(`[A] compress ${SRC}`);
const srcSize = statSync(SRC).size;
console.log(`    source ${(srcSize / 1024 / 1024).toFixed(2)} MB`);
let finalBuf = await sharp(SRC)
  .png({ palette: true, quality: 90, compressionLevel: 9, effort: 10 })
  .toBuffer();
let ext = "png";
let contentType = "image/png";
if (finalBuf.length > 2_000_000) {
  console.log(`    palette PNG ${(finalBuf.length / 1024).toFixed(1)} KB · too big · JPEG fallback`);
  finalBuf = await sharp(SRC)
    .flatten({ background: { r: 255, g: 255, b: 255 } })
    .jpeg({ quality: 88, mozjpeg: true })
    .toBuffer();
  ext = "jpg";
  contentType = "image/jpeg";
}
console.log(`    final   ${(finalBuf.length / 1024).toFixed(1)} KB · ${contentType}`);
if (finalBuf.length > 2_097_152) {
  console.error("REFUSED · still over 2 MiB bucket cap");
  process.exit(5);
}

console.log(`[B] upload to ${BUCKET}`);
const sb = createClient(SB_URL, SB_KEY, { auth: { persistSession: false } });
const objectPath = `x-rated-tool-belts/products/scaffolders-rig-belt-primary.${ext}`;
const { error: upErr } = await sb.storage.from(BUCKET).upload(objectPath, finalBuf, {
  contentType,
  upsert: true,
  cacheControl: "31536000",
});
if (upErr) {
  console.error(`REFUSED · upload failed · ${upErr.message}`);
  process.exit(6);
}
const { data: pub } = sb.storage.from(BUCKET).getPublicUrl(objectPath);
const imageUrl = pub?.publicUrl;
if (!imageUrl) {
  console.error("REFUSED · public url missing");
  process.exit(7);
}
console.log(`    ${imageUrl}`);

const head = await fetch(imageUrl, { method: "HEAD" });
console.log(
  `    HEAD → ${head.status} · ${head.headers.get("content-type")} · ${head.headers.get("content-length")} B`,
);
if (head.status !== 200) {
  console.error("REFUSED · public URL not reachable");
  process.exit(8);
}

console.log(`[C] UPDATE nex_product ${PRODUCT_ID}`);
const c = new pg.Client({ connectionString: PG_URL });
await c.connect();
try {
  const before = await c.query(
    "SELECT id, sku, name, image_url FROM nex_product WHERE id = $1",
    [PRODUCT_ID],
  );
  console.log("    before:", before.rows[0]);

  await c.query(
    "UPDATE nex_product SET image_url = $2, updated_at = now() WHERE id = $1",
    [PRODUCT_ID, imageUrl],
  );

  const after = await c.query(
    "SELECT id, sku, name, image_url, section_id FROM nex_product WHERE id = $1",
    [PRODUCT_ID],
  );
  console.log("    after :", after.rows[0]);

  if (after.rows[0].image_url !== imageUrl) {
    throw new Error("image_url did not persist");
  }

  const section = await c.query(
    "SELECT name, sort_order FROM nex_product_section WHERE id = $1",
    [after.rows[0].section_id],
  );
  console.log(
    `    section: ${section.rows[0]?.name} · sort_order=${section.rows[0]?.sort_order}`,
  );
} finally {
  await c.end();
}

const evidenceDir = resolve(REPO, "evidence", "x-rated-seed");
mkdirSync(evidenceDir, { recursive: true });
const stamp = new Date().toISOString().replace(/[:.]/g, "-");
const outPath = resolve(
  evidenceDir,
  `scaffolders-first-image-belt-2-${stamp}.json`,
);
writeFileSync(
  outPath,
  JSON.stringify(
    {
      timestamp: new Date().toISOString(),
      product_id: PRODUCT_ID,
      image_url: imageUrl,
      object_path: objectPath,
      bytes: finalBuf.length,
      content_type: contentType,
    },
    null,
    2,
  ),
);
console.log(`[done] ${outPath}`);
console.log(`[done] XRTB-001 image_url set → ${imageUrl}`);
console.log(`[done] home-page first-card + product-detail hero should now render belt 2`);
