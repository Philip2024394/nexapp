// scripts/_seed-xrated-site-clothes-hi-vis-vest-2026-12-01.mjs
//
// Owner directive 2026-12-01 · "new category called - Site Clothes -
// and first product # X RATED TOOL BELTS — HI-VIS FIVE-POCKET SAFETY
// VEST". Image:
//   C:/Users/Victus/Downloads/High-Visibility Safety Vest Advertisement.png
//
// Per sealed memory rule (feedback_one_image_one_new_product_card ·
// 2026-11-29): owner-supplied image + new category name → CREATE the
// section AND INSERT a new nex_product row.
//
// Product:
//   · Name:   "Hi-Vis Executive Safety Vest — Five Pockets, Zip Fastening"
//   · Price:  £3.68 (368 pence · GBP)
//   · Sizes:  S, M, L, XL, XXL, XXXL · all at £3.68
//   · Colours:9 options · Green, Blue, Orange, Red, Light Blue,
//                         Dark Green, Yellow, Black, Pink
//
// Pricing provenance (stored in spec.__pricing_note, NOT customer
// visible): supplier retail IDR 40,500 · X-Rated rule doubles to IDR
// 81,000 · illustrative rate IDR 22,000 = £1.00 → £3.68.
//
// Accuracy constraints (owner directive):
//   · NO fabricated fabric weights, reflective ratings, or
//     certification claims (EN ISO 20471 / CE etc).
//   · The description names only what the photograph + owner brief
//     show: five pockets, front zip, adjustable buckle, reflective
//     strips, lightweight polyester, hi-vis.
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
const SECTION_NAME = "Site Clothes";

const SRC = "C:/Users/Victus/Downloads/High-Visibility Safety Vest Advertisement.png";
const OBJECT_PATH_PREFIX = "x-rated-tool-belts/products/site-clothes-hi-vis-vest-2026-12-01";

const NEW_SKU = "XRTB-032";
const NEW_NAME = "Hi-Vis Executive Safety Vest — Five Pockets, Zip Fastening";
const NEW_DESCRIPTION = [
  "A practical, multi-pocket high-visibility safety vest designed for construction workers, scaffolders, warehouse staff, industrial workers and site personnel.",
  "",
  "Made from polyester fabric · high visibility combined with useful everyday storage.",
  "",
  "Product features",
  "- Five practical storage pockets for carrying work essentials",
  "- Front zip fastening for easy wearing and removal",
  "- Adjustable buckle fastening for a more secure, adjustable fit",
  "- Reflective safety strips",
  "- Lightweight polyester construction",
  "- Suitable for construction sites, scaffolding, warehouses, industrial workplaces, ports and general site work",
  "",
  "Available in nine colours (Green, Blue, Orange, Red, Light Blue, Dark Green, Yellow, Black and Pink) and six sizes (S, M, L, XL, XXL, XXXL).",
].join("\n");

const NEW_PRICE_PENCE = 368; // £3.68 · owner-sealed storefront price
const NEW_CURRENCY = "GBP";
const NEW_STATUS = "live";
const NEW_STOCK = "in_stock";
const NEW_DEPARTMENT = "tools_diy_construction";
const NEW_CATEGORY = "other"; // dominant XRTB category · workwear has no dedicated category_id yet

// Nine colour entries · seven from sealed STANDARD_COLOR_PALETTE,
// two ("Light Blue", "Dark Green") are high-vis workwear tones not
// in the standard palette · hexes chosen to read clearly on a card
// swatch and stay visually distinct from the base palette.
const COLOR_ENTRIES = [
  { name: "Green",      hex: "#1F9A4C", position: 0 },  // standard palette
  { name: "Blue",       hex: "#1E6FD9", position: 1 },  // standard palette
  { name: "Orange",     hex: "#FF7A1F", position: 2 },  // standard palette · brand accent
  { name: "Red",        hex: "#D01E2A", position: 3 },  // standard palette
  { name: "Light Blue", hex: "#7FC4F0", position: 4 },  // custom · hi-vis light blue
  { name: "Dark Green", hex: "#0E5B2E", position: 5 },  // custom · deeper than standard Green
  { name: "Yellow",     hex: "#F4C92F", position: 6 },  // standard palette
  { name: "Black",      hex: "#000000", position: 7 },  // standard palette
  { name: "Pink",       hex: "#F7A1C2", position: 8 },  // standard palette
];

