// scripts/_inventory-xrated-landed-cost-2026-12-03.mjs
// Read-only · for each X-Rated product, report:
//   - price_pence
//   - spec.__landed_cost.landedUnitCostPence (approved cost · drives multi-buy)
//   - spec.__research or spec.researchRecord presence
//   - spec.__industryRelevance presence
// Never print connection string.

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
  const rows = await c.query(
    `SELECT id, sku, name, status, price_pence, spec
       FROM nex_product WHERE business_id = $1 ORDER BY sku NULLS LAST, created_at`,
    [BIZ_ID],
  );

  const bucket = {
    READY: [],
    COST_PENDING: [],
    RELEVANCE_PENDING: [],
    DRAFT_NO_SPEC: [],
    ARCHIVED: [],
  };
  const specKeyCounts = new Map();

  console.log(`${"SKU".padEnd(11)} ${"status".padEnd(10)} ${"price".padStart(9)} ${"cost".padStart(9)} ${"mkup".padStart(6)} rel rsrch  name`);
  for (const r of rows.rows) {
    const spec = r.spec ?? {};
    const keys = Object.keys(spec);
    for (const k of keys) specKeyCounts.set(k, (specKeyCounts.get(k) ?? 0) + 1);

    const lc = spec.__landed_cost ?? spec._landedCost ?? spec.landedCost ?? null;
    const cost = lc ? (lc.landedUnitCostPence ?? lc.unitCostPence ?? lc.costPence ?? null) : null;
    const ir = spec.__industryRelevance ?? spec.industryRelevance ?? null;
    const res = spec.__research ?? spec.research ?? spec.researchRecord ?? null;
    const relFlag = ir ? (ir.status === "QUALIFIED" ? "Q" : ir.status === "REJECTED" ? "X" : "?") : "-";
    const resFlag = res ? "Y" : "-";

    const price = r.price_pence;
    const mkup = cost && price ? (price / cost).toFixed(2) : "   -  ";

    const sku = (r.sku ?? "(no sku)").padEnd(11);
    const status = (r.status ?? "-").padEnd(10);
    const priceStr = price == null ? "    -    " : String(price).padStart(9);
    const costStr = cost == null ? "    -    " : String(cost).padStart(9);
    console.log(`${sku} ${status} ${priceStr} ${costStr} ${String(mkup).padStart(6)}  ${relFlag}  ${resFlag}   ${(r.name ?? "").slice(0, 50)}`);

    if ((r.status ?? "").toLowerCase() === "archived") { bucket.ARCHIVED.push(r.sku); continue; }
    if (ir && ir.status === "REJECTED") { bucket.RELEVANCE_PENDING.push(r.sku); continue; }
    if (ir && ir.status !== "QUALIFIED") { bucket.RELEVANCE_PENDING.push(r.sku); continue; }
    if (cost && cost > 0) { bucket.READY.push(r.sku); continue; }
    if (keys.length === 0 && (r.status ?? "").toLowerCase() === "draft") { bucket.DRAFT_NO_SPEC.push(r.sku); continue; }
    bucket.COST_PENDING.push(r.sku);
  }

  console.log(`\nMulti-buy readiness buckets:`);
  for (const [k, v] of Object.entries(bucket)) {
    console.log(`  ${k}: ${v.length}${v.length ? " · " + v.slice(0, 10).join(", ") + (v.length > 10 ? "…" : "") : ""}`);
  }

  console.log(`\nSpec key frequency across X-Rated catalogue:`);
  const sorted = [...specKeyCounts.entries()].sort((a, b) => b[1] - a[1]);
  for (const [k, n] of sorted) console.log(`  ${k}: ${n}`);
} finally { await c.end(); }
