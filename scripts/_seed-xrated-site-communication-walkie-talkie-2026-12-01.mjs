// scripts/_seed-xrated-site-communication-walkie-talkie-2026-12-01.mjs
//
// Owner directive 2026-12-01 · "add new category listing · Site
// Communication · first product walkie talkie · three images:
//   (1) Hytera Radios for Rugged Worksites.png              (hero)
//   (2) Hytera LED Flashlight Worksite Banner.png           (gallery 2)
//   (3) Crystal Clear Construction Communications.png       (gallery 3)
// · owner-supplied product spec & packaging text · pack sizes 1 / 2 / 4
// units, each pack bundles its own earphone / battery / antenna /
// charger / belt clip / lanyard · one manual per pack · no marketplace
// branding (no Shopee / etc) · construction-site focus".
//
// Per sealed rule (feedback_one_image_one_new_product_card ·
// 2026-11-29): owner-supplied image(s) + new category name → CREATE
// the category section AND INSERT a new nex_product row.
//
// Image mapping (owner wording):
//   · image_url (storefront card thumbnail + detail-page hero)
//       = "Hytera Radios for Rugged Worksites"
//   · gallery_urls[0] = "Hytera LED Flashlight Worksite Banner"
//   · gallery_urls[1] = "Crystal Clear Construction Communications"
//
// Pack sizes (sealed __sizes substrate) — each pack entry is a cart-
// addable variant with its own price. Owner did NOT supply a sell
// price for this product, so each pack entry carries a £1.00
// PLACEHOLDER price (`price_pence: 100`). This is an explicit
// placeholder — flagged in the evidence JSON and in the script
// console output — not a real retail price. Owner to supply real
// prices via a follow-up update script or management UI.
//
// Name + description are rewritten in professional English (the
// source copy contained Indonesian marketplace language). The
// technical spec, pack contents and feature list are preserved
// verbatim from owner input.
//
// Sandbox-only · hard refuses prod `ijvqdvsvwtwxzcqmoqit`.

