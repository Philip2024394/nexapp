// X-Rated Tool Belts · global product-page presentation rule backfill.
// Sealed 2026-12-01.
//
// Companion to `_audit-xrated-product-presentation-rule-2026-12-01.mjs`.
// The audit identifies live products where `stock_status` is null;
// this script sets them to the smallest safe default `in_stock` so the
// customer-facing hero badge renders a correct availability instead
// of nothing. Products with existing `low_stock` / `made_to_order` /
// `sold_out` values are LEFT ALONE · the audit is the source of truth
// for which ones need the write.
//
// Preview mode by default · prints the exact UPDATE plan and the row
// list. Pass `--apply` to actually write. Sandbox only · refuses prod.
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

const APPLY = process.argv.includes("--apply");
console.log(`mode: ${APPLY ? "APPLY · will write" : "PREVIEW · read-only"}`);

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

  const targets = await c.query(
    `SELECT id, sku, name
       FROM nex_product
      WHERE business_id = $1
        AND status = 'live'
        AND stock_status IS NULL
      ORDER BY sku NULLS LAST, name`,
    [businessId],
  );
  console.log(`live rows missing stock_status: ${targets.rowCount}`);
  for (const p of targets.rows) {
    console.log(`  → ${p.sku ?? "(no sku)"} · ${p.name} · ${p.id}`);
  }
  if (targets.rowCount === 0) {
    console.log("nothing to backfill · exit");
    process.exit(0);
  }

  if (!APPLY) {
    console.log("\npreview only · rerun with `--apply` to write");
    process.exit(0);
  }

  await c.query("BEGIN");
  const upd = await c.query(
    `UPDATE nex_product
        SET stock_status = 'in_stock'
      WHERE business_id = $1
        AND status = 'live'
        AND stock_status IS NULL
      RETURNING id, sku, name, stock_status`,
    [businessId],
  );
  console.log(`\nrows updated: ${upd.rowCount}`);
  for (const p of upd.rows) {
    console.log(`  ✓ ${p.sku ?? "(no sku)"} · ${p.name} · ${p.stock_status}`);
  }
  await c.query("COMMIT");
  console.log("\nCOMMIT · done");

  // Re-check · prove no live rows remain missing stock_status.
  const re = await c.query(
    `SELECT COUNT(*)::int AS n
       FROM nex_product
      WHERE business_id = $1
        AND status = 'live'
        AND stock_status IS NULL`,
    [businessId],
  );
  console.log(`post-write live rows missing stock_status: ${re.rows[0].n}`);
} catch (e) {
  await c.query("ROLLBACK").catch(() => {});
  console.error("error · rolled back", e);
  process.exit(5);
} finally {
  await c.end();
}
