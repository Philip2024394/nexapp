// scripts/_seed-xrated-scaffolders-wrenches-2026-11-30.mjs
//
// Owner directive 2026-11-30 · "we need add Scaffolders Wrenches to
// the category drop down and list this product under it · product
// name 'Scaffolders Frog 9/21' · spec 235mm long · pointed double
// side scaffolding wrench ratchet style · available colours
// red / yellow / green / blue / black ·
// 'c:/Users/Victus/Downloads/Scaffolders Ratchet Wrench Essentials.png'"
//
// Per sealed memory rule (feedback_one_image_one_new_product_card ·
// 2026-11-29): one image + category name = ALWAYS INSERT a new
// nex_product row in that category's section. NEVER overwrite an
// existing product's image_url.
//
// This script:
//   1. Creates a new nex_product_section "Scaffolders Wrenches" for
//      X-Rated Tool Belts if one does not already exist
//      (idempotent on business_id + name). Sort order = next
//      available slot after the latest existing section.
//   2. Compresses the source PNG under the 2 MiB bucket cap.
//   3. Uploads to
//      `nex-business-assets/x-rated-tool-belts/products/scaffolders-wrenches-1.{ext}`
//      (upsert · idempotent).
//   4. INSERTS a new nex_product row (XRTB-027) in the new section
//      with the uploaded image URL. Idempotent on (business_id, sku):
//      UPDATE in place if XRTB-027 exists, otherwise INSERT.
//      Name + description are owner-supplied (not placeholders).
//      Price is placeholder (£1.00) until owner supplies a real one.
//   5. Stamps spec.__colors with five sealed STANDARD_COLOR_PALETTE
//      entries (Red / Yellow / Green / Blue / Black) so the product
//      page's colour picker renders consistent swatches with other
//      NEX surfaces.
//
// Sandbox-only · hard refuses prod `ijvqdvsvwtwxzcqmoqit`.
//
// §PLACEHOLDERS — owner-override targets:
//   price_pence · 100 (£1.00 placeholder — not a real sell price)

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

const SRC = "C:/Users/Victus/Downloads/Scaffolders Ratchet Wrench Essentials.png";
const BUCKET = "nex-business-assets";

const BIZ_ID = "22222222-2222-4222-8222-222222299902";
const SECTION_NAME = "Scaffolders Wrenches";

const NEW_SKU = "XRTB-027";
const NEW_NAME = "Scaffolders Frog 9/21";
const NEW_DESCRIPTION =
  "235mm long · pointed double-side scaffolding wrench · ratchet style. Available in red, yellow, green, blue and black.";
const NEW_PRICE_PENCE = 100;
const NEW_CURRENCY = "GBP";
const NEW_STATUS = "live";
const NEW_STOCK = "in_stock";
const NEW_DEPARTMENT = "tools_diy_construction";
const NEW_CATEGORY = "hand_tools";
const OBJECT_PATH_PREFIX = "x-rated-tool-belts/products/scaffolders-wrenches-1";

