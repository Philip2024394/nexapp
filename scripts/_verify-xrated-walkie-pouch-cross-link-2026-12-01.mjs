// scripts/_verify-xrated-walkie-pouch-cross-link-2026-12-01.mjs
//
// Verify that the Option 2 cross-sell wiring is correctly stamped in
// sandbox so that the product page server (page.tsx) will actually
// hydrate `accessoryProduct` when it loads the walkie-talkie.
//
// Checks:
//   1. XRTB-030 exists · live · business_id resolves
//   2. spec.related.accessory_product_id is a UUID
//   3. that UUID resolves to XRTB-031 pouch · live · SAME business_id
//
// Sandbox-only · refuses prod.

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

if (!PG_URL || !PG_URL.includes("kdstoyyeygcopkogqsyv")) { console.error("REFUSED · PG url"); process.exit(3); }
if (PG_URL.includes("ijvqdvsvwtwxzcqmoqit")) { console.error("REFUSED · prod"); process.exit(4); }

const BIZ_ID = "22222222-2222-4222-8222-222222299902";

const pgc = new pg.Client({ connectionString: PG_URL });

async function main() {
  await pgc.connect();

  const walkieRes = await pgc.query(
    `SELECT id, sku, name, status, business_id, price_pence, currency,
            image_url, gallery_urls, spec
       FROM public.nex_product
      WHERE business_id = $1 AND sku = $2 LIMIT 1`,
    [BIZ_ID, "XRTB-030"]
  );
  if (walkieRes.rowCount === 0) { console.error("FAIL · XRTB-030 missing"); process.exit(1); }
  const w = walkieRes.rows[0];
  console.log("[A] XRTB-030", { id: w.id, status: w.status, price_pence: w.price_pence, gallery_count: Array.isArray(w.gallery_urls) ? w.gallery_urls.length : 0 });

  const related = w.spec?.related ?? null;
  console.log("[B] spec.related:", related);
  if (!related || typeof related.accessory_product_id !== "string") {
    console.error("FAIL · spec.related.accessory_product_id missing or wrong type");
    process.exit(2);
  }
  const accId = related.accessory_product_id;

  const sizes = w.spec?.__sizes?.entries ?? null;
  console.log("[C] __sizes.entries:", sizes);

  const pouchRes = await pgc.query(
    `SELECT id, sku, name, status, business_id, price_pence, currency, image_url
       FROM public.nex_product
      WHERE id = $1 LIMIT 1`,
    [accId]
  );
  if (pouchRes.rowCount === 0) { console.error(`FAIL · accessory id ${accId} not found`); process.exit(5); }
  const p = pouchRes.rows[0];
  console.log("[D] accessory lookup:", p);

  const passes = [];
  const fails = [];
  (w.status === "live" ? passes : fails).push(`walkie status=${w.status} (expected live)`);
  (p.status === "live" ? passes : fails).push(`pouch status=${p.status} (expected live)`);
  (p.business_id === w.business_id ? passes : fails).push(`pouch business_id matches walkie (same shop)`);
  (p.sku === "XRTB-031" ? passes : fails).push(`pouch sku=${p.sku} (expected XRTB-031)`);
  (p.price_pence === 600 ? passes : fails).push(`pouch price=${p.price_pence}p (expected 600)`);
  (Array.isArray(sizes) && sizes.length === 3 ? passes : fails).push(`walkie sizes count=${sizes?.length} (expected 3)`);

  console.log("");
  console.log("PASS:");
  for (const m of passes) console.log("  ✓", m);
  if (fails.length > 0) {
    console.log("FAIL:");
    for (const m of fails) console.log("  ✗", m);
  }

  console.log("");
  console.log(`[URLs to browser-verify]`);
  console.log(`  walkie: http://localhost:3008/nex-native/product/${w.id}`);
  console.log(`  pouch : http://localhost:3008/nex-native/product/${p.id}`);

  await pgc.end();
  if (fails.length > 0) process.exit(1);
}

main().catch((e) => { console.error("[FATAL]", e); process.exit(1); });
