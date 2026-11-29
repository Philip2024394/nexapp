// scripts/_seed-xrated-lifting-bags-2026-11-29.mjs
//
// Owner directive 2026-11-29 · "this image is for new category called -
// Lifting Bgas · 'c:/Users/Victus/Downloads/Heavy-Duty Lifting Bags
// Showcase.png'". ("Bgas" treated as owner typo for "Bags".)
//
// Per sealed memory rule (feedback_one_image_one_new_product_card ·
// 2026-11-29): one image + category name = ALWAYS INSERT a new
// nex_product row in that category's section. Never overwrite an
// existing product's image_url.
//
// Target section "Lifting Bags" does not yet exist under X-Rated Tool
// Belts, so this script also CREATES the section (idempotent).
//
// This script:
//   1. Compresses the source PNG under the 2 MiB bucket cap
//      (PNG palette first, JPEG fallback).
//   2. Uploads to
//      `nex-business-assets/x-rated-tool-belts/products/lifting-bags-1.{ext}`
//      (upsert · idempotent).
//   3. Upserts the "Lifting Bags" section for X-Rated Tool Belts
//      (sort_order 3, after Scaffolders Rig Belts/Tool Rig Bag/Tool
//      Safety Lanyards).
//   4. INSERTS a new nex_product row (XRTB-024) in that section with
//      the uploaded image URL. Idempotent on (business_id, sku):
//      UPDATE in place if XRTB-024 exists, otherwise INSERT.
//   5. Uses clearly-labelled placeholders for name/price/description
//      per feedback-memory carve-out — inventing commercial facts
//      without owner permission is forbidden.
//
// Sandbox-only · hard refuses prod `ijvqdvsvwtwxzcqmoqit`.
//
// §PLACEHOLDERS — owner-override targets:
//   name        · "Heavy-Duty Lifting Bag · PLACEHOLDER NAME"
//   description · "PLACEHOLDER DESCRIPTION · owner to supply"
//   price_pence · 100  (£1.00 placeholder)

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

const SRC = "C:/Users/Victus/Downloads/Heavy-Duty Lifting Bags Showcase.png";
const BUCKET = "nex-business-assets";

const BIZ_ID = "22222222-2222-4222-8222-222222299902";
const NEW_SECTION_NAME = "Lifting Bags";
const NEW_SECTION_SORT = 3;

const NEW_SKU = "XRTB-024";
const NEW_NAME = "Heavy-Duty Lifting Bag · PLACEHOLDER NAME";
const NEW_DESCRIPTION = "PLACEHOLDER DESCRIPTION · owner to supply";
const NEW_PRICE_PENCE = 100;
const NEW_CURRENCY = "GBP";
const NEW_STATUS = "live";
const NEW_STOCK = "in_stock";
const NEW_DEPARTMENT = "tools_diy_construction";
const NEW_CATEGORY = "access_equipment";
const OBJECT_PATH_PREFIX = "x-rated-tool-belts/products/lifting-bags-1";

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

// -- C · DB upsert (idempotent transaction) --------------------------------
const c = new pg.Client({ connectionString: PG_URL });
await c.connect();

let summary = {
  timestamp: new Date().toISOString(),
  image_url: imageUrl,
  object_path: objectPath,
  bytes: finalBuf.length,
  content_type: contentType,
  steps: [],
};