// Hex values are copied verbatim from STANDARD_COLOR_PALETTE in
// src/lib/nex-native/catalogue/colors-spec.ts so swatches on the
// product page match other NEX surfaces exactly.
const COLOR_ENTRIES = [
  { name: "Red",    hex: "#D01E2A", position: 0 },
  { name: "Yellow", hex: "#F4C92F", position: 1 },
  { name: "Green",  hex: "#1F9A4C", position: 2 },
  { name: "Blue",   hex: "#1E6FD9", position: 3 },
  { name: "Black",  hex: "#000000", position: 4 },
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

// -- C · DB upsert (section + product · idempotent transaction) ------------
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

  // C.1 · section · find or create. Sort-order = next free slot
  // after the existing max for this shop (so "Scaffolders Wrenches"
  // sits after every current section on the storefront).
  const existingSec = await c.query(
    "SELECT id, name, sort_order FROM nex_product_section WHERE business_id = $1 AND name = $2 LIMIT 1",
    [BIZ_ID, SECTION_NAME],
  );
  let sectionRow;
  if (existingSec.rows[0]) {
    console.log(`[C.1] section "${SECTION_NAME}" already exists · reusing`);
    sectionRow = existingSec.rows[0];
  } else {
    const { rows: maxRows } = await c.query(
      "SELECT COALESCE(MAX(sort_order), 0) + 1 AS next FROM nex_product_section WHERE business_id = $1",
      [BIZ_ID],
    );
    const nextSort = Number(maxRows[0].next);
    console.log(`[C.1] INSERT new section "${SECTION_NAME}" · sort_order=${nextSort}`);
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
  summary.steps.push({ step: "upsert_section", section: sectionRow });

  // C.2 · product · find by sku or insert · stamp spec.__colors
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
         spec = COALESCE(spec, '{}'::jsonb)
                || jsonb_build_object('__colors', $13::jsonb),
         updated_at = now()
       WHERE business_id = $1 AND sku = $12
       RETURNING id, sku, name, image_url, section_id, department_id, category_id, status,
                 spec -> '__colors' -> 'entries' AS colors`,
      [
        BIZ_ID, NEW_NAME, NEW_DESCRIPTION, NEW_PRICE_PENCE, NEW_CURRENCY,
        NEW_STATUS, imageUrl, NEW_STOCK,
        NEW_DEPARTMENT, NEW_CATEGORY, SECTION_ID, NEW_SKU,
        JSON.stringify(colorsSpec),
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
         $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12,
         jsonb_build_object('__colors', $13::jsonb)
       ) RETURNING id, sku, name, image_url, section_id, department_id, category_id, status,
                 spec -> '__colors' -> 'entries' AS colors`,
      [
        BIZ_ID, NEW_NAME, NEW_DESCRIPTION, NEW_PRICE_PENCE, NEW_CURRENCY, NEW_STATUS,
        imageUrl, NEW_STOCK, NEW_SKU, NEW_DEPARTMENT, NEW_CATEGORY, SECTION_ID,
        JSON.stringify(colorsSpec),
      ],
    );
    productRow = rows[0];
  }
  console.log("[C.2] new product:", productRow);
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
  const { rows: secs } = await v.query(
    `SELECT id, name, sort_order FROM nex_product_section
      WHERE business_id = $1 ORDER BY sort_order NULLS LAST, created_at`,
    [BIZ_ID],
  );
  console.log(`\nX-Rated Tool Belts · ${secs.length} sections after seed:`);
  for (const s of secs) console.log(`  [${s.sort_order}] ${s.name} · ${s.id}`);

  const target = secs.find((s) => s.name === SECTION_NAME);
  if (target) {
    const { rows } = await v.query(
      `SELECT p.id, p.sku, p.name, p.image_url, p.price_pence, p.currency, p.status,
              p.spec -> '__colors' -> 'entries' AS colors, p.created_at
         FROM nex_product p
        WHERE p.business_id = $1 AND p.section_id = $2
        ORDER BY p.created_at ASC`,
      [BIZ_ID, target.id],
    );
    console.log(`\n"${SECTION_NAME}" · ${rows.length} products:`);
    for (const r of rows) {
      const cs = Array.isArray(r.colors) ? r.colors.length : 0;
      console.log(
        `  [${r.sku}] ${r.name} · image=${r.image_url ? "set" : "NULL"} · colours=${cs} · ${r.status}`,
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
  `scaffolders-wrenches-new-card-${stamp}.json`,
);
writeFileSync(outPath, JSON.stringify(summary, null, 2));
console.log(`\n[done] ${outPath}`);
console.log(`[done] ${NEW_SKU} ("${NEW_NAME}") inserted in "${SECTION_NAME}" with image → ${imageUrl}`);
console.log(`[done] placeholder price £${(NEW_PRICE_PENCE / 100).toFixed(2)} · owner to supply real sell price via management UI or follow-up script`);
