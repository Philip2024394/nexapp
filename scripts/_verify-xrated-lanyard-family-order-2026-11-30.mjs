// scripts/_verify-xrated-lanyard-family-order-2026-11-30.mjs
// read-only · simulate the CoverCatalog collapse + family sort using
// the current DB state and the hardcoded override map, to confirm
// the storefront Tool Safety Lanyards tab now resolves to:
//   [1] Safety Elastic Lanyards  (XRTB-021)
//   [2] Spiral Lanyards           (XRTB-028)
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

// Mirror the override map exactly (kept in sync by hand)
const XRTB_021 = "2c482a4f-9592-4839-98e6-328c835a7bd0";
const XRTB_022 = "1d825bd4-da48-4742-9280-23adef79099b";
const XRTB_023 = "0af41f0b-37d1-4efc-9c63-ef9be685a5cf";
const XRTB_028 = "99de662f-d17e-472f-b12e-9486db62e847";
const FAMILY_LEAD = new Map([
  [XRTB_021, XRTB_021],
  [XRTB_022, XRTB_021],
  [XRTB_023, XRTB_021],
  [XRTB_028, XRTB_028],
]);
const FAMILY_ORDER = [XRTB_021, XRTB_028];
const COLLAPSE_SECTION_IDS = new Set([
  "bcfe269f-e387-4a53-a489-1c01ab5db9bc", // Tool Safety Lanyards
]);

const c = new pg.Client({ connectionString: PG_URL });
await c.connect();
try {
  // Mirrors product-service.ts listProductsByBusiness: created_at DESC
  const { rows } = await c.query(
    `SELECT p.id, p.sku, p.name, p.section_id, p.status
       FROM nex_product p
      WHERE p.business_id = '22222222-2222-4222-8222-222222299902'
        AND p.status = 'live'
      ORDER BY p.created_at DESC`,
  );

  // Simulate the Tool Safety Lanyards tab selection
  const section = "bcfe269f-e387-4a53-a489-1c01ab5db9bc";
  const scope = rows.filter((p) => p.section_id === section);
  console.log(`[scope · Tool Safety Lanyards] ${scope.length} rows`);
  for (const r of scope) console.log(`   ${r.sku}  ${r.name}  ${r.id}`);

  // Collapse
  const seen = new Set();
  const result = [];
  for (const p of scope) {
    if (p.section_id && COLLAPSE_SECTION_IDS.has(p.section_id)) {
      const declared = FAMILY_LEAD.get(p.id);
      if (declared !== undefined) {
        if (p.id !== declared) continue;
        const key = `family:${declared}`;
        if (seen.has(key)) continue;
        seen.add(key);
      } else {
        const key = `section:${p.section_id}`;
        if (seen.has(key)) continue;
        seen.add(key);
      }
    }
    result.push(p);
  }

  // Stable sort by family order
  const indexOf = (id) => {
    const i = FAMILY_ORDER.indexOf(id);
    return i === -1 ? Number.POSITIVE_INFINITY : i;
  };
  result.sort((a, b) => indexOf(a.id) - indexOf(b.id));

  console.log(`\n[catalog grid · Tool Safety Lanyards tab] ${result.length} cards:`);
  for (const r of result) console.log(`   [${r.sku}] ${r.name}  ${r.id}`);
} finally {
  await c.end();
}
