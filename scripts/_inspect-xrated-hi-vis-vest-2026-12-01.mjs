// Read-only inspection of the Hi-Vis Vest product · sandbox only.
import { readFileSync } from "node:fs";
import pg from "pg";

function readEnv(k) {
  for (const l of readFileSync(".env.local", "utf8").split(/\r?\n/)) {
    const m = l.match(/^([A-Z0-9_]+)=(.*)$/);
    if (m && m[1] === k) return m[2];
  }
  return null;
}
const PG_URL = process.env.SANDBOX_DATABASE_URL ?? readEnv("SANDBOX_DATABASE_URL");
if (!PG_URL || !PG_URL.includes("kdstoyyeygcopkogqsyv")) {
  console.error("DB not sandbox · refuse");
  process.exit(3);
}

const PRODUCT_ID = "f8b1bc9e-d070-4012-8792-4a00f2b3942f";
const c = new pg.Client({ connectionString: PG_URL });
await c.connect();
try {
  const r = await c.query(
    "SELECT id, sku, name, description, price_pence, currency, image_url, gallery_urls, spec FROM nex_product WHERE id = $1",
    [PRODUCT_ID],
  );
  console.log(JSON.stringify(r.rows[0], null, 2));
} finally {
  await c.end();
}
