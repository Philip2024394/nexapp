// scripts/_seed-xrated-tool-safety-lanyards-3-plus-description-2026-11-29.mjs
//
// Owner directive 2026-11-29 · two coupled actions:
//   (a) "write me description for tool safty lanyards in english -
//        with spec" (Indonesian source supplied in-conversation).
//   (b) "this is the third image for tool safty lanyards ·
//        'c:/Users/Victus/Downloads/Heavy-Duty Reflective Safety Lanyard.png'".
//
// Interpretation:
//   · The supplied spec is a category-level product description for
//     Tool Safety Lanyards. Applied to EVERY product in the section
//     (XRTB-021 · XRTB-022 · XRTB-023). Names and prices stay as
//     placeholders — owner has not supplied those yet, and the
//     sealed carve-out forbids inventing commercial facts.
//   · The third image seeds a new product card XRTB-023 under the
//     same section, following the one-image-one-new-card rule.
//
// Sandbox-only · hard refuses prod.
//
// §DESCRIPTION — English translation of the owner's Indonesian spec,
// preserved as a single multi-line string for readability in the
// product management UI.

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

const SRC = "C:/Users/Victus/Downloads/Heavy-Duty Reflective Safety Lanyard.png";
const BUCKET = "nex-business-assets";

const BIZ_ID = "22222222-2222-4222-8222-222222299902";
const SECTION_ID = "bcfe269f-e387-4a53-a489-1c01ab5db9bc"; // Tool Safety Lanyards
const SECTION_NAME_DISPLAY = "Tool Safety Lanyards";

// Owner-authored category description · English translation of the
// Indonesian source supplied 2026-11-29. Applied to every product in
// the Tool Safety Lanyards section.
const CATEGORY_DESCRIPTION = `Tool Safety Lanyard — heavy-duty tether for working at height.

DIMENSIONS AND MATERIALS:
• Natural length when untensioned: 60 cm · stretches up to 90 cm under load.
• Webbing connection width: 2 cm · maximum working load 5 kg.
• Upper carabiner: solid metal construction with a secure spring-gate closure.
• Main cord: high-grade synthetic nylon · highly elastic and long-wearing.

PRIMARY FUNCTION AND USE:
• Purpose-built to prevent tools from dropping accidentally while working at height.
• Clip the metal carabiner to a harness D-ring, tool belt, or any strong anchor point.
• Loop the lower end around the tool handle, then lock it down by sliding the plastic toggle.
• Ideal for scaffolding, telecom towers, utility poles, and roofing work.

COMPATIBILITY AND TOOL TYPES:
• Safe for hand tools including hammers, wrenches, screwdrivers, pliers, and tape measures.
• Supports cordless drills, impact drivers, and angle grinders — provided tool weight does not exceed 5 kg.
• Adjustable loop fits a wide range of tool-handle diameters for a secure attachment.`;

const NEW_SKU = "XRTB-023";
const NEW_NAME = "Reflective Safety Lanyard · PLACEHOLDER NAME";
const NEW_PRICE_PENCE = 100;
const NEW_CURRENCY = "GBP";
const NEW_STATUS = "live";
const NEW_STOCK = "in_stock";
const NEW_DEPARTMENT = "tools_diy_construction";
const NEW_CATEGORY = "access_equipment";
const OBJECT_PATH_PREFIX = "x-rated-tool-belts/products/tool-safety-lanyards-3";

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
//
//   1. Confirm section exists.
//   2. INSERT (or UPDATE) XRTB-023 with image + new description.
//   3. UPDATE description on all OTHER existing products in the same
//      section so the owner-authored spec is consistent across the
//      whole category. Name/price/stock left untouched.
//
const c = new pg.Client({ connectionString: PG_URL });
await c.connect();

let summary = {
  timestamp: new Date().toISOString(),
  image_url: imageUrl,
  object_path: objectPath,
  bytes: finalBuf.length,
  content_type: contentType,
  description_applied: CATEGORY_DESCRIPTION,
  steps: [],
};

try {
  await c.query("BEGIN");

  const secCheck = await c.query(
    "SELECT id, name FROM nex_product_section WHERE id = $1 AND business_id = $2",
    [SECTION_ID, BIZ_ID],
  );
  if (!secCheck.rows[0]) {
    await c.query("ROLLBACK");
    console.error(`REFUSED · section ${SECTION_ID} not found under ${BIZ_ID}`);
    process.exit(10);
  }
  console.log(`[C.0] section verified · "${secCheck.rows[0].name}"`);

  // C.1 · upsert XRTB-023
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
       RETURNING id, sku, name, image_url, section_id, status`,
      [
        BIZ_ID, NEW_NAME, CATEGORY_DESCRIPTION, NEW_PRICE_PENCE, NEW_CURRENCY,
        NEW_STATUS, imageUrl, NEW_STOCK,
        NEW_DEPARTMENT, NEW_CATEGORY, SECTION_ID, NEW_SKU,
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
       ) RETURNING id, sku, name, image_url, section_id, status`,
      [
        BIZ_ID, NEW_NAME, CATEGORY_DESCRIPTION, NEW_PRICE_PENCE, NEW_CURRENCY, NEW_STATUS,
        imageUrl, NEW_STOCK, NEW_SKU, NEW_DEPARTMENT, NEW_CATEGORY, SECTION_ID,
      ],
    );
    productRow = rows[0];
  }
  console.log(`[C.1] XRTB-023 →`, productRow);
  summary.steps.push({ step: "upsert_xrtb_023", product: productRow });

  // C.2 · broadcast description to all other products in the same section
  //      (excluding XRTB-023 which we just set above)
  const { rows: updated } = await c.query(
    `UPDATE nex_product
        SET description = $1, updated_at = now()
      WHERE business_id = $2 AND section_id = $3 AND sku <> $4
      RETURNING id, sku, name`,
    [CATEGORY_DESCRIPTION, BIZ_ID, SECTION_ID, NEW_SKU],
  );
  console.log(`[C.2] broadcast description to ${updated.length} sibling product(s):`);
  for (const r of updated) console.log(`      [${r.sku}] ${r.name}`);
  summary.steps.push({ step: "broadcast_description_to_section", updated });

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
    `SELECT p.sku, p.name, p.image_url IS NOT NULL AS has_image,
            LENGTH(p.description) AS desc_len, p.status
       FROM nex_product p
      WHERE p.business_id = $1 AND p.section_id = $2
      ORDER BY p.sku ASC`,
    [BIZ_ID, SECTION_ID],
  );
  console.log(`\n"${SECTION_NAME_DISPLAY}" · ${rows.length} products after seed:`);
  for (const r of rows) {
    console.log(
      `  [${r.sku}] ${r.name} · image=${r.has_image ? "set" : "NULL"} · desc=${r.desc_len}chars · ${r.status}`,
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
  `tool-safety-lanyards-third-card-plus-description-${stamp}.json`,
);
writeFileSync(outPath, JSON.stringify(summary, null, 2));
console.log(`\n[done] ${outPath}`);
console.log(`[done] XRTB-023 inserted · all 3 cards in "${SECTION_NAME_DISPLAY}" now share the owner-authored English description`);
console.log(`[done] names + prices still placeholder · supply when ready`);
