// scripts/_merge-xrated-lifting-bags-2026-11-30.mjs
//
// Owner directive 2026-11-30 · "change and we need option that user
// can order which color in 30k or 50kg and this header should be
// 30 kg - 50 kg Lifting Bag".
//
// Merge the two Lifting Bags SKUs into a single storefront product:
//
//   · XRTB-024  "50 kg Lifting Bag"  →  ARCHIVE (status='archived')
//     Preserves history, removes from storefront.
//
//   · XRTB-025  "30 kg Lifting Bag"  →  renamed to
//     "30 kg - 50 kg Lifting Bag", becomes the merged canonical row.
//     spec.__sizes  = [{30 kg · £10.99}, {50 kg · £12.99}]
//     spec.__colors = [{Red}, {Orange}, {Blue}]   (per ad image)
//     price_pence   = 1099 (base = cheapest size · default select)
//
// Transactional · one BEGIN · ROLLBACK on any error. Idempotent ·
// running twice is a no-op (archived 024 stays archived, 025 spec
// stays identical).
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
const ARCHIVE_SKU = "XRTB-024";
const MERGED_SKU = "XRTB-025";
const MERGED_NAME = "30 kg - 50 kg Lifting Bag";
const BASE_PRICE_PENCE = 1099; // matches the 30 kg size

// Sizes · 30 kg is default (position 0 · base price), 50 kg is +£2
const MERGED_SIZES = {
  entries: [
    { name: "30 kg", price_pence: 1099, position: 0 },
    { name: "50 kg", price_pence: 1299, position: 1 },
  ],
};

// Colours · visible in the ad image (red, orange, blue)
const MERGED_COLORS = {
  entries: [
    { name: "Red",    hex: "#D01E2A", position: 0 },
    { name: "Orange", hex: "#FF7A1F", position: 1 },
    { name: "Blue",   hex: "#1E6FD9", position: 2 },
  ],
};

const c = new pg.Client({ connectionString: PG_URL });
await c.connect();

try {
  await c.query("BEGIN");

  // ---- A · archive XRTB-024 ------------------------------------------
  const beforeA = await c.query(
    "SELECT id, sku, name, status FROM nex_product WHERE business_id = $1 AND sku = $2",
    [BIZ_ID, ARCHIVE_SKU],
  );
  if (!beforeA.rows[0]) throw new Error(`${ARCHIVE_SKU} not found`);
  console.log(`[A] ${ARCHIVE_SKU} before · "${beforeA.rows[0].name}" · status=${beforeA.rows[0].status}`);

  const { rows: afterA } = await c.query(
    `UPDATE nex_product
       SET status = 'archived', updated_at = now()
     WHERE business_id = $1 AND sku = $2
     RETURNING sku, name, status`,
    [BIZ_ID, ARCHIVE_SKU],
  );
  console.log(`[A] ${ARCHIVE_SKU} after  · "${afterA[0].name}" · status=${afterA[0].status}`);

  // ---- B · merge XRTB-025 → "30 kg - 50 kg Lifting Bag" --------------
  const beforeB = await c.query(
    "SELECT id, sku, name, price_pence, spec, status FROM nex_product WHERE business_id = $1 AND sku = $2",
    [BIZ_ID, MERGED_SKU],
  );
  if (!beforeB.rows[0]) throw new Error(`${MERGED_SKU} not found`);
  console.log(`\n[B] ${MERGED_SKU} before · "${beforeB.rows[0].name}" · £${(beforeB.rows[0].price_pence/100).toFixed(2)} · status=${beforeB.rows[0].status}`);
  console.log(`    spec before: ${JSON.stringify(beforeB.rows[0].spec)}`);

  const nextSpec = {
    ...(beforeB.rows[0].spec ?? {}),
    __sizes: MERGED_SIZES,
    __colors: MERGED_COLORS,
  };

  const { rows: afterB } = await c.query(
    `UPDATE nex_product
       SET name = $3,
           price_pence = $4,
           currency = 'GBP',
           spec = $5::jsonb,
           status = 'live',
           updated_at = now()
     WHERE business_id = $1 AND sku = $2
     RETURNING sku, name, price_pence, currency, spec, status`,
    [BIZ_ID, MERGED_SKU, MERGED_NAME, BASE_PRICE_PENCE, JSON.stringify(nextSpec)],
  );
  console.log(`[B] ${MERGED_SKU} after  · "${afterB[0].name}" · £${(afterB[0].price_pence/100).toFixed(2)} · status=${afterB[0].status}`);
  console.log(`    __sizes:  ${JSON.stringify(afterB[0].spec.__sizes.entries.map(e => `${e.name} £${(e.price_pence/100).toFixed(2)}`))}`);
  console.log(`    __colors: ${JSON.stringify(afterB[0].spec.__colors.entries.map(e => e.name))}`);

  await c.query("COMMIT");
  console.log("\n[tx] COMMIT ok");
} catch (e) {
  await c.query("ROLLBACK");
  console.error(`REFUSED · rolled back · ${e.message}`);
  process.exit(9);
} finally {
  await c.end();
}

// ---- readback ----------------------------------------------------------
const v = new pg.Client({ connectionString: PG_URL });
await v.connect();
try {
  const { rows } = await v.query(
    `SELECT p.sku, p.name, p.price_pence, p.currency, p.status, p.spec
       FROM nex_product p
       JOIN nex_product_section s ON s.id = p.section_id
      WHERE p.business_id = $1 AND s.name = 'Lifting Bags'
      ORDER BY p.created_at DESC`,
    [BIZ_ID],
  );
  console.log(`\nLifting Bags section · ${rows.length} rows (DESC):`);
  for (const r of rows) {
    const sizes = r.spec?.__sizes?.entries?.map(e => `${e.name}:£${(e.price_pence/100).toFixed(2)}`).join(", ") ?? "—";
    const colors = r.spec?.__colors?.entries?.map(e => e.name).join(", ") ?? "—";
    console.log(`  [${r.sku}] ${r.name} · ${r.status} · base £${(r.price_pence/100).toFixed(2)} ${r.currency}`);
    console.log(`      sizes:  ${sizes}`);
    console.log(`      colors: ${colors}`);
  }
} finally {
  await v.end();
}
