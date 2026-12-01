// scripts/_seed-xrated-scaffolding-ratchet-wrench-2026-11-30.mjs
//
// Owner directive 2026-11-30 · "i want to add new listing product
// under scaffolders wrenches · Scaffolding Ratchet Wrench in Action.png
// · thumbnail Scaffolding Ratchet Wrench _ Heavy-Duty Performance.png
// · sizes 17x19 / 17x21 / 19x21 / 19x22 / 19x24 / 21x23 (all
// 300mm 24T) · quantity · price £11.50".
//
// Per sealed memory rule (feedback_one_image_one_new_product_card ·
// 2026-11-29): owner-provided image(s) + category name → INSERT a new
// nex_product row in that category's section. Name is derived from
// the owner-supplied filename ("Scaffolding Ratchet Wrench"). Price is
// owner-supplied (£11.50). Sizes are owner-supplied (6 entries, same
// £11.50 each). Description is a short owner-authored line derived
// from the shared spec ("300mm · 24-tooth ratchet").
//
// Image mapping (owner wording):
//   · image_url (storefront card thumbnail + detail-page hero)
//       = Heavy-Duty Performance   (explicitly tagged "thumbnail")
//   · gallery_urls[0] (secondary detail-page gallery entry)
//       = In Action
//
// Sizes substrate:
//   · Six entries stored under `nex_product.spec.__sizes.entries`
//     (sealed sizes-spec from src/lib/nex-native/catalogue/sizes-spec.ts).
//   · All six priced at 1150 pence (£11.50 GBP). Positions 0..5 in
//     the order the owner listed them.
//   · Product-detail page (`_product-page-client.tsx:343`) already
//     consumes `extractSizes` and renders a segmented size picker ·
//     quantity picker is standard on every product page.
//
// Sandbox-only · hard refuses prod `ijvqdvsvwtwxzcqmoqit`.
//
// SKU: XRTB-029 · bumped past the latest known (XRTB-028 Spiral
// Lanyards seeded 2026-11-30). If XRTB-029 collides, the UPSERT
// branch updates in place and keeps the row.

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

const BUCKET = "nex-business-assets";
const BIZ_ID = "22222222-2222-4222-8222-222222299902";
const SECTION_NAME = "Scaffolders Wrenches";

// Owner-supplied owner image files (two Downloads).
const SRC_THUMBNAIL = "C:/Users/Victus/Downloads/Scaffolding Ratchet Wrench _ Heavy-Duty Performance.png";
const SRC_ACTION    = "C:/Users/Victus/Downloads/Scaffolding Ratchet Wrench in Action.png";

const OBJECT_PATH_THUMBNAIL = "x-rated-tool-belts/products/scaffolding-ratchet-wrench-thumb-2026-11-30";
const OBJECT_PATH_ACTION    = "x-rated-tool-belts/products/scaffolding-ratchet-wrench-action-2026-11-30";

const NEW_SKU = "XRTB-029";
const NEW_NAME = "Scaffolding Ratchet Wrench";
const NEW_DESCRIPTION =
  "300mm scaffolding ratchet wrench · 24-tooth mechanism · double-ended head. " +
  "Available in six head-size combinations (17×19, 17×21, 19×21, 19×22, 19×24, 21×23) " +
  "— pick your preferred pairing at checkout.";
const NEW_PRICE_PENCE = 1150;           // £11.50
const NEW_CURRENCY = "GBP";
const NEW_STATUS = "live";
const NEW_STOCK = "in_stock";
const NEW_DEPARTMENT = "tools_diy_construction";
const NEW_CATEGORY = "hand_tools";

