// scripts/_inventory-xrated-research-tables-2026-12-03.mjs
// Read-only · find research + landed-cost tables tied to nex_product and
// report per-product research status for X-Rated.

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
  console.error("REFUSED · not sandbox");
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
  // Candidate research-related tables
  const tables = await c.query(
    `SELECT table_schema, table_name
       FROM information_schema.tables
      WHERE table_schema IN ('public','nex')
        AND (table_name ILIKE '%research%'
          OR table_name ILIKE '%candidate%'
          OR table_name ILIKE '%marketplace%'
          OR table_name ILIKE '%landed%'
          OR table_name ILIKE '%cost%'
          OR table_name ILIKE '%multi_buy%'
          OR table_name ILIKE '%multibuy%'
          OR table_name ILIKE '%price%'
          OR table_name ILIKE '%xrated%')
      ORDER BY table_schema, table_name`,
  );
  console.log("Research-related tables:");
  for (const r of tables.rows) console.log(`  ${r.table_schema}.${r.table_name}`);

  // Row counts for each (filtered to X-Rated where possible)
  console.log("\nRow counts:");
  for (const r of tables.rows) {
    const full = `"${r.table_schema}"."${r.table_name}"`;
    try {
      // Try business_id filter first
      let n = null;
      try {
        const res = await c.query(`SELECT COUNT(*)::int AS n FROM ${full} WHERE business_id = $1`, [BIZ_ID]);
        n = res.rows[0].n;
        console.log(`  ${r.table_schema}.${r.table_name} (business_id filter): ${n}`);
        continue;
      } catch {}
      // Try product_id filter (join to nex_product by biz)
      try {
        const res = await c.query(
          `SELECT COUNT(*)::int AS n FROM ${full} t
             WHERE t.product_id IN (SELECT id FROM nex_product WHERE business_id = $1)`,
          [BIZ_ID],
        );
        n = res.rows[0].n;
        console.log(`  ${r.table_schema}.${r.table_name} (product_id→biz filter): ${n}`);
        continue;
      } catch {}
      // Fallback total count
      const res = await c.query(`SELECT COUNT(*)::int AS n FROM ${full}`);
      console.log(`  ${r.table_schema}.${r.table_name} (total): ${res.rows[0].n}`);
    } catch (e) {
      console.log(`  ${r.table_schema}.${r.table_name}: error ${e.message}`);
    }
  }
} finally {
  await c.end();
}
