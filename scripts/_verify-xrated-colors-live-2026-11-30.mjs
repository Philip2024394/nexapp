// read-only · verify every live X-Rated product's __colors as the
// storefront page would see it after listProductsByBusiness.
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
  console.error("REFUSED · not sandbox"); process.exit(2);
}
const c = new pg.Client({ connectionString: PG_URL });
await c.connect();
try {
  const { rows } = await c.query(
    `SELECT sku, name, status, spec->'__colors' AS colors
       FROM nex_product
      WHERE business_id = '22222222-2222-4222-8222-222222299902'
        AND status = 'live'
      ORDER BY created_at DESC`
  );
  console.log(`${rows.length} live products:`);
  for (const r of rows) {
    const hexes = r.colors?.entries?.map(e => e.hex).join(", ") ?? "—";
    console.log(`  [${r.sku}] ${r.name}  →  ${hexes}`);
  }
} finally { await c.end(); }
