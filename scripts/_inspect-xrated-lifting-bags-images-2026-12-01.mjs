// scripts/_inspect-xrated-lifting-bags-images-2026-12-01.mjs
//
// Sandbox-only inspection · reports every product in X-Rated Tool
// Belts' Lifting Bags section and what image data each one carries:
//   · image_url (the card's main image)
//   · gallery_urls count + first few entries (product-page thumbnails)
//   · status
//
// Read-only · refuses prod.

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
  console.error("REFUSED · PG url"); process.exit(3);
}
if (PG_URL.includes("ijvqdvsvwtwxzcqmoqit")) {
  console.error("REFUSED · prod"); process.exit(4);
}

const BIZ_ID = "22222222-2222-4222-8222-222222299902";

const pgc = new pg.Client({ connectionString: PG_URL });

async function main() {
  await pgc.connect();

  const sec = await pgc.query(
    `SELECT id, name, sort_order FROM public.nex_product_section
      WHERE business_id = $1 AND name = 'Lifting Bags' LIMIT 1`,
    [BIZ_ID]
  );
  if (sec.rowCount === 0) { console.error("Lifting Bags section not found"); process.exit(1); }
  const section = sec.rows[0];
  console.log(`[section] ${section.name} · ${section.id} · sort=${section.sort_order}`);

  const prods = await pgc.query(
    `SELECT id, sku, name, status, image_url, gallery_urls, price_pence, created_at
       FROM public.nex_product
      WHERE business_id = $1 AND section_id = $2
      ORDER BY created_at DESC`,
    [BIZ_ID, section.id]
  );
  console.log(`[products] ${prods.rowCount} rows:`);
  for (const r of prods.rows) {
    const gal = Array.isArray(r.gallery_urls) ? r.gallery_urls : [];
    console.log(`  · ${r.sku} · ${r.name}`);
    console.log(`    status=${r.status} · price=${r.price_pence}p`);
    console.log(`    image_url=${r.image_url ?? "<null>"}`);
    console.log(`    gallery_urls=${gal.length} entries${gal.length > 0 ? " · first: " + gal[0] : ""}`);
    if (gal.length > 1) {
      for (let i = 1; i < gal.length; i++) console.log(`                       [${i}]: ${gal[i]}`);
    }
  }

  await pgc.end();
}

main().catch((e) => { console.error("[FATAL]", e); process.exit(1); });
