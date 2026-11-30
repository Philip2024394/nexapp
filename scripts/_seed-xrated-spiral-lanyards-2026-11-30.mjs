// scripts/_seed-xrated-spiral-lanyards-2026-11-30.mjs
//
// Owner directive 2026-11-30 · "under category - Tool Safety Lanyards
// add this product called - Spiral Lanyards and this product image
// 'c:/Users/Victus/Downloads/Colorful Safety Lanyards at Construction
// Site.png' and the colors are - black - pink - red - blue - yellow
// - green - Clear and again user can select quanity for any and add
// to cart . same as other lanyards product".
//
// This is an ADDITION to the EXISTING "Tool Safety Lanyards" section
// (id bcfe269f-e387-4a53-a489-1c01ab5db9bc), not a new section. Per
// sealed memory rule (feedback_one_image_one_new_product_card ·
// 2026-11-29): insert a new nex_product row, never overwrite.
//
// Explicit owner-supplied values:
//   · name  = "Spiral Lanyards"
//   · colors = Black · Pink · Red · Blue · Yellow · Green · Clear
//
// Inferred (not explicitly stated, flagged in commit message):
//   · price_pence = 250 (£2.50) matching sibling lanyards
//     XRTB-021/022/023 in the same section. Owner can correct if
//     this inference is wrong.
//
// Placeholder (flagged in script output):
//   · description = "PLACEHOLDER DESCRIPTION · owner to supply"
//
// Colour hex values · six are copied verbatim from the sealed
// STANDARD_COLOR_PALETTE in src/lib/nex-native/catalogue/colors-spec.ts
// so swatches stay consistent across NEX surfaces. "Clear" is not in
// the standard palette; the hex schema can't store transparency, so
// it uses a custom pale-frost #F2F6FB that reads as translucent.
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

const SRC = "C:/Users/Victus/Downloads/Colorful Safety Lanyards at Construction Site.png";
const BUCKET = "nex-business-assets";

const BIZ_ID = "22222222-2222-4222-8222-222222299902";
const SECTION_NAME = "Tool Safety Lanyards";

const NEW_SKU = "XRTB-028";
const NEW_NAME = "Spiral Lanyards";
const NEW_DESCRIPTION = "PLACEHOLDER DESCRIPTION · owner to supply";
const NEW_PRICE_PENCE = 250; // inferred — matches sibling lanyards
const NEW_CURRENCY = "GBP";
const NEW_STATUS = "live";
const NEW_STOCK = "in_stock";
const NEW_DEPARTMENT = "tools_diy_construction";
const NEW_CATEGORY = "access_equipment";
const OBJECT_PATH_PREFIX = "x-rated-tool-belts/products/spiral-lanyards-1";

// Seven colour entries · six from sealed STANDARD_COLOR_PALETTE,
// one ("Clear") custom pale-frost.
const COLOR_ENTRIES = [
  { name: "Black",  hex: "#000000", position: 0 },
  { name: "Pink",   hex: "#F7A1C2", position: 1 },
  { name: "Red",    hex: "#D01E2A", position: 2 },
  { name: "Blue",   hex: "#1E6FD9", position: 3 },
  { name: "Yellow", hex: "#F4C92F", position: 4 },
  { name: "Green",  hex: "#1F9A4C", position: 5 },
  { name: "Clear",  hex: "#F2F6FB", position: 6 },
];
const colorsSpec = { entries: COLOR_ENTRIES };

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

// -- C · DB upsert (reuse existing section · product idempotent on sku) ----
const c = new pg.Client({ connectionString: PG_URL });
await c.connect();

let summary = {
  timestamp: new Date().toISOString(),
  image_url: imageUrl,
  object_path: objectPath,
  bytes: finalBuf.length,
  content_type: contentType,
  colors: COLOR_ENTRIES,
  steps: [],
};

