// scripts/_inspect-xrated-lifting-bags-2026-11-30.mjs
// read-only · identify the lead product in the Lifting Bags section
// before we replace its image.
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
  // 1 · section
  const { rows: secs } = await c.query(
    `SELECT id, name, sort_order FROM nex_product_section
      WHERE business_id = '22222222-2222-4222-8222-222222299902'
        AND name = 'Lifting Bags' LIMIT 1`,
  );
  if (!secs[0]) {
    console.error("REFUSED · no Lifting Bags section");
    process.exit(3);
  }
  console.log(`section ${secs[0].id} · ${secs[0].name} · sort=${secs[0].sort_order}`);

  // 2 · products in DESC order (storefront ordering)
  const { rows: prods } = await c.query(
    `SELECT id, sku, name, image_url, created_at
       FROM nex_product
      WHERE business_id = '22222222-2222-4222-8222-222222299902'
        AND section_id = $1
      ORDER BY created_at DESC`,
    [secs[0].id],
  );
  console.log(`${prods.length} products:`);
  for (const p of prods) {
    console.log(`  [${p.sku}] ${p.name}`);
    console.log(`     id=${p.id}`);
    console.log(`     image=${p.image_url}`);
    console.log(`     created=${p.created_at.toISOString()}`);
  }
} finally {
  await c.end();
}
