// scripts/_inventory-xrated-catalogue-2026-12-03.mjs
//
// Read-only · X-Rated full catalogue inventory after owner-confirmed
// third sandbox DB rotation (2026-12-03).
//
// Returns:
//   - total X-Rated product count (by business_id)
//   - per-product: id, sku, name, status, category_id, price_pence,
//     cost_pence, spec present?, description length, multi-buy readiness
//   - summary buckets: READY / COST_PENDING / RELEVANCE_PENDING / DRAFT /
//     ARCHIVED
//
// Hard refuses prod · never prints connection string or credentials.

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
if (!PG_URL) {
  console.error("REFUSED · SANDBOX_DATABASE_URL missing");
  process.exit(2);
}
if (!PG_URL.includes("kdstoyyeygcopkogqsyv")) {
  console.error("REFUSED · not sandbox ref");
  process.exit(2);
}
if (PG_URL.includes("ijvqdvsvwtwxzcqmoqit")) {
  console.error("REFUSED · prod ref present");
  process.exit(3);
}

const BIZ_ID = "22222222-2222-4222-8222-222222299902";

const c = new pg.Client({ connectionString: PG_URL });
await c.connect();
try {
  const total = await c.query(
    `SELECT COUNT(*)::int AS n FROM nex_product WHERE business_id = $1`,
    [BIZ_ID],
  );
  console.log(`X-Rated total products: ${total.rows[0].n}`);

  const byStatus = await c.query(
    `SELECT COALESCE(status,'(null)') AS status, COUNT(*)::int AS n
       FROM nex_product WHERE business_id = $1
      GROUP BY status ORDER BY n DESC`,
    [BIZ_ID],
  );
  console.log(`\nBy status:`);
  for (const r of byStatus.rows) console.log(`  ${r.status}: ${r.n}`);

  // Pull columns we actually have — probe nex_product schema
  const cols = await c.query(
    `SELECT column_name FROM information_schema.columns
      WHERE table_schema='public' AND table_name='nex_product'`,
  );
  const have = new Set(cols.rows.map((r) => r.column_name));
  const pick = (name) => (have.has(name) ? name : null);

  const colsSelect = [
    "id",
    "sku",
    "name",
    "status",
    "category_id",
    pick("price_pence"),
    pick("cost_pence"),
    pick("spec"),
    pick("description"),
    pick("supplier_url"),
    pick("created_at"),
  ]
    .filter(Boolean)
    .join(", ");

  const rows = await c.query(
    `SELECT ${colsSelect} FROM nex_product WHERE business_id = $1 ORDER BY sku NULLS LAST, created_at`,
    [BIZ_ID],
  );

  console.log(`\nPer-product inventory (${rows.rows.length}):`);
  console.log(
    `${"SKU".padEnd(14)} ${"id (short)".padEnd(14)} ${"status".padEnd(10)} ${"price".padStart(7)} ${"cost".padStart(7)} spec desc  name`,
  );
  const buckets = {
    READY: 0,
    COST_PENDING: 0,
    SPEC_PENDING: 0,
    DRAFT: 0,
    ARCHIVED: 0,
    OTHER: 0,
  };
  for (const r of rows.rows) {
    const idShort = String(r.id).slice(0, 8);
    const sku = (r.sku ?? "(no sku)").padEnd(14);
    const status = (r.status ?? "(null)").padEnd(10);
    const price = r.price_pence == null ? "   -   " : String(r.price_pence).padStart(7);
    const cost = r.cost_pence == null ? "   -   " : String(r.cost_pence).padStart(7);
    const spec = r.spec && Object.keys(r.spec || {}).length ? "Y" : "n";
    const descLen = (r.description ?? "").length;
    const desc = String(descLen).padStart(4);
    const name = (r.name ?? "").slice(0, 60);
    console.log(`${sku} ${idShort.padEnd(14)} ${status} ${price} ${cost}  ${spec}  ${desc}  ${name}`);

    const hasCost = r.cost_pence != null && r.cost_pence > 0;
    const hasSpec = !!(r.spec && Object.keys(r.spec || {}).length);
    if ((r.status ?? "").toLowerCase() === "archived") buckets.ARCHIVED += 1;
    else if ((r.status ?? "").toLowerCase() === "draft") buckets.DRAFT += 1;
    else if (!hasCost) buckets.COST_PENDING += 1;
    else if (!hasSpec) buckets.SPEC_PENDING += 1;
    else if ((r.status ?? "").toLowerCase() === "active" || r.status == null) buckets.READY += 1;
    else buckets.OTHER += 1;
  }

  console.log(`\nMulti-buy readiness buckets:`);
  for (const [k, v] of Object.entries(buckets)) console.log(`  ${k}: ${v}`);
} finally {
  await c.end();
}
