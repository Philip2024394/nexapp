// scripts/_inspect-xrated-product-schema-2026-11-30.mjs
// read-only · print nex_product column list so we know whether a
// sort_order / position column exists for intra-section ordering.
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
const c = new pg.Client({ connectionString: PG_URL });
await c.connect();
try {
  const { rows } = await c.query(
    `SELECT column_name, data_type, is_nullable
       FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'nex_product'
      ORDER BY ordinal_position`,
  );
  console.log("nex_product columns:");
  for (const r of rows) console.log(`  ${r.column_name.padEnd(28)} ${r.data_type.padEnd(28)} nullable=${r.is_nullable}`);

  console.log("\nTool Safety Lanyards current rows:");
  const { rows: prods } = await c.query(
    `SELECT p.sku, p.name, p.created_at
       FROM nex_product p JOIN nex_product_section s ON s.id = p.section_id
      WHERE p.business_id = '22222222-2222-4222-8222-222222299902'
        AND s.name = 'Tool Safety Lanyards'
      ORDER BY p.created_at DESC`,
  );
  for (const p of prods) console.log(`  ${p.sku}  ${p.name}  ${p.created_at.toISOString()}`);
} finally {
  await c.end();
}
