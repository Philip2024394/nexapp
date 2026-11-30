// read-only · dump spec/weight/dimensions for the 2 Lifting Bags
// products so we can infer which is the 30 kg and which is the 50 kg.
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
    `SELECT sku, name, description, price_pence, currency, spec, created_at
       FROM nex_product
      WHERE business_id = '22222222-2222-4222-8222-222222299902'
        AND sku IN ('XRTB-024','XRTB-025')
      ORDER BY created_at ASC`,
  );
  for (const r of rows) {
    console.log(`[${r.sku}] ${r.name}`);
    console.log(`  price: ${r.price_pence} ${r.currency} (£${(r.price_pence/100).toFixed(2)})`);
    console.log(`  description: ${r.description}`);
    console.log(`  spec: ${JSON.stringify(r.spec)}`);
    console.log();
  }
} finally {
  await c.end();
}
