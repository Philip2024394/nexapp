// X-Rated Tool Belts · global product-page presentation rule audit.
// Sealed 2026-12-01.
//
// Reads every nex_product row for the X-Rated Tool Belts business
// and reports which rows violate the shared rule (missing sku or
// missing stock_status). Read-only · never writes. Sandbox only ·
// refuses prod.
//
// Companion: `_backfill-xrated-product-presentation-rule-2026-12-01.mjs`
// applies the correct values once the audit confirms what is
// missing.
import { readFileSync } from "node:fs";
import pg from "pg";

function readEnv(k) {
  for (const l of readFileSync(".env.local", "utf8").split(/\r?\n/)) {
    const m = l.match(/^([A-Z0-9_]+)=(.*)$/);
    if (m && m[1] === k) return m[2];
  }
  return null;
}

const PG_URL =
  process.env.SANDBOX_DATABASE_URL ?? readEnv("SANDBOX_DATABASE_URL");
if (!PG_URL || !PG_URL.includes("kdstoyyeygcopkogqsyv")) {
  console.error("DB not sandbox · refuse");
  process.exit(3);
}

const c = new pg.Client({ connectionString: PG_URL });
await c.connect();
try {
  const biz = await c.query(
    "SELECT id, slug, display_name FROM nex_business WHERE slug = $1",
    ["x-rated-tool-belts"],
  );
  if (biz.rowCount !== 1) {
    console.error("x-rated-tool-belts business not found");
    process.exit(4);
  }
  const businessId = biz.rows[0].id;
  console.log(`business: ${biz.rows[0].display_name} · ${businessId}`);

  const r = await c.query(
    "SELECT id, sku, name, status, stock_status FROM nex_product WHERE business_id = $1 ORDER BY sku NULLS LAST, name",
    [businessId],
  );
  console.log(`total products: ${r.rowCount}`);

  const missingSku = r.rows.filter((p) => !p.sku || p.sku.trim() === "");
  const missingStock = r.rows.filter((p) => p.stock_status === null);
  const live = r.rows.filter((p) => p.status === "live");
  const liveMissingStock = live.filter((p) => p.stock_status === null);
  const liveMissingSku = live.filter((p) => !p.sku || p.sku.trim() === "");

  console.log(`live products: ${live.length}`);
  console.log(`missing sku (all statuses): ${missingSku.length}`);
  console.log(`missing stock_status (all statuses): ${missingStock.length}`);
  console.log(`live & missing stock_status: ${liveMissingStock.length}`);
  console.log(`live & missing sku: ${liveMissingSku.length}`);

  if (liveMissingStock.length > 0) {
    console.log("\n── live rows missing stock_status ──");
    for (const p of liveMissingStock) {
      console.log(`  ${p.sku ?? "(no sku)"} · ${p.name} · ${p.id}`);
    }
  }
  if (liveMissingSku.length > 0) {
    console.log("\n── live rows missing sku ──");
    for (const p of liveMissingSku) {
      console.log(`  ${p.name} · ${p.id}`);
    }
  }

  // Stock-status distribution for reference.
  const buckets = new Map();
  for (const p of r.rows) {
    const k = p.stock_status ?? "(null)";
    buckets.set(k, (buckets.get(k) ?? 0) + 1);
  }
  console.log("\n── stock_status distribution ──");
  for (const [k, n] of buckets) console.log(`  ${k}: ${n}`);
} finally {
  await c.end();
}
