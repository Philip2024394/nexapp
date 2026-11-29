// scripts/_inspect-xrated-sections-2026-11-29.mjs
//
// Read-only probe · list every nex_product_section for X-Rated Tool
// Belts so we can confirm the (department_id, category_id, slug,
// position) shape before seeding a new "Tool Safety Lanyards" section.
//
// Sandbox-only · hard refuses prod.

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
  console.error("REFUSED · prod ref");
  process.exit(3);
}

const BIZ_ID = "22222222-2222-4222-8222-222222299902";

const c = new pg.Client({ connectionString: PG_URL });
await c.connect();
try {
  const cols = await c.query(
    `SELECT column_name, data_type
       FROM information_schema.columns
      WHERE table_schema='public' AND table_name='nex_product_section'
      ORDER BY ordinal_position`,
  );
  console.log("nex_product_section columns:");
  for (const r of cols.rows) console.log(`  ${r.column_name} (${r.data_type})`);

  const secs = await c.query(
    `SELECT * FROM nex_product_section WHERE business_id = $1 ORDER BY sort_order NULLS LAST, created_at`,
    [BIZ_ID],
  );
  console.log(`\nX-Rated Tool Belts has ${secs.rows.length} section(s):`);
  for (const r of secs.rows) console.log(" ", r);

  const prodCols = await c.query(
    `SELECT column_name, data_type
       FROM information_schema.columns
      WHERE table_schema='public' AND table_name='nex_product'
      ORDER BY ordinal_position`,
  );
  console.log("\nnex_product columns:");
  for (const r of prodCols.rows) console.log(`  ${r.column_name} (${r.data_type})`);

  const skuProbe = await c.query(
    `SELECT sku FROM nex_product WHERE business_id = $1 AND sku ILIKE 'XRTB-%' ORDER BY sku DESC LIMIT 5`,
    [BIZ_ID],
  );
  console.log(`\nTop XRTB- SKUs:`);
  for (const r of skuProbe.rows) console.log(` ${r.sku}`);
} finally {
  await c.end();
}
