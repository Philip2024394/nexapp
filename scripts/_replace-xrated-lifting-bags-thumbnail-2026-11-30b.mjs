// scripts/_replace-xrated-lifting-bags-thumbnail-2026-11-30b.mjs
//
// Owner directive 2026-11-30 (second-pass) · "this image should be
// thumbnail for lifting bags · C:/Users/Victus/Downloads/Heavy-Duty
// Lifting Bag Size Comparison.png".
//
// The Lifting Bags section (`93152dfc-6b3a-4caa-a029-7096e9a3c9fc`)
// is in `COLLAPSE_SECTION_IDS` on the storefront catalog · it
// collapses to ONE lead card. With `created_at DESC` ordering the
// lead is the newest row in the section · XRTB-025 (id
// b43fbd26-29f8-4803-a668-98cae9beb664). "Thumbnail for Lifting Bags"
// on the storefront is XRTB-025.image_url.
//
// Explicit owner "should be" directive = REPLACE the existing lead
// card's image. Per the sealed 2026-11-29 rule, the one-image-one-
// new-product default is overridden when the owner names the target
// and uses replace/change/"should be" language. Nothing else changes
// (name, price, description, section, status, stock all preserved).
//
// To avoid Supabase CDN caching the old object at the previous
// public URL (`cacheControl: 31536000` is baked into our uploads),
// we write to a NEW object path and point the DB row at the new URL.
// The previous object becomes orphaned in the bucket · acceptable
// in sandbox.
//
// Sandbox-only · hard refuses prod `ijvqdvsvwtwxzcqmoqit`.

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

const SRC = "C:/Users/Victus/Downloads/Heavy-Duty Lifting Bag Size Comparison.png";
const BUCKET = "nex-business-assets";

const BIZ_ID = "22222222-2222-4222-8222-222222299902";
const TARGET_SKU = "XRTB-025";
const TARGET_PRODUCT_ID = "b43fbd26-29f8-4803-a668-98cae9beb664";
const OBJECT_PATH_PREFIX = "x-rated-tool-belts/products/lifting-bags-3-2026-11-30";

// -- A · compress -----------------------------------------------------------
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

// -- B · upload -------------------------------------------------------------
console.log(`[B] upload to ${BUCKET}`);
const sb = createClient(SB_URL, SB_KEY, { auth: { persistSession: false } });
const objectPath = `${OBJECT_PATH_PREFIX}.${ext}`;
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

// -- C · DB update ---------------------------------------------------------
const c = new pg.Client({ connectionString: PG_URL });
await c.connect();

let summary = {
  timestamp: new Date().toISOString(),
  image_url: imageUrl,
  object_path: objectPath,
  bytes: finalBuf.length,
  content_type: contentType,
  target_sku: TARGET_SKU,
  target_product_id: TARGET_PRODUCT_ID,
  steps: [],
};

try {
  await c.query("BEGIN");

  const before = await c.query(
    "SELECT id, sku, name, image_url FROM nex_product WHERE id = $1 AND business_id = $2 AND sku = $3",
    [TARGET_PRODUCT_ID, BIZ_ID, TARGET_SKU],
  );
  if (!before.rows[0]) {
    throw new Error(`XRTB-025 not found (id/sku/business mismatch)`);
  }
  console.log(`[C] before · ${before.rows[0].sku} · ${before.rows[0].name}`);
  console.log(`         image_url=${before.rows[0].image_url}`);
  summary.steps.push({ step: "before", row: before.rows[0] });

  const { rows } = await c.query(
    `UPDATE nex_product
       SET image_url = $4, updated_at = now()
     WHERE id = $1 AND business_id = $2 AND sku = $3
     RETURNING id, sku, name, image_url, status`,
    [TARGET_PRODUCT_ID, BIZ_ID, TARGET_SKU, imageUrl],
  );
  console.log(`[C] after  · ${rows[0].sku} · ${rows[0].name}`);
  console.log(`         image_url=${rows[0].image_url}`);
  summary.steps.push({ step: "after", row: rows[0] });

  await c.query("COMMIT");
  console.log("[tx] COMMIT ok");
} catch (e) {
  await c.query("ROLLBACK");
  console.error(`REFUSED · rolled back · ${e.message}`);
  process.exit(9);
} finally {
  await c.end();
}

// -- D · readback ----------------------------------------------------------
const v = new pg.Client({ connectionString: PG_URL });
await v.connect();
try {
  const { rows } = await v.query(
    `SELECT p.sku, p.name, p.image_url, p.created_at
       FROM nex_product p
       JOIN nex_product_section s ON s.id = p.section_id
      WHERE p.business_id = $1 AND s.name = 'Lifting Bags'
      ORDER BY p.created_at DESC`,
    [BIZ_ID],
  );
  console.log(`\nLifting Bags · ${rows.length} products (DESC · lead first):`);
  for (const r of rows) {
    console.log(`  [${r.sku}] ${r.name}`);
    console.log(`     ${r.image_url}`);
  }
  summary.final_section_contents = rows;
} finally {
  await v.end();
}

const evidenceDir = resolve(REPO, "evidence", "x-rated-seed");
mkdirSync(evidenceDir, { recursive: true });
const stamp = new Date().toISOString().replace(/[:.]/g, "-");
const outPath = resolve(
  evidenceDir,
  `lifting-bags-thumbnail-replace-${stamp}.json`,
);
writeFileSync(outPath, JSON.stringify(summary, null, 2));
console.log(`\n[done] ${outPath}`);
console.log(`[done] XRTB-025 image replaced · Lifting Bags storefront thumbnail now shows ${imageUrl}`);
