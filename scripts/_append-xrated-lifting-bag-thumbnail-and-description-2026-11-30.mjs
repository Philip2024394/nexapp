// scripts/_append-xrated-lifting-bag-thumbnail-and-description-2026-11-30.mjs
//
// Owner directive 2026-11-30 · (a) "add this image for thumbnail
// for lifting bags" using
//   C:/Users/Victus/Downloads/Heavy-Duty Blue Lifting Bag Infographic.png
// · the infographic is APPENDED to `nex_product.gallery_urls` for
// XRTB-025 "30 kg - 50 kg Lifting Bag" · the hero `image_url`
// stays unchanged (the earlier Industrial Lifting Bags Product
// Advertisement). Append-only · idempotent: a second run detects the
// URL already present and skips the append.
//
// (b) Set the full owner-authored description (markdown body) on
// XRTB-025 so the storefront description preview + Read-more sheet
// render the real copy instead of "PLACEHOLDER DESCRIPTION".
//
// Transactional · BEGIN/COMMIT · ROLLBACK on any error.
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

const SRC = "C:/Users/Victus/Downloads/Heavy-Duty Blue Lifting Bag Infographic.png";
const BUCKET = "nex-business-assets";
const BIZ_ID = "22222222-2222-4222-8222-222222299902";
const TARGET_SKU = "XRTB-025";
const TARGET_PRODUCT_ID = "b43fbd26-29f8-4803-a668-98cae9beb664";
const OBJECT_PATH_PREFIX =
  "x-rated-tool-belts/products/lifting-bags-infographic-2026-11-30";

const DESCRIPTION = `# Heavy-Duty Scaffolders Lifting Bags

**Built for the demands of the scaffolding trade.**

Make carrying and transporting scaffolding equipment easier with our heavy-duty Scaffolders Lifting Bags. Designed with durability and practicality in mind, these bags feature reinforced construction, triple-stitched seams and a strengthened base for added support.

Made for busy construction sites and everyday scaffolding work, they provide a practical storage and carrying solution for scaffold fittings, tools and site equipment.

### Key Features

- **Three Colours Available:** Choose from Red, Orange or Blue.
- **Triple-Stitched Construction:** Reinforced stitching for added strength and durability.
- **5cm Wide Heavy-Duty Straps:** Strong, wide webbing straps designed for comfortable handling.
- **Reinforced Base Support:** Strengthened base construction to help support the contents of the bag.
- **Heavy-Duty Fabric:** Designed for demanding working environments.
- **Practical Design:** Ideal for scaffolders, construction workers and building contractors.

### Available Colours
- Red
- Orange
- Blue

### Available Capacities
- 30kg
- 50kg

**A practical, durable lifting bag for professional scaffolders and construction trades.**

Please refer to the individual product specifications for applicable load limits and safe working capacities.`;

// -- A · compress -----------------------------------------------------------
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

// -- B · upload -------------------------------------------------------------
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
const thumbUrl = pub?.publicUrl;
if (!thumbUrl) {
  console.error("REFUSED · public url missing");
  process.exit(7);
}
console.log(`    ${thumbUrl}`);

const head = await fetch(thumbUrl, { method: "HEAD" });
console.log(
  `    HEAD → ${head.status} · ${head.headers.get("content-type")} · ${head.headers.get("content-length")} B`,
);
if (head.status !== 200) {
  console.error("REFUSED · public URL not reachable");
  process.exit(8);
}

// -- C · DB update ---------------------------------------------------------
const c = new pg.Client({ connectionString: PG_URL });
await c.connect();

try {
  await c.query("BEGIN");

  const before = await c.query(
    `SELECT id, sku, name, image_url, gallery_urls, description
       FROM nex_product
      WHERE id = $1 AND business_id = $2 AND sku = $3`,
    [TARGET_PRODUCT_ID, BIZ_ID, TARGET_SKU],
  );
  if (!before.rows[0]) {
    throw new Error(`XRTB-025 not found (id/sku/business mismatch)`);
  }
  const row = before.rows[0];
  console.log(`\n[C] before · ${row.sku} · "${row.name}"`);
  console.log(`         image_url    = ${row.image_url}`);
  console.log(`         gallery_urls = ${JSON.stringify(row.gallery_urls)}`);
  console.log(`         description  = ${JSON.stringify(row.description?.slice(0, 80))}…`);

  // Idempotent append · skip if the URL is already in the array.
  const existing = Array.isArray(row.gallery_urls) ? row.gallery_urls : [];
  const nextGallery = existing.includes(thumbUrl)
    ? existing
    : [...existing, thumbUrl];
  if (nextGallery === existing) {
    console.log(`    gallery already contains the infographic url · skip gallery write`);
  }

  const { rows: afterRows } = await c.query(
    `UPDATE nex_product
       SET gallery_urls = $4,
           description = $5,
           updated_at = now()
     WHERE id = $1 AND business_id = $2 AND sku = $3
     RETURNING sku, name, image_url, gallery_urls, description`,
    [TARGET_PRODUCT_ID, BIZ_ID, TARGET_SKU, nextGallery, DESCRIPTION],
  );
  const after = afterRows[0];
  console.log(`\n[C] after  · ${after.sku} · "${after.name}"`);
  console.log(`         image_url    = ${after.image_url}  (unchanged)`);
  console.log(`         gallery_urls = ${JSON.stringify(after.gallery_urls)}`);
  console.log(`         description bytes = ${after.description.length}`);

  await c.query("COMMIT");
  console.log("[tx] COMMIT ok");
} catch (e) {
  await c.query("ROLLBACK");
  console.error(`REFUSED · rolled back · ${e.message}`);
  process.exit(9);
} finally {
  await c.end();
}

// -- D · evidence ----------------------------------------------------------
const evidenceDir = resolve(REPO, "evidence", "x-rated-seed");
mkdirSync(evidenceDir, { recursive: true });
const stamp = new Date().toISOString().replace(/[:.]/g, "-");
const outPath = resolve(
  evidenceDir,
  `lifting-bag-infographic-append-${stamp}.json`,
);
writeFileSync(
  outPath,
  JSON.stringify(
    {
      timestamp: new Date().toISOString(),
      thumbnail_url: thumbUrl,
      object_path: objectPath,
      bytes: finalBuf.length,
      content_type: contentType,
      target_sku: TARGET_SKU,
      target_product_id: TARGET_PRODUCT_ID,
      description_bytes: DESCRIPTION.length,
    },
    null,
    2,
  ),
);
console.log(`\n[done] ${outPath}`);