// Six clothing sizes · all priced the same (£3.68) · the `__sizes`
// substrate still renders a segmented picker + gives the cart a per-
// line size variant tag so S and XL dedupe independently.
const SIZE_ENTRIES = [
  { name: "S",    price_pence: 368, position: 0 },
  { name: "M",    price_pence: 368, position: 1 },
  { name: "L",    price_pence: 368, position: 2 },
  { name: "XL",   price_pence: 368, position: 3 },
  { name: "XXL",  price_pence: 368, position: 4 },
  { name: "XXXL", price_pence: 368, position: 5 },
];

// Internal pricing notes · NOT rendered to customers · stored in
// spec.__pricing_note so a follow-up patch can read + edit it.
const PRICING_NOTE = {
  rule: "X Rated Tool Belts · double the Indonesian rupiah retail price then convert to GBP",
  supplier_price_idr: 40500,
  doubled_price_idr: 81000,
  exchange_rate_assumed: "IDR 22,000 = GBP 1.00",
  computed_gbp: 3.68,
  displayed_price_pence: NEW_PRICE_PENCE,
  review_note: "Exchange rate is an estimate · review when prices are updated.",
  customer_visible: false,
  sealed_on: "2026-12-01",
};

const SPEC_JSON = JSON.stringify({
  __colors: { entries: COLOR_ENTRIES },
  __sizes: { entries: SIZE_ENTRIES },
  __pricing_note: PRICING_NOTE,
});

// -- A · compress + upload image -------------------------------------------
console.log(`[A] compress ${SRC}`);
const srcSize = statSync(SRC).size;
console.log(`    source ${(srcSize / 1024 / 1024).toFixed(2)} MB`);
let finalBuf = await sharp(SRC)
  .png({ palette: true, quality: 90, compressionLevel: 9, effort: 10 })
  .toBuffer();