import { readFileSync, writeFileSync, mkdirSync, statSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import pg from "pg";
import sharp from "sharp";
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

const SB_URL = process.env.SANDBOX_SUPABASE_URL ?? readEnv("SANDBOX_SUPABASE_URL");
const SB_KEY = process.env.SANDBOX_SUPABASE_SERVICE_ROLE_KEY ?? readEnv("SANDBOX_SUPABASE_SERVICE_ROLE_KEY");
const PG_URL = process.env.SANDBOX_DATABASE_URL ?? readEnv("SANDBOX_DATABASE_URL");

if (!SB_URL || !SB_KEY || !SB_URL.includes("kdstoyyeygcopkogqsyv")) {
  console.error("REFUSED · SANDBOX_SUPABASE_URL not sandbox");
  process.exit(2);
}
if (!PG_URL || !PG_URL.includes("kdstoyyeygcopkogqsyv")) {
  console.error("REFUSED · SANDBOX_DATABASE_URL not sandbox");
  process.exit(3);
}
if (SB_URL.includes("ijvqdvsvwtwxzcqmoqit") || PG_URL.includes("ijvqdvsvwtwxzcqmoqit")) {
  console.error("REFUSED · prod ref detected");
  process.exit(4);
}

const BUCKET = "nex-business-assets";
const BIZ_ID = "22222222-2222-4222-8222-222222299902";
const SECTION_NAME = "Site Communication";

const SRC_HERO    = "C:/Users/Victus/Downloads/Hytera Radios for Rugged Worksites.png";
const SRC_LED     = "C:/Users/Victus/Downloads/Hytera LED Flashlight Worksite Banner.png";
const SRC_CRYSTAL = "C:/Users/Victus/Downloads/Crystal Clear Construction Communications.png";

const OBJECT_PATH_HERO    = "x-rated-tool-belts/products/site-comms-walkie-talkie-hero-2026-12-01";
const OBJECT_PATH_LED     = "x-rated-tool-belts/products/site-comms-walkie-talkie-led-2026-12-01";
const OBJECT_PATH_CRYSTAL = "x-rated-tool-belts/products/site-comms-walkie-talkie-crystal-2026-12-01";

const NEW_SKU = "XRTB-030";
const NEW_NAME = "Site Walkie-Talkie · Long-Range UHF Pair (10km)";
// Professional English rewrite · marketplace copy stripped · all
// technical spec + pack contents preserved from owner source text.
const NEW_DESCRIPTION = [
  "Long-range UHF walkie-talkie built for construction sites, scaffolding crews, warehouses and multi-floor jobsites where mobile signal drops out.",
  "",
  "Clear voice over steel, concrete and distance · a dependable channel for foremen, riggers, drivers and site security.",
  "",
  "Why site crews choose this radio",
  "- Long-life 2800 mAh Li-ion battery · 15–20 hours on a single charge",
  "- 12 cm fitted antenna · stronger reach and clearer audio than mini HT units",
  "- Premium loudspeaker · loud and crisp on noisy sites",
  "- Built-in LED torch for emergency and low-light callouts",
  "- Voice prompts · emergency alarm · low-battery warning · time-out timer",
  "- In-car and power-bank charging supported for long shifts",
  "- Compact handheld (198 g) · rugged, portable, one-hand friendly",
  "- Standard supplier warranty",
  "",
  "Technical specification",
  "- Frequency range: UHF 400–470 MHz",
  "- Channels: 16",
  "- Channel spacing: 25 kHz",
  "- Operating voltage: 3.7 V",
  "- Battery: 2800 mAh Li-ion",
  "- Battery life: 15–20 hours",
  "- Frequency stability: 2.5 ppm",
  "- Operating temperature: −30 to +60 °C",
  "- Antenna impedance: 50 Ω",
  "- Dimensions (with battery, without antenna): 60 × 33 × 115 mm",
  "- Weight (with battery and antenna): 198 g",
  "- Transmitter RF power output: 5 W",
  "",
  "Pack options",
  "- 1 unit  · 1 walkie-talkie · 1 earphone · 1 Li-ion battery · 1 antenna · 1 desktop charger · 1 belt clip · 1 lanyard · 1 manual",
  "- 2 units · 2 walkie-talkies · 2 earphones · 2 Li-ion batteries · 2 antennas · 2 desktop chargers · 2 belt clips · 2 lanyards · 1 manual",
  "- 4 units · 4 walkie-talkies · 4 earphones · 4 Li-ion batteries · 4 antennas · 4 desktop chargers · 4 belt clips · 4 lanyards · 1 manual",
  "",
  "How to use",
  "Switch both radios on to the same channel, then hold the push-to-talk button to speak. Release to listen.",
].join("\n");

// §PLACEHOLDERS — pack entries carry a £1.00 placeholder price because
// the owner has not yet supplied real sell prices for this product.
const NEW_PRICE_PENCE = 100;            // £1.00 placeholder (card fallback)
const NEW_CURRENCY = "GBP";
const NEW_STATUS = "live";
const NEW_STOCK = "in_stock";
const NEW_DEPARTMENT = "tools_diy_construction";
const NEW_CATEGORY = "hand_tools";

// Pack-size variants · 1 / 2 / 4 units · each at the same placeholder
// price until the owner supplies real pack pricing. The sealed
// __sizes substrate renders a segmented picker on the detail page
// and the quantity picker remains the standard NEX control.
const SIZE_ENTRIES = [
  { name: "1 unit · solo pack",  price_pence: 100, position: 0 },
  { name: "2 units · pair pack", price_pence: 100, position: 1 },
  { name: "4 units · crew pack", price_pence: 100, position: 2 },
];
const sizesSpec = { entries: SIZE_ENTRIES };

// -- A · compress + upload all three images -------------------------------

async function compressAndUpload(srcPath, objectPathPrefix) {
  console.log(`[A] compress ${srcPath}`);
  const srcSize = statSync(srcPath).size;
  console.log(`    source ${(srcSize / 1024 / 1024).toFixed(2)} MB`);
  let finalBuf = await sharp(srcPath)
    .png({ palette: true, quality: 90, compressionLevel: 9, effort: 10 })
    .toBuffer();
  let ext = "png";
  let contentType = "image/png";
  if (finalBuf.length > 2_000_000) {
    console.log(`    palette PNG ${(finalBuf.length / 1024).toFixed(1)} KB · too big · JPEG fallback`);
    finalBuf = await sharp(srcPath)
      .flatten({ background: { r: 255, g: 255, b: 255 } })
      .jpeg({ quality: 88, mozjpeg: true })
      .toBuffer();
    ext = "jpg";
    contentType = "image/jpeg";
  }
  console.log(`    final   ${(finalBuf.length / 1024).toFixed(1)} KB · ${contentType}`);
  if (finalBuf.length > 2_097_152) {
    console.error("REFUSED · still over 2 MiB bucket cap");
    process.exit(5);
  }

  const sb = createClient(SB_URL, SB_KEY, { auth: { persistSession: false } });
  const objectPath = `${objectPathPrefix}.${ext}`;
  const { error: upErr } = await sb.storage.from(BUCKET).upload(objectPath, finalBuf, {
    contentType,
    upsert: true,
    cacheControl: "31536000",
  });
  if (upErr) {
    console.error(`REFUSED · upload failed · ${upErr.message}`);
    process.exit(6);
  }
  const { data: pub } = sb.storage.from(BUCKET).getPublicUrl(objectPath);
  const imageUrl = pub?.publicUrl;
  if (!imageUrl) {
    console.error("REFUSED · public url missing");
    process.exit(7);
  }
  console.log(`    ${imageUrl}`);

  const head = await fetch(imageUrl, { method: "HEAD" });
  console.log(
    `    HEAD → ${head.status} · ${head.headers.get("content-type")} · ${head.headers.get("content-length")} B`,
  );
  if (head.status !== 200) {
    console.error("REFUSED · public URL not reachable");
    process.exit(8);
  }
  return { imageUrl, objectPath, bytes: finalBuf.length, contentType };
}

const hero    = await compressAndUpload(SRC_HERO,    OBJECT_PATH_HERO);
const led     = await compressAndUpload(SRC_LED,     OBJECT_PATH_LED);
const crystal = await compressAndUpload(SRC_CRYSTAL, OBJECT_PATH_CRYSTAL);

// -- B · DB upsert (new section + product · transactional) -----------------
const c = new pg.Client({ connectionString: PG_URL });
await c.connect();

let summary = {
  timestamp: new Date().toISOString(),
  hero, led, crystal,
  sizes: SIZE_ENTRIES,
  placeholder_price_note:
    "price_pence 100 is a £1.00 placeholder · owner has not supplied real pack pricing for XRTB-030",
  steps: [],
};

try {
  await c.query("BEGIN");

  // B.1 · section · find or create · new category "Site Communication"
  const existingSec = await c.query(
    "SELECT id, name, sort_order FROM nex_product_section WHERE business_id = $1 AND name = $2 LIMIT 1",
    [BIZ_ID, SECTION_NAME],
  );
  let sectionRow;
  if (existingSec.rows[0]) {
    console.log(`[B.1] section "${SECTION_NAME}" already exists · reusing`);
    sectionRow = existingSec.rows[0];
  } else {
    const { rows: maxRows } = await c.query(
      "SELECT COALESCE(MAX(sort_order), 0) + 1 AS next FROM nex_product_section WHERE business_id = $1",
      [BIZ_ID],
    );
    const nextSort = Number(maxRows[0].next);
    console.log(`[B.1] INSERT new section "${SECTION_NAME}" · sort_order=${nextSort}`);
    const { rows } = await c.query(
      `INSERT INTO nex_product_section (business_id, name, sort_order)
         VALUES ($1, $2, $3)
       RETURNING id, name, sort_order`,
      [BIZ_ID, SECTION_NAME, nextSort],
    );
    sectionRow = rows[0];
  }
  const SECTION_ID = sectionRow.id;
  console.log(`      → ${SECTION_ID}`);
  summary.steps.push({ step: "upsert_section", section: sectionRow });

  // B.2 · product · idempotent by (business_id, sku)
  const existing = await c.query(
    "SELECT id FROM nex_product WHERE business_id = $1 AND sku = $2 LIMIT 1",
    [BIZ_ID, NEW_SKU],
  );
  const gallery = [led.imageUrl, crystal.imageUrl];
  let productRow;
  if (existing.rows[0]) {
    console.log(`[B.2] ${NEW_SKU} already exists · updating in place`);
    const { rows } = await c.query(
      `UPDATE nex_product SET
         name = $2, description = $3, price_pence = $4, currency = $5,
         status = $6, image_url = $7, gallery_urls = $8, stock_status = $9,
         department_id = $10, category_id = $11, section_id = $12,
         spec = COALESCE(spec, '{}'::jsonb)
                || jsonb_build_object('__sizes', $14::jsonb),
         updated_at = now()
       WHERE business_id = $1 AND sku = $13
       RETURNING id, sku, name, image_url, gallery_urls, price_pence, currency, section_id,
                 status, spec -> '__sizes' -> 'entries' AS sizes`,
      [
        BIZ_ID, NEW_NAME, NEW_DESCRIPTION, NEW_PRICE_PENCE, NEW_CURRENCY,
        NEW_STATUS, hero.imageUrl, gallery, NEW_STOCK,
        NEW_DEPARTMENT, NEW_CATEGORY, SECTION_ID, NEW_SKU,
        JSON.stringify(sizesSpec),
      ],
    );
    productRow = rows[0];
  } else {
    console.log(`[B.2] INSERT new product ${NEW_SKU}`);
    const { rows } = await c.query(
      `INSERT INTO nex_product (
         business_id, name, description, price_pence, currency, status,
         image_url, gallery_urls, stock_status, sku,
         department_id, category_id, section_id, spec
       ) VALUES (
         $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13,
         jsonb_build_object('__sizes', $14::jsonb)
       ) RETURNING id, sku, name, image_url, gallery_urls, price_pence, currency, section_id,
                 status, spec -> '__sizes' -> 'entries' AS sizes`,
      [
        BIZ_ID, NEW_NAME, NEW_DESCRIPTION, NEW_PRICE_PENCE, NEW_CURRENCY,
        NEW_STATUS, hero.imageUrl, gallery, NEW_STOCK, NEW_SKU,
        NEW_DEPARTMENT, NEW_CATEGORY, SECTION_ID,
        JSON.stringify(sizesSpec),
      ],
    );
    productRow = rows[0];
  }
  console.log("[B.2] new product:", productRow);
  summary.steps.push({ step: "upsert_new_product", product: productRow });

  await c.query("COMMIT");
  console.log("[tx] COMMIT ok");
} catch (e) {
  await c.query("ROLLBACK");
  console.error(`REFUSED · rolled back · ${e.message}`);
  process.exit(9);
} finally {
  await c.end();
}

// -- C · readback verification ---------------------------------------------
const v = new pg.Client({ connectionString: PG_URL });
await v.connect();
try {
  const { rows: secs } = await v.query(
    `SELECT id, name, sort_order FROM nex_product_section
      WHERE business_id = $1 ORDER BY sort_order NULLS LAST, created_at`,
    [BIZ_ID],
  );
  console.log(`\nX-Rated Tool Belts · ${secs.length} sections after seed:`);
  for (const s of secs) console.log(`  [${s.sort_order}] ${s.name} · ${s.id}`);

  const target = secs.find((s) => s.name === SECTION_NAME);
  if (target) {
    const { rows } = await v.query(
      `SELECT p.sku, p.name, p.image_url, p.gallery_urls, p.price_pence, p.currency,
              p.status, p.spec -> '__sizes' -> 'entries' AS sizes, p.created_at
         FROM nex_product p
        WHERE p.business_id = $1 AND p.section_id = $2
        ORDER BY p.created_at DESC`,
      [BIZ_ID, target.id],
    );
    console.log(`\n"${SECTION_NAME}" · ${rows.length} products:`);
    for (const r of rows) {
      const sizeCount = Array.isArray(r.sizes) ? r.sizes.length : 0;
      console.log(`  [${r.sku}] ${r.name} · £${(r.price_pence / 100).toFixed(2)} ${r.currency} · ${sizeCount} packs · ${r.status}`);
      console.log(`     image  : ${r.image_url}`);
      console.log(`     gallery: ${JSON.stringify(r.gallery_urls)}`);
    }
    summary.final_section_contents = rows;
  }
} finally {
  await v.end();
}

const evidenceDir = resolve(REPO, "evidence", "x-rated-seed");
mkdirSync(evidenceDir, { recursive: true });
const stamp = new Date().toISOString().replace(/[:.]/g, "-");
const outPath = resolve(
  evidenceDir,
  `site-communication-walkie-talkie-new-card-${stamp}.json`,
);
writeFileSync(outPath, JSON.stringify(summary, null, 2));
console.log(`\n[done] ${outPath}`);
console.log(`[done] ${NEW_SKU} ("${NEW_NAME}") inserted in new section "${SECTION_NAME}"`);
console.log(`[done] 3 images · ${SIZE_ENTRIES.length} pack sizes · placeholder £1.00 per pack (owner to supply real pricing)`);