try {
  await c.query("BEGIN");

  // C.0 · upsert section by (business_id, name)
  const secExisting = await c.query(
    "SELECT id, name, sort_order FROM nex_product_section WHERE business_id = $1 AND name = $2 LIMIT 1",
    [BIZ_ID, NEW_SECTION_NAME],
  );
  let sectionRow;
  if (secExisting.rows[0]) {
    console.log(`[C.0] section "${NEW_SECTION_NAME}" already exists · reusing id=${secExisting.rows[0].id}`);
    sectionRow = secExisting.rows[0];
  } else {
    const { rows } = await c.query(
      `INSERT INTO nex_product_section (business_id, name, sort_order)
         VALUES ($1, $2, $3)
       RETURNING id, name, sort_order`,
      [BIZ_ID, NEW_SECTION_NAME, NEW_SECTION_SORT],
    );
    sectionRow = rows[0];
    console.log(`[C.0] INSERT section "${sectionRow.name}" · id=${sectionRow.id} · sort_order=${sectionRow.sort_order}`);
  }
  summary.steps.push({ step: "upsert_section", section: sectionRow });

  // C.1 · upsert product
  const existing = await c.query(
    "SELECT id FROM nex_product WHERE business_id = $1 AND sku = $2 LIMIT 1",
    [BIZ_ID, NEW_SKU],
  );
  let productRow;
  if (existing.rows[0]) {
    console.log(`[C.1] ${NEW_SKU} already exists · updating in place`);
    const { rows } = await c.query(
      `UPDATE nex_product SET
         name = $2, description = $3, price_pence = $4, currency = $5,
         status = $6, image_url = $7, stock_status = $8,
         department_id = $9, category_id = $10, section_id = $11,
         updated_at = now()
       WHERE business_id = $1 AND sku = $12
       RETURNING id, sku, name, image_url, section_id, department_id, category_id, status`,
      [
        BIZ_ID, NEW_NAME, NEW_DESCRIPTION, NEW_PRICE_PENCE, NEW_CURRENCY,
        NEW_STATUS, imageUrl, NEW_STOCK,
        NEW_DEPARTMENT, NEW_CATEGORY, sectionRow.id, NEW_SKU,
      ],
    );
    productRow = rows[0];
  } else {
    console.log(`[C.1] INSERT new product ${NEW_SKU}`);
    const { rows } = await c.query(
      `INSERT INTO nex_product (
         business_id, name, description, price_pence, currency, status,
         image_url, stock_status, sku, department_id, category_id, section_id
       ) VALUES (
         $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12
       ) RETURNING id, sku, name, image_url, section_id, department_id, category_id, status`,
      [
        BIZ_ID, NEW_NAME, NEW_DESCRIPTION, NEW_PRICE_PENCE, NEW_CURRENCY, NEW_STATUS,
        imageUrl, NEW_STOCK, NEW_SKU, NEW_DEPARTMENT, NEW_CATEGORY, sectionRow.id,
      ],
    );
    productRow = rows[0];
  }
  console.log(`[C.1] ${NEW_SKU} →`, productRow);
  summary.steps.push({ step: "upsert_product", product: productRow });

  await c.query("COMMIT");
  console.log("[tx] COMMIT ok");
} catch (e) {
  await c.query("ROLLBACK");
  console.error(`REFUSED · rolled back · ${e.message}`);
  process.exit(9);
} finally {
  await c.end();
}

// -- D · readback verification ---------------------------------------------
const v = new pg.Client({ connectionString: PG_URL });
await v.connect();
try {
  const { rows: secs } = await v.query(
    `SELECT id, name, sort_order FROM nex_product_section WHERE business_id = $1 ORDER BY sort_order NULLS LAST, created_at`,
    [BIZ_ID],
  );
  console.log(`\nX-Rated Tool Belts · ${secs.rows?.length ?? secs.length} sections:`);
  for (const r of secs) console.log(`  [${r.sort_order}] ${r.name} · ${r.id}`);

  const targetSec = secs.find((s) => s.name === NEW_SECTION_NAME);
  if (targetSec) {
    const { rows } = await v.query(
      `SELECT p.id, p.sku, p.name, p.image_url, p.price_pence, p.currency, p.status
         FROM nex_product p
        WHERE p.business_id = $1 AND p.section_id = $2
        ORDER BY p.created_at ASC`,
      [BIZ_ID, targetSec.id],
    );
    console.log(`\n"${NEW_SECTION_NAME}" · ${rows.length} product(s):`);
    for (const r of rows) {
      console.log(
        `  [${r.sku}] ${r.name} · image=${r.image_url ? "set" : "NULL"} · ${r.status}`,
      );
    }
    summary.final_section_contents = rows;
  }
} finally {
  await v.end();
}

const evidenceDir = resolve(REPO, "evidence", "x-rated-seed");
mkdirSync(evidenceDir, { recursive: true });
const stamp = new Date().toISOString().replace(/[:.]/g, "-");
const outPath = resolve(
  evidenceDir,
  `lifting-bags-first-card-${stamp}.json`,
);
writeFileSync(outPath, JSON.stringify(summary, null, 2));
console.log(`\n[done] ${outPath}`);
console.log(`[done] "${NEW_SECTION_NAME}" section + XRTB-024 placeholder card seeded with image → ${imageUrl}`);
console.log(`[done] edit name/description/price via management UI or follow-up script`);
