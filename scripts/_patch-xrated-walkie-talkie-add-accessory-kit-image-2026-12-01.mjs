// scripts/_patch-xrated-walkie-talkie-add-accessory-kit-image-2026-12-01.mjs
//
// Owner directive 2026-12-01 · append the "Hytera Walkie-Talkie
// Accessory Kit" image to XRTB-030 gallery_urls (shows what comes
// with 1 walkie-talkie — radio + earphone + battery + antenna +
// charger + belt clip + lanyard).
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
const WALKIE_SKU = "XRTB-030";
const SRC = "C:/Users/Victus/Downloads/Hytera Walkie-Talkie Accessory Kit.png";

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

async function main() {
  await pgc.connect();

  console.log(`[A] compress ${SRC}`);
  const { buf, contentType, srcBytes } = await compressImage(SRC);
  const ext = contentType === "image/png" ? "png" : "jpg";
  const key = `x-rated-tool-belts/products/site-comms-walkie-talkie-accessory-kit-2026-12-01.${ext}`;
  console.log(`    source ${(srcBytes/1024/1024).toFixed(2)} MB → ${(buf.length/1024).toFixed(1)} KB · ${contentType}`);

  const { error: upErr } = await sb.storage.from(BUCKET).upload(key, buf, { upsert: true, contentType, cacheControl: "31536000" });
  if (upErr) throw upErr;
  const { data: pub } = sb.storage.from(BUCKET).getPublicUrl(key);
  const publicUrl = pub.publicUrl;
  const head = await fetch(publicUrl, { method: "HEAD" });
  console.log(`    ${publicUrl}`);
  console.log(`    HEAD → ${head.status}`);
  if (head.status !== 200) throw new Error(`HEAD ${head.status}`);

  const cur = await pgc.query(
    `SELECT id, gallery_urls FROM public.nex_product WHERE business_id=$1 AND sku=$2 LIMIT 1`,
    [BIZ_ID, WALKIE_SKU]
  );
  if (cur.rowCount === 0) throw new Error(`${WALKIE_SKU} not found`);
  const row = cur.rows[0];
  const currentGallery = Array.isArray(row.gallery_urls) ? row.gallery_urls : [];
  if (currentGallery.includes(publicUrl)) {
    console.log(`[B] gallery already contains this URL · no change`);
    await pgc.end();
    return;
  }
  const nextGallery = [...currentGallery, publicUrl];

  await pgc.query("BEGIN");
  try {
    const upd = await pgc.query(
      `UPDATE public.nex_product
         SET gallery_urls=$1, updated_at=now()
       WHERE id=$2
       RETURNING id, sku, gallery_urls`,
      [nextGallery, row.id]
    );
    console.log("[B] UPDATE ok · gallery length:", upd.rows[0].gallery_urls.length);
    for (const g of upd.rows[0].gallery_urls) console.log("    ·", g);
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