let ext = "png";
let contentType = "image/png";
if (finalBuf.length > 2_000_000) {
  console.log(`    palette PNG ${(finalBuf.length / 1024).toFixed(1)} KB · too big · JPEG fallback`);
  finalBuf = await sharp(SRC)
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

console.log(`[B] upload to ${BUCKET}`);
const sb = createClient(SB_URL, SB_KEY, { auth: { persistSession: false } });
const objectPath = `${OBJECT_PATH_PREFIX}.${ext}`;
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

// -- C · DB upsert (new section + product · transactional) ----------------
const c = new pg.Client({ connectionString: PG_URL });
await c.connect();

const summary = {
  timestamp: new Date().toISOString(),
  image: { url: imageUrl, object_path: objectPath, bytes: finalBuf.length, content_type: contentType },
  section_name: SECTION_NAME,
  sku: NEW_SKU,
  pricing: {
    displayed_gbp: 3.68,
    displayed_pence: NEW_PRICE_PENCE,
    currency: NEW_CURRENCY,
    pricing_note: PRICING_NOTE,
  },
  colors: COLOR_ENTRIES,
  sizes: SIZE_ENTRIES,
  steps: [],
};

try {
  await c.query("BEGIN");

  // C.1 · section · find or create · new category "Site Clothes"
  const existingSec = await c.query(
    "SELECT id, name, sort_order FROM nex_product_section WHERE business_id = $1 AND name = $2 LIMIT 1",
    [BIZ_ID, SECTION_NAME],
  );
  let sectionRow;
  if (existingSec.rows[0]) {
    console.log(`[C.1] section "${SECTION_NAME}" already exists · reusing`);
    sectionRow = existingSec.rows[0];
  } else {
    const { rows: maxRows } = await c.query(
      "SELECT COALESCE(MAX(sort_order), 0) + 1 AS next FROM nex_product_section WHERE business_id = $1",
      [BIZ_ID],
    );
    const nextSort = Number(maxRows[0].next);
    console.log(`[C.1] INSERT new section "${SECTION_NAME}" · sort_order=${nextSort}`);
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

  // C.2 · product · idempotent by (business_id, sku)
  const existing = await c.query(
    "SELECT id FROM nex_product WHERE business_id = $1 AND sku = $2 LIMIT 1",
    [BIZ_ID, NEW_SKU],
  );
  let productRow;
  if (existing.rows[0]) {
    console.log(`[C.2] ${NEW_SKU} already exists · updating in place`);
    const { rows } = await c.query(
      `UPDATE nex_product SET
         name = $2, description = $3, price_pence = $4, currency = $5,
         status = $6, image_url = $7, stock_status = $8,
         department_id = $9, category_id = $10, section_id = $11,
         spec = COALESCE(spec, '{}'::jsonb) || $13::jsonb,
         updated_at = now()
       WHERE business_id = $1 AND sku = $12
       RETURNING id, sku, name, image_url, price_pence, currency, section_id, status,
                 spec -> '__colors' -> 'entries' AS colors,
                 spec -> '__sizes' -> 'entries' AS sizes,
                 spec -> '__pricing_note' AS pricing_note`,
      [
        BIZ_ID, NEW_NAME, NEW_DESCRIPTION, NEW_PRICE_PENCE, NEW_CURRENCY,
        NEW_STATUS, imageUrl, NEW_STOCK,
        NEW_DEPARTMENT, NEW_CATEGORY, SECTION_ID, NEW_SKU, SPEC_JSON,
      ],
    );
    productRow = rows[0];
  } else {
    console.log(`[C.2] INSERT new product ${NEW_SKU}`);
    const { rows } = await c.query(
      `INSERT INTO nex_product (
         business_id, name, description, price_pence, currency, status,
         image_url, stock_status, sku, department_id, category_id, section_id,
         spec
       ) VALUES (
         $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13::jsonb
       ) RETURNING id, sku, name, image_url, price_pence, currency, section_id, status,
                  spec -> '__colors' -> 'entries' AS colors,
                  spec -> '__sizes' -> 'entries' AS sizes,
                  spec -> '__pricing_note' AS pricing_note`,
      [
        BIZ_ID, NEW_NAME, NEW_DESCRIPTION, NEW_PRICE_PENCE, NEW_CURRENCY, NEW_STATUS,
        imageUrl, NEW_STOCK, NEW_SKU, NEW_DEPARTMENT, NEW_CATEGORY, SECTION_ID,
        SPEC_JSON,
      ],
    );
    productRow = rows[0];
  }
  console.log("[C.2] product row:");
  console.log(`      id=${productRow.id}`);
  console.log(`      sku=${productRow.sku} · ${productRow.name}`);
  console.log(`      £${(productRow.price_pence / 100).toFixed(2)} ${productRow.currency} · ${productRow.status}`);
  console.log(`      image=${productRow.image_url ? "set" : "NULL"}`);
  console.log(`      colours=${Array.isArray(productRow.colors) ? productRow.colors.length : 0}`);
  console.log(`      sizes=${Array.isArray(productRow.sizes) ? productRow.sizes.length : 0}`);
  console.log(`      pricing_note.customer_visible=${productRow.pricing_note?.customer_visible}`);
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

// -- D · readback verification --------------------------------------------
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
      `SELECT p.sku, p.name, p.image_url, p.price_pence, p.currency, p.status,
              p.spec -> '__colors' -> 'entries' AS colors,
              p.spec -> '__sizes' -> 'entries' AS sizes,
              p.spec -> '__pricing_note' AS pricing_note,
              p.created_at
         FROM nex_product p
        WHERE p.business_id = $1 AND p.section_id = $2
        ORDER BY p.created_at DESC`,
      [BIZ_ID, target.id],
    );
    console.log(`\n"${SECTION_NAME}" · ${rows.length} products:`);
    for (const r of rows) {
      const colCount  = Array.isArray(r.colors) ? r.colors.length : 0;
      const sizeCount = Array.isArray(r.sizes) ? r.sizes.length : 0;
      console.log(`  [${r.sku}] ${r.name} · £${(r.price_pence / 100).toFixed(2)} ${r.currency} · ${colCount} colours · ${sizeCount} sizes · ${r.status}`);
      console.log(`     image : ${r.image_url}`);
      console.log(`     pricing_note : ${JSON.stringify(r.pricing_note)}`);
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
  `site-clothes-hi-vis-vest-new-card-${stamp}.json`,
);
writeFileSync(outPath, JSON.stringify(summary, null, 2));
console.log(`\n[done] ${outPath}`);
console.log(`[done] ${NEW_SKU} ("${NEW_NAME}") inserted in new section "${SECTION_NAME}"`);
console.log(`[done] £3.68 · 9 colours · 6 sizes · pricing_note stored (not customer-visible)`);
