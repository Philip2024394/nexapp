// scripts/_update-xrated-lifting-and-lanyard-2026-11-30.mjs
//
// Owner directive 2026-11-30 · two unrelated edits for X-Rated Tool
// Belts, done in one transactional script so a failure on either
// leaves the DB untouched.
//
// A · Lifting Bags prices (image shows "30kg - 50kg · UK STANDARDS")
//   · XRTB-024 "Heavy-Duty Lifting Bag" → 50 kg · £12.99 GBP
//   · XRTB-025 "Construction Lifting Bag" → 30 kg · £10.99 GBP
//   Mapping: heavy-duty = higher capacity (50 kg), construction =
//   standard capacity (30 kg). Also strip the "PLACEHOLDER NAME"
//   suffix and rename each product to reflect its kg capacity so
//   the storefront finally reads a real product name instead of a
//   placeholder marker. Descriptions remain placeholder so the
//   owner still sees the "owner to supply" cue.
//
// B · Safety Elastic Lanyards (XRTB-021) colour order
//   · Current __colors: Black · Yellow · Green · Red · Orange
//   · Owner-specified order: Black · Orange · Green · Yellow · Red
//   Same five colours, same hexes, just reordered to match the
//   sequence the owner asked for in-line.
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

// A · Lifting Bags
const LIFTING = [
  { sku: "XRTB-024", name: "50 kg Lifting Bag", pence: 1299 }, // Heavy-Duty → 50 kg
  { sku: "XRTB-025", name: "30 kg Lifting Bag", pence: 1099 }, // Construction → 30 kg
];

// B · Safety Elastic Lanyards colour palette, ordered per owner
const LANYARD_SKU = "XRTB-021";
const LANYARD_COLORS = {
  entries: [
    { name: "Black",  hex: "#000000", position: 0 },
    { name: "Orange", hex: "#FF7A1F", position: 1 },
    { name: "Green",  hex: "#1F9A4C", position: 2 },
    { name: "Yellow", hex: "#F4C92F", position: 3 },
    { name: "Red",    hex: "#D01E2A", position: 4 },
  ],
};

const c = new pg.Client({ connectionString: PG_URL });
await c.connect();

try {
  await c.query("BEGIN");

  // ---- A · Lifting Bags price + rename ---------------------------------
  for (const { sku, name, pence } of LIFTING) {
    const before = await c.query(
      "SELECT sku, name, price_pence, currency FROM nex_product WHERE business_id = $1 AND sku = $2",
      [BIZ_ID, sku],
    );
    if (!before.rows[0]) throw new Error(`${sku} not found for ${BIZ_ID}`);
    console.log(`[A] ${sku} before · "${before.rows[0].name}" · £${(before.rows[0].price_pence/100).toFixed(2)} ${before.rows[0].currency}`);

    const { rows } = await c.query(
      `UPDATE nex_product
         SET name = $3, price_pence = $4, currency = 'GBP', updated_at = now()
       WHERE business_id = $1 AND sku = $2
       RETURNING sku, name, price_pence, currency`,
      [BIZ_ID, sku, name, pence],
    );
    console.log(`[A] ${sku} after  · "${rows[0].name}" · £${(rows[0].price_pence/100).toFixed(2)} ${rows[0].currency}`);
  }

  // ---- B · Safety Elastic Lanyards colour reorder ----------------------
  const beforeL = await c.query(
    "SELECT sku, name, spec FROM nex_product WHERE business_id = $1 AND sku = $2",
    [BIZ_ID, LANYARD_SKU],
  );
  if (!beforeL.rows[0]) throw new Error(`${LANYARD_SKU} not found`);
  console.log(`\n[B] ${LANYARD_SKU} · "${beforeL.rows[0].name}"`);
  console.log(`    before colours: ${JSON.stringify(beforeL.rows[0].spec.__colors?.entries?.map(e=>e.name))}`);

  // Preserve any non-__colors keys in spec; replace only __colors
  const nextSpec = {
    ...(beforeL.rows[0].spec ?? {}),
    __colors: LANYARD_COLORS,
  };
  const { rows: afterL } = await c.query(
    `UPDATE nex_product
       SET spec = $3::jsonb, updated_at = now()
     WHERE business_id = $1 AND sku = $2
     RETURNING sku, name, spec`,
    [BIZ_ID, LANYARD_SKU, JSON.stringify(nextSpec)],
  );
  console.log(`    after  colours: ${JSON.stringify(afterL[0].spec.__colors.entries.map(e=>e.name))}`);

  await c.query("COMMIT");
  console.log("\n[tx] COMMIT ok");
} catch (e) {
  await c.query("ROLLBACK");
  console.error(`REFUSED · rolled back · ${e.message}`);
  process.exit(9);
} finally {
  await c.end();
}

// ---- readback -----------------------------------------------------------
const v = new pg.Client({ connectionString: PG_URL });
await v.connect();
try {
  const { rows: lifting } = await v.query(
    `SELECT sku, name, price_pence, currency
       FROM nex_product
      WHERE business_id = $1 AND sku IN ('XRTB-024','XRTB-025')
      ORDER BY sku`,
    [BIZ_ID],
  );
  console.log("\nLifting Bags:");
  for (const r of lifting) console.log(`  [${r.sku}] ${r.name} · £${(r.price_pence/100).toFixed(2)} ${r.currency}`);

  const { rows: lan } = await v.query(
    `SELECT sku, name, spec FROM nex_product WHERE business_id = $1 AND sku = $2`,
    [BIZ_ID, LANYARD_SKU],
  );
  console.log(`\n${lan[0].sku} ${lan[0].name}:`);
  for (const c of lan[0].spec.__colors.entries) console.log(`  [${c.position}] ${c.name.padEnd(8)} ${c.hex}`);
} finally {
  await v.end();
}