// Six owner-listed sizes · same price for every size (1150 pence
// each). Position 0 is the default selection on the detail page.
const SIZE_ENTRIES = [
  { name: "17×19 · 300mm · 24T", price_pence: 1150, position: 0 },
  { name: "17×21 · 300mm · 24T", price_pence: 1150, position: 1 },
  { name: "19×21 · 300mm · 24T", price_pence: 1150, position: 2 },
  { name: "19×22 · 300mm · 24T", price_pence: 1150, position: 3 },
  { name: "19×24 · 300mm · 24T", price_pence: 1150, position: 4 },
  { name: "21×23 · 300mm · 24T", price_pence: 1150, position: 5 },
];
const sizesSpec = { entries: SIZE_ENTRIES };

// -- A · compress + upload both images -------------------------------------

async function compressAndUpload(srcPath, objectPathPrefix) {
  console.log(`[A] compress ${srcPath}`);
  const srcSize = statSync(srcPath).size;
  console.log(`    source ${(srcSize / 1024 / 1024).toFixed(2)} MB`);
  let finalBuf = await sharp(srcPath)
    .png({ palette: true, quality: 90, compressionLevel: 9, effort: 10 })
    .toBuffer();
  let ext = "png";
  let contentType = "image/png";
  if (finalBuf.length > 2_000_000) {
    console.log(`    palette PNG ${(finalBuf.length / 1024).toFixed(1)} KB · too big · JPEG fallback`);
    finalBuf = await sharp(srcPath)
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

  const sb = createClient(SB_URL, SB_KEY, { auth: { persistSession: false } });
  const objectPath = `${objectPathPrefix}.${ext}`;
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
  return { imageUrl, objectPath, bytes: finalBuf.length, contentType };
}

const thumb  = await compressAndUpload(SRC_THUMBNAIL, OBJECT_PATH_THUMBNAIL);
const action = await compressAndUpload(SRC_ACTION,    OBJECT_PATH_ACTION);

// -- B · DB upsert (section lookup + product · idempotent transaction) -----
const c = new pg.Client({ connectionString: PG_URL });
await c.connect();

let summary = {
  timestamp: new Date().toISOString(),
  thumbnail: thumb,
  action,
  sizes: SIZE_ENTRIES,
  steps: [],
};

try {
  await c.query("BEGIN");

  // B.1 · section · must already exist (XRTB-027 created it today).
  // If missing, create it as a defensive fallback (idempotent).
  const existingSec = await c.query(
    "SELECT id, name, sort_order FROM nex_product_section WHERE business_id = $1 AND name = $2 LIMIT 1",
    [BIZ_ID, SECTION_NAME],
  );
  let sectionRow;
  if (existingSec.rows[0]) {
    console.log(`[B.1] section "${SECTION_NAME}" already exists · reusing`);
    sectionRow = existingSec.rows[0];
  } else {
    const { rows: maxRows } = await c.query(
      "SELECT COALESCE(MAX(sort_order), 0) + 1 AS next FROM nex_product_section WHERE business_id = $1",
      [BIZ_ID],
    );
    const nextSort = Number(maxRows[0].next);
    console.log(`[B.1] INSERT new section "${SECTION_NAME}" · sort_order=${nextSort}`);
    const { rows } = await c.query(
      `INSERT INTO nex_product_section (business_id, name, sort_order)
         VALUES ($1, $2, $3)
       RETURNING id, name, sort_order`,
      [BIZ_ID, SECTION_NAME, nextSort],
    );
    sectionRow = rows[0];
  }
  const SECTION_ID = sectionRow.id;
  console.log(`      → ${SECTION_ID}`);
  summary.steps.push({ step: "lookup_section", section: sectionRow });

  // B.2 · product · find by sku (upsert) · stamp spec.__sizes
  const existing = await c.query(
    "SELECT id FROM nex_product WHERE business_id = $1 AND sku = $2 LIMIT 1",
    [BIZ_ID, NEW_SKU],
  );
  let productRow;
  if (existing.rows[0]) {
    console.log(`[B.2] ${NEW_SKU} already exists · updating in place`);
    const { rows } = await c.query(
      `UPDATE nex_product SET
         name = $2, description = $3, price_pence = $4, currency = $5,
         status = $6, image_url = $7, gallery_urls = $8, stock_status = $9,
         department_id = $10, category_id = $11, section_id = $12,
         spec = COALESCE(spec, '{}'::jsonb)
                || jsonb_build_object('__sizes', $14::jsonb),
         updated_at = now()
       WHERE business_id = $1 AND sku = $13
       RETURNING id, sku, name, image_url, gallery_urls, price_pence, currency, section_id,
                 status, spec -> '__sizes' -> 'entries' AS sizes`,
      [
        BIZ_ID, NEW_NAME, NEW_DESCRIPTION, NEW_PRICE_PENCE, NEW_CURRENCY,
        NEW_STATUS, thumb.imageUrl, [action.imageUrl], NEW_STOCK,
        NEW_DEPARTMENT, NEW_CATEGORY, SECTION_ID, NEW_SKU,
        JSON.stringify(sizesSpec),
      ],
    );
    productRow = rows[0];
  } else {
    console.log(`[B.2] INSERT new product ${NEW_SKU}`);
    const { rows } = await c.query(
      `INSERT INTO nex_product (
         business_id, name, description, price_pence, currency, status,
         image_url, gallery_urls, stock_status, sku,
         department_id, category_id, section_id, spec
       ) VALUES (
         $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13,
         jsonb_build_object('__sizes', $14::jsonb)
       ) RETURNING id, sku, name, image_url, gallery_urls, price_pence, currency, section_id,
                 status, spec -> '__sizes' -> 'entries' AS sizes`,
      [
        BIZ_ID, NEW_NAME, NEW_DESCRIPTION, NEW_PRICE_PENCE, NEW_CURRENCY,
        NEW_STATUS, thumb.imageUrl, [action.imageUrl], NEW_STOCK, NEW_SKU,
        NEW_DEPARTMENT, NEW_CATEGORY, SECTION_ID,
        JSON.stringify(sizesSpec),
      ],
    );
    productRow = rows[0];
  }
  console.log("[B.2] new product:", productRow);
  summary.steps.push({ step: "upsert_new_product", product: productRow });

  await c.query("COMMIT");
  console.log("[tx] COMMIT ok");
} catch (e) {
  await c.query("ROLLBACK");
  console.error(`REFUSED · rolled back · ${e.message}`);
  process.exit(9);
} finally {
  await c.end();
}

// -- C · readback verification ---------------------------------------------
const v = new pg.Client({ connectionString: PG_URL });
await v.connect();
try {
  const { rows } = await v.query(
    `SELECT p.sku, p.name, p.image_url, p.gallery_urls, p.price_pence, p.currency,
            p.status, p.spec -> '__sizes' -> 'entries' AS sizes, p.created_at
       FROM nex_product p
       JOIN nex_product_section s ON s.id = p.section_id
      WHERE p.business_id = $1 AND s.name = $2
      ORDER BY p.created_at DESC`,
    [BIZ_ID, SECTION_NAME],
  );
  console.log(`\n"${SECTION_NAME}" · ${rows.length} products (DESC · lead first):`);
  for (const r of rows) {
    const sizeCount = Array.isArray(r.sizes) ? r.sizes.length : 0;
    console.log(`  [${r.sku}] ${r.name} · £${(r.price_pence / 100).toFixed(2)} ${r.currency} · ${sizeCount} sizes · ${r.status}`);
    console.log(`     image  : ${r.image_url}`);
    console.log(`     gallery: ${JSON.stringify(r.gallery_urls)}`);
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
  `scaffolding-ratchet-wrench-new-card-${stamp}.json`,
);
writeFileSync(outPath, JSON.stringify(summary, null, 2));
console.log(`\n[done] ${outPath}`);
console.log(`[done] ${NEW_SKU} ("${NEW_NAME}") inserted in "${SECTION_NAME}"`);
console.log(`[done] price £${(NEW_PRICE_PENCE / 100).toFixed(2)} ${NEW_CURRENCY} · ${SIZE_ENTRIES.length} sizes · image=${thumb.imageUrl} · gallery=1`);