try {
  await c.query("BEGIN");

  // C.1 · section · must already exist (seeded 2026-11-29)
  const existingSec = await c.query(
    "SELECT id, name, sort_order FROM nex_product_section WHERE business_id = $1 AND name = $2 LIMIT 1",
    [BIZ_ID, SECTION_NAME],
  );
  if (!existingSec.rows[0]) {
    console.error(`REFUSED · section "${SECTION_NAME}" not found · expected id bcfe269f-…`);
    await c.query("ROLLBACK");
    process.exit(10);
  }
  const sectionRow = existingSec.rows[0];
  const SECTION_ID = sectionRow.id;
  console.log(`[C.1] reuse section "${SECTION_NAME}" · ${SECTION_ID} · sort=${sectionRow.sort_order}`);
  summary.steps.push({ step: "reuse_section", section: sectionRow });

  // C.2 · product · find by sku or insert · spec includes __colors
  const specJson = JSON.stringify({ __colors: colorsSpec });
  const existing = await c.query(
    "SELECT id FROM nex_product WHERE business_id = $1 AND sku = $2 LIMIT 1",
    [BIZ_ID, NEW_SKU],
  );
  let productRow;
  if (existing.rows[0]) {
    console.log(`[C.2] ${NEW_SKU} already exists · updating in place`);
    const { rows } = await c.query(
      `UPDATE nex_product SET
         name = $2, description = $3, price_pence = $4, currency = $5,
         status = $6, image_url = $7, stock_status = $8,
         department_id = $9, category_id = $10, section_id = $11,
         spec = COALESCE(spec, '{}'::jsonb) || $13::jsonb,
         updated_at = now()
       WHERE business_id = $1 AND sku = $12
       RETURNING id, sku, name, image_url, section_id, price_pence,
                 currency, status, spec -> '__colors' -> 'entries' AS colors`,
      [
        BIZ_ID, NEW_NAME, NEW_DESCRIPTION, NEW_PRICE_PENCE, NEW_CURRENCY,
        NEW_STATUS, imageUrl, NEW_STOCK,
        NEW_DEPARTMENT, NEW_CATEGORY, SECTION_ID, NEW_SKU, specJson,
      ],
    );
    productRow = rows[0];
  } else {
    console.log(`[C.2] INSERT new product ${NEW_SKU}`);
    const { rows } = await c.query(
      `INSERT INTO nex_product (
         business_id, name, description, price_pence, currency, status,
         image_url, stock_status, sku, department_id, category_id, section_id,
         spec
       ) VALUES (
         $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13::jsonb
       ) RETURNING id, sku, name, image_url, section_id, price_pence,
                  currency, status, spec -> '__colors' -> 'entries' AS colors`,
      [
        BIZ_ID, NEW_NAME, NEW_DESCRIPTION, NEW_PRICE_PENCE, NEW_CURRENCY, NEW_STATUS,
        imageUrl, NEW_STOCK, NEW_SKU, NEW_DEPARTMENT, NEW_CATEGORY, SECTION_ID,
        specJson,
      ],
    );
    productRow = rows[0];
  }
  console.log("[C.2] product row:");
  console.log(`      id=${productRow.id}`);
  console.log(`      sku=${productRow.sku} · ${productRow.name}`);
  console.log(`      £${(productRow.price_pence / 100).toFixed(2)} ${productRow.currency} · ${productRow.status}`);
  console.log(`      image=${productRow.image_url ? "set" : "NULL"}`);
  console.log(`      colours=${Array.isArray(productRow.colors) ? productRow.colors.length : 0}`);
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

// -- D · readback verification ---------------------------------------------
const v = new pg.Client({ connectionString: PG_URL });
await v.connect();
try {
  const { rows } = await v.query(
    `SELECT p.id, p.sku, p.name, p.image_url, p.price_pence, p.currency,
            p.status, p.created_at,
            p.spec -> '__colors' -> 'entries' AS colors
       FROM nex_product p
       JOIN nex_product_section s ON s.id = p.section_id
      WHERE p.business_id = $1 AND s.name = $2
      ORDER BY p.created_at ASC`,
    [BIZ_ID, SECTION_NAME],
  );
  console.log(`\n"${SECTION_NAME}" · ${rows.length} products:`);
  for (const r of rows) {
    const colours = Array.isArray(r.colors)
      ? r.colors.map((c) => c.name).join(",")
      : "-";
    console.log(
      `  [${r.sku}] ${r.name} · £${(r.price_pence / 100).toFixed(2)} · ` +
      `img=${r.image_url ? "y" : "n"} · colours=${colours}`,
    );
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
  `spiral-lanyards-new-card-${stamp}.json`,
);
writeFileSync(outPath, JSON.stringify(summary, null, 2));
console.log(`\n[done] ${outPath}`);
console.log(`[done] ${NEW_SKU} "${NEW_NAME}" inserted in "${SECTION_NAME}" with 7 colours · image → ${imageUrl}`);
console.log(`[done] price £${(NEW_PRICE_PENCE / 100).toFixed(2)} (INFERRED from sibling lanyards; change if wrong)`);
console.log(`[done] description still placeholder — owner to supply`);
