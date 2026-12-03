// scripts/_inventory-xrated-schema-2026-12-03.mjs
// Read-only · dump nex_product columns + report which columns are populated
// for X-Rated products (looking for research/cost/landed/multi-buy fields).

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
if (!PG_URL || !PG_URL.includes("kdstoyyeygcopkogqsyv")) { console.error("REFUSED"); process.exit(2); }
if (PG_URL.includes("ijvqdvsvwtwxzcqmoqit")) { console.error("REFUSED prod"); process.exit(3); }

const BIZ_ID = "22222222-2222-4222-8222-222222299902";
const c = new pg.Client({ connectionString: PG_URL });
await c.connect();
try {
  const cols = await c.query(
    `SELECT column_name, data_type
       FROM information_schema.columns
      WHERE table_schema='public' AND table_name='nex_product'
      ORDER BY ordinal_position`,
  );
  console.log("nex_product columns:");
  for (const r of cols.rows) console.log(`  ${r.column_name} (${r.data_type})`);

  // Also list all public tables matching product-related naming
  const rel = await c.query(
    `SELECT table_name FROM information_schema.tables
      WHERE table_schema='public' AND table_name ILIKE 'nex_product%'
      ORDER BY table_name`,
  );
  console.log("\nnex_product* tables:");
  for (const r of rel.rows) console.log(`  ${r.table_name}`);
} finally { await c.end(); }
