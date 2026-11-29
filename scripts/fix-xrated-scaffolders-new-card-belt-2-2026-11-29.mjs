// scripts/fix-xrated-scaffolders-new-card-belt-2-2026-11-29.mjs
//
// Owner directive 2026-11-29 (correction) · "each product i give will
// have its category name and must be uploaded to one product card".
//
// Fix: the prior script set belt-2 as XRTB-001's primary image,
// overwriting the existing stub. Owner wants a NEW product card
// per owner-supplied image, not a replacement on an existing row.
//
// This script:
//   1. Reverts XRTB-001.image_url back to NULL so the Classic Leather
//      Tool Belt row returns to its original stub state.
//   2. Keeps the uploaded storage object in place (the public URL is
//      still live). No duplicate upload needed.
//   3. INSERTS a new nex_product row (XRTB-019) in the Scaffolders Rig
//      Belts section whose image_url points at the already-uploaded
//      belt-2 object. Name/price use clearly-labelled placeholders
//      the owner can edit via the UI (the feedback-memory carve-out
//      forbids inventing commercial facts without permission · see
//      §PLACEHOLDERS comment below for the exact flag strings used so
//      the owner can grep + replace them fast).
//
// Sandbox-only · hard refuses prod `ijvqdvsvwtwxzcqmoqit`. Idempotent:
// guarded by (business_id, sku) existence check.
//
// §PLACEHOLDERS — owner-override targets:
//   name        · "Scaffolder's Rig Belt · PLACEHOLDER NAME"
//   description · "PLACEHOLDER DESCRIPTION · owner to supply"
//   price_pence · 100  (£1.00 placeholder — not a real sell price)

import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import pg from "pg";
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

const PG_URL = process.env.SANDBOX_DATABASE_URL ?? readEnv("SANDBOX_DATABASE_URL");
if (!PG_URL || !PG_URL.includes("kdstoyyeygcopkogqsyv")) {
  console.error("REFUSED · SANDBOX_DATABASE_URL not sandbox");
  process.exit(2);
}
if (PG_URL.includes("ijvqdvsvwtwxzcqmoqit")) {
  console.error("REFUSED · prod ref detected");
  process.exit(3);
}

const BIZ_ID = "22222222-2222-4222-8222-222222299902";
const XRTB_001_ID = "b5f037d2-0edc-499c-888f-410f259170ac";
const SECTION_NAME = "Scaffolders Rig Belts";
const SECTION_ID = "02b46535-319e-427f-823f-1360d87419a5";
const IMAGE_URL =
  "https://kdstoyyeygcopkogqsyv.supabase.co/storage/v1/object/public/nex-business-assets/x-rated-tool-belts/products/scaffolders-rig-belt-primary.png";

const NEW_SKU = "XRTB-019";
const NEW_NAME = "Scaffolder's Rig Belt · PLACEHOLDER NAME";
const NEW_DESCRIPTION = "PLACEHOLDER DESCRIPTION · owner to supply";
const NEW_PRICE_PENCE = 100;
const NEW_CURRENCY = "GBP";
const NEW_STATUS = "live";
const NEW_STOCK = "in_stock";
const NEW_DEPARTMENT = "tools_diy_construction";
const NEW_CATEGORY = "access_equipment";

const c = new pg.Client({ connectionString: PG_URL });
await c.connect();

let summary = { steps: [] };

try {
  await c.query("BEGIN");

  // 1 · Revert XRTB-001 image_url to NULL.
  const beforeXrtb001 = await c.query(
    "SELECT id, sku, image_url FROM nex_product WHERE id = $1",
    [XRTB_001_ID],
  );
  console.log("[1] XRTB-001 before revert:", beforeXrtb001.rows[0]);
  await c.query(
    "UPDATE nex_product SET image_url = NULL, updated_at = now() WHERE id = $1",
    [XRTB_001_ID],
  );
  const afterXrtb001 = await c.query(
    "SELECT id, sku, image_url FROM nex_product WHERE id = $1",
    [XRTB_001_ID],
  );
  console.log("[1] XRTB-001 after  revert:", afterXrtb001.rows[0]);
  if (afterXrtb001.rows[0].image_url !== null) {
    throw new Error("XRTB-001 image_url did not revert to NULL");
  }
  summary.steps.push({
    step: "revert_xrtb_001",
    before: beforeXrtb001.rows[0],
    after: afterXrtb001.rows[0],
  });

  // 2 · Insert new product (idempotent on SKU).
  const existing = await c.query(
    "SELECT id FROM nex_product WHERE business_id = $1 AND sku = $2 LIMIT 1",
    [BIZ_ID, NEW_SKU],
  );
  let productRow;
  if (existing.rows[0]) {
    console.log(`[2] ${NEW_SKU} already exists · updating in place`);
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
        NEW_STATUS, IMAGE_URL, NEW_STOCK,
        NEW_DEPARTMENT, NEW_CATEGORY, SECTION_ID, NEW_SKU,
      ],
    );
    productRow = rows[0];
  } else {
    console.log(`[2] INSERT new product ${NEW_SKU}`);
    const { rows } = await c.query(
      `INSERT INTO nex_product (
         business_id, name, description, price_pence, currency, status,
         image_url, stock_status, sku, department_id, category_id, section_id
       ) VALUES (
         $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12
       ) RETURNING id, sku, name, image_url, section_id, department_id, category_id, status`,
      [
        BIZ_ID, NEW_NAME, NEW_DESCRIPTION, NEW_PRICE_PENCE, NEW_CURRENCY, NEW_STATUS,
        IMAGE_URL, NEW_STOCK, NEW_SKU, NEW_DEPARTMENT, NEW_CATEGORY, SECTION_ID,
      ],
    );
    productRow = rows[0];
  }
  console.log("[2] new product:", productRow);
  summary.steps.push({ step: "upsert_new_product", product: productRow });

  await c.query("COMMIT");
  console.log("[tx] COMMIT ok");
} catch (e) {
  await c.query("ROLLBACK");
  console.error(`REFUSED · rolled back · ${e.message}`);
  process.exit(7);
} finally {
  await c.end();
}

// Read-back verification on a fresh connection.
const v = new pg.Client({ connectionString: PG_URL });
await v.connect();
try {
  const { rows } = await v.query(
    `SELECT p.id, p.sku, p.name, p.image_url, p.price_pence, p.currency, p.status,
            s.name AS section_name, p.created_at
       FROM nex_product p
       LEFT JOIN nex_product_section s ON s.id = p.section_id
      WHERE p.business_id = $1 AND p.section_id = $2
      ORDER BY p.created_at ASC`,
    [BIZ_ID, SECTION_ID],
  );
  console.log(`\nScaffolders Rig Belts · ${rows.length} products:`);
  for (const r of rows) {
    console.log(
      `  [${r.sku}] ${r.name} · image=${r.image_url ? "set" : "NULL"} · ${r.status} · ${r.id}`,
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
  `scaffolders-new-card-belt-2-${stamp}.json`,
);
writeFileSync(outPath, JSON.stringify(summary, null, 2));
console.log(`\n[done] ${outPath}`);
