// scripts/_rename-xrated-021-safety-elastic-lanyards-2026-11-30.mjs
//
// Owner directive 2026-11-30 · XRTB-021 was seeded 2026-11-29 with
// placeholder name "Tool Safety Lanyard · PLACEHOLDER NAME". Owner
// has now supplied the real product name: "Safety Elastic Lanyards".
//
// Scope: UPDATE nex_product SET name = 'Safety Elastic Lanyards'
// WHERE business_id = x-rated-tool-belts AND sku = 'XRTB-021'.
// Nothing else changes (price, description, image, colours,
// section, stock, status all preserved). Description stays as the
// existing placeholder until the owner supplies real copy.
//
// Sandbox-only · hard refuses prod `ijvqdvsvwtwxzcqmoqit`.

import { readFileSync } from "node:fs";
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
const SKU = "XRTB-021";
const NEW_NAME = "Safety Elastic Lanyards";

const c = new pg.Client({ connectionString: PG_URL });
await c.connect();
try {
  await c.query("BEGIN");

  const before = await c.query(
    "SELECT id, sku, name, price_pence, currency, status FROM nex_product WHERE business_id = $1 AND sku = $2",
    [BIZ_ID, SKU],
  );
  if (!before.rows[0]) {
    throw new Error(`sku ${SKU} not found for business ${BIZ_ID}`);
  }
  console.log(`[before] ${before.rows[0].sku} · "${before.rows[0].name}" · £${(before.rows[0].price_pence / 100).toFixed(2)}`);

  const { rows } = await c.query(
    `UPDATE nex_product
       SET name = $3, updated_at = now()
     WHERE business_id = $1 AND sku = $2
     RETURNING id, sku, name, price_pence, currency, status`,
    [BIZ_ID, SKU, NEW_NAME],
  );
  console.log(`[after]  ${rows[0].sku} · "${rows[0].name}" · £${(rows[0].price_pence / 100).toFixed(2)}`);

  await c.query("COMMIT");
  console.log("[tx] COMMIT ok");
} catch (e) {
  await c.query("ROLLBACK");
  console.error(`REFUSED · rolled back · ${e.message}`);
  process.exit(9);
} finally {
  await c.end();
}

// Readback — confirm section line-up
const v = new pg.Client({ connectionString: PG_URL });
await v.connect();
try {
  const { rows } = await v.query(
    `SELECT p.sku, p.name, p.price_pence, p.currency
       FROM nex_product p
       JOIN nex_product_section s ON s.id = p.section_id
      WHERE p.business_id = $1 AND s.name = 'Tool Safety Lanyards'
      ORDER BY p.created_at ASC`,
    [BIZ_ID],
  );
  console.log(`\nTool Safety Lanyards · ${rows.length} products:`);
  for (const r of rows) {
    console.log(`  [${r.sku}] ${r.name} · £${(r.price_pence / 100).toFixed(2)} ${r.currency}`);
  }
} finally {
  await v.end();
}
