// scripts/_patch-xrated-walkie-talkie-pack-images-2026-12-01.mjs
//
// Owner directive 2026-12-01 · attach per-pack landscape images to
// XRTB-030 Site Walkie-Talkie so the product-page "Unit" selector
// renders each pack card with its own photo:
//
//   · 1 unit · solo pack   ← Walkie-Talkie 1 Set Product Ad.png
//   · 2 units · pair pack  ← Dual Black Walkie-Talkies on Chargers.png
//   · 4 units · crew pack  ← Futuristic Four-Set Walkie-Talkie Display.png
//
// Upload each source PNG to the sandbox bucket (compressed under 2 MB),
// then UPDATE nex_product.spec.__sizes.entries[i].image_url to the
// resulting public URL. The SizeEntry Zod schema has been extended to
// accept the optional image_url field so `extractSizes` passes it
// through to the UI (otherwise strip-unknown would drop it).
//
// Sandbox-only · hard refuses prod.

import { readFileSync, statSync } from "node:fs";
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

if (!SB_URL || !SB_URL.includes("kdstoyyeygcopkogqsyv")) { console.error("REFUSED · SB url"); process.exit(2); }
if (!PG_URL || !PG_URL.includes("kdstoyyeygcopkogqsyv")) { console.error("REFUSED · PG url"); process.exit(3); }
if (SB_URL.includes("ijvqdvsvwtwxzcqmoqit") || PG_URL.includes("ijvqdvsvwtwxzcqmoqit")) { console.error("REFUSED · prod"); process.exit(4); }

const BUCKET = "nex-business-assets";
const BIZ_ID = "22222222-2222-4222-8222-222222299902";
const SKU = "XRTB-030";

// Pack-name → source path.  The name must match
// spec.__sizes.entries[i].name exactly so the patcher can find its
// row without position guessing.
const PACKS = [
  {
    name: "1 unit · solo pack",
    src: "C:/Users/Victus/Downloads/Walkie-Talkie 1 Set Product Ad.png",
    slug: "solo-pack",
  },
  {
    name: "2 units · pair pack",
    src: "C:/Users/Victus/Downloads/Dual Black Walkie-Talkies on Chargers.png",
    slug: "pair-pack",
  },
  {
    name: "4 units · crew pack",
    src: "C:/Users/Victus/Downloads/Futuristic Four-Set Walkie-Talkie Display.png",
    slug: "crew-pack",
  },
];

const sb = createClient(SB_URL, SB_KEY, { auth: { persistSession: false } });
const pgc = new pg.Client({ connectionString: PG_URL });

async function compressImage(srcPath) {
  const srcBytes = statSync(srcPath).size;
  const img = sharp(srcPath);
  const MAX = 2 * 1024 * 1024;
  let buf = await img.clone().png({ quality: 90, compressionLevel: 9, palette: true }).toBuffer();
  let contentType = "image/png";
  if (buf.length > MAX) {
    buf = await img.clone().jpeg({ quality: 82, progressive: true, mozjpeg: true }).toBuffer();
    contentType = "image/jpeg";
  }
  return { buf, contentType, srcBytes };
}

async function uploadPack(pack) {
  console.log(`\n[A] ${pack.name}`);
  console.log(`    src ${pack.src}`);
  const { buf, contentType, srcBytes } = await compressImage(pack.src);
  const ext = contentType === "image/png" ? "png" : "jpg";
  const key = `x-rated-tool-belts/products/site-comms-walkie-talkie-${pack.slug}-2026-12-01.${ext}`;
  console.log(`    ${(srcBytes/1024/1024).toFixed(2)} MB → ${(buf.length/1024).toFixed(1)} KB · ${contentType}`);

  const { error: upErr } = await sb.storage.from(BUCKET).upload(key, buf, { upsert: true, contentType, cacheControl: "31536000" });
  if (upErr) throw upErr;
  const { data: pub } = sb.storage.from(BUCKET).getPublicUrl(key);
  const publicUrl = pub.publicUrl;
  const head = await fetch(publicUrl, { method: "HEAD" });
  console.log(`    ${publicUrl}`);
  console.log(`    HEAD → ${head.status}`);
  if (head.status !== 200) throw new Error(`HEAD ${head.status}`);
  return publicUrl;
}

async function main() {
  await pgc.connect();

  const cur = await pgc.query(
    `SELECT id, sku, spec FROM public.nex_product WHERE business_id=$1 AND sku=$2 LIMIT 1`,
    [BIZ_ID, SKU]
  );
  if (cur.rowCount === 0) throw new Error(`${SKU} not found`);
  const row = cur.rows[0];
  const spec = (row.spec && typeof row.spec === "object" && !Array.isArray(row.spec))
    ? row.spec
    : {};
  const sizesRaw = spec.__sizes;
  if (!sizesRaw || typeof sizesRaw !== "object" || !Array.isArray(sizesRaw.entries)) {
    throw new Error("XRTB-030 has no spec.__sizes.entries · nothing to patch");
  }

  console.log(`[row] ${row.sku} · ${row.id}`);
  console.log(`[before] spec.__sizes.entries:`);
  for (const e of sizesRaw.entries) {
    console.log(`  · pos=${e.position} ${e.name}${e.image_url ? " · " + e.image_url : ""}`);
  }

  // Upload the three images sequentially so console output stays clean.
  const uploaded = {};
  for (const pack of PACKS) {
    uploaded[pack.name] = await uploadPack(pack);
  }

  // Merge new image_url onto each matching entry · preserve name,
  // price_pence, position and anything else already there.
  const nextEntries = sizesRaw.entries.map((e) => {
    const url = uploaded[e.name];
    return url ? { ...e, image_url: url } : e;
  });
  const missed = PACKS.filter((p) => !sizesRaw.entries.some((e) => e.name === p.name));
  if (missed.length > 0) {
    console.warn(`[warn] no spec entry matched these pack names (skipped): ${missed.map((p) => p.name).join(" · ")}`);
  }

  const nextSpec = { ...spec, __sizes: { ...sizesRaw, entries: nextEntries } };

  await pgc.query("BEGIN");
  try {
    const upd = await pgc.query(
      `UPDATE public.nex_product
          SET spec=$1, updated_at=now()
        WHERE id=$2
        RETURNING id, sku, spec`,
      [nextSpec, row.id]
    );
    console.log(`\n[after] spec.__sizes.entries:`);
    for (const e of (upd.rows[0].spec.__sizes.entries ?? [])) {
      console.log(`  · pos=${e.position} ${e.name}${e.image_url ? " · " + e.image_url : ""}`);
    }
    await pgc.query("COMMIT");
    console.log("[tx] COMMIT ok");
  } catch (e) {
    await pgc.query("ROLLBACK");
    throw e;
  } finally {
    await pgc.end();
  }
}

main().catch((e) => { console.error("[FATAL]", e); process.exit(1); });
