// scripts/replace-x-rated-utility-duffel-primary-image-2026-11-28.mjs
//
// Owner directive 2026-11-28 · "replace the first tool bag image with
// this image" · source file
// `C:/Users/Victus/Downloads/tool_bagh-removebg-preview.png`
// (note the trailing `h` in `tool_bagh` · distinct file from the
// previous `tool_bag-removebg-preview.png`).
//
// The Utility Duffel's PRIMARY image is `nex_product.image_url` for
// product 7fe7b701-... · currently serving object
// `x-rated-tool-belts/products/utility-duffel-s.png`. This script
// replaces that object in-place with the new transparent-background
// bag art the owner just provided. Because the storage path (and
// therefore the public URL) is unchanged, no DB write is required ·
// `image_url` already points at the right URL, and the card / detail
// page / cross-shop chat share all pick up the new pixels on next
// cache miss (object `cacheControl: 31536000` means an ETag revalidate
// is what actually surfaces the change; a hard refresh or a cache
// buster clears any locally cached copy immediately).
//
// Processing pipeline (same as the 2026-11-28 eleventh-pass trim
// script · owner's established standard for this card):
//   1. sharp.trim() · alpha-aware trim of transparent padding.
//   2. sharp.extend() · 4 % safety margin so the bag doesn't touch
//      the card rim after `background-size: cover`.
//   3. sharp.png({ palette: true, q=92, compressionLevel=9 }) ·
//      quantise to <256-colour palette; near-lossless at this quality
//      for flat-background removebg art.
//   4. If still >2 MB, flatten to white + JPEG q=82 and update
//      image_url to the .jpg path. (Unlikely for a 221 KB source.)
//
// Idempotent · sandbox-only · hard-refuses prod.
//
// Writes `evidence/x-rated-seed/primary-replace-run-{timestamp}.json`.

import pg from "pg";
import sharp from "sharp";
import { createClient } from "@supabase/supabase-js";
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const __dirname = dirname(fileURLToPath(import.meta.url));
const envRaw = readFileSync(resolve(__dirname, "..", ".env.local"), "utf-8");
const env = Object.fromEntries(
  envRaw
    .split(/\r?\n/)
    .filter(Boolean)
    .filter((l) => !l.startsWith("#"))
    .map((l) => {
      const i = l.indexOf("=");
      return [l.slice(0, i), l.slice(i + 1).replace(/^"|"$/g, "")];
    }),
);

const dbUrl = env.DATABASE_URL;
const supaUrl = env.NEXT_PUBLIC_NEX_SUPABASE_URL;
const supaKey = env.NEX_SUPABASE_SERVICE_ROLE_KEY;

if (!dbUrl || !supaUrl || !supaKey) {
  console.error(
    "REFUSED · missing DATABASE_URL / NEXT_PUBLIC_NEX_SUPABASE_URL / NEX_SUPABASE_SERVICE_ROLE_KEY",
  );
  process.exit(1);
}
if (/ijvqdvsvwtwxzcqmoqit/.test(dbUrl) || /ijvqdvsvwtwxzcqmoqit/.test(supaUrl)) {
  console.error(
    "REFUSED · points at PROD ijvqdvsvwtwxzcqmoqit · this script is sandbox-only",
  );
  process.exit(1);
}
if (!/kdstoyyeygcopkogqsyv/.test(dbUrl) || !/kdstoyyeygcopkogqsyv/.test(supaUrl)) {
  console.error("REFUSED · must point at sandbox kdstoyyeygcopkogqsyv");
  process.exit(1);
}

const PRODUCT_ID = "7fe7b701-11b3-4949-a43a-47c7570998f7";
const BUCKET = "nex-business-assets";
const OBJECT_PATH = "x-rated-tool-belts/products/utility-duffel-s.png";
const SOURCE_IMAGE =
  "C:/Users/Victus/Downloads/tool_bagh-removebg-preview.png";
const MAX_BYTES = 2 * 1024 * 1024;
const SAFETY_MARGIN_PCT = 0.04;

async function main() {
  const supa = createClient(supaUrl, supaKey, {
    auth: { persistSession: false },
  });

  const origBuf = readFileSync(SOURCE_IMAGE);
  const origMeta = await sharp(origBuf).metadata();
  console.log(
    `[source] ${origBuf.length} bytes · ${origMeta.width}x${origMeta.height} · fmt=${origMeta.format} · hasAlpha=${origMeta.hasAlpha}`,
  );

  const trimmed = await sharp(origBuf).trim().toBuffer({ resolveWithObject: true });
  console.log(
    `[trim] ${trimmed.info.width}x${trimmed.info.height} · trimOffsetTop=${trimmed.info.trimOffsetTop} · trimOffsetLeft=${trimmed.info.trimOffsetLeft}`,
  );

  const maxSide = Math.max(trimmed.info.width, trimmed.info.height);
  const margin = Math.round(maxSide * SAFETY_MARGIN_PCT);
  const padded = await sharp(trimmed.data)
    .extend({
      top: margin,
      bottom: margin,
      left: margin,
      right: margin,
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    })
    .png({ palette: true, quality: 92, compressionLevel: 9, effort: 10 })
    .toBuffer({ resolveWithObject: true });
  console.log(
    `[pad] ${padded.info.width}x${padded.info.height} · bytes=${padded.data.length} · margin=${margin}px`,
  );

  let finalBuf = padded.data;
  let finalBytes = padded.data.length;
  let finalType = "image/png";
  let finalPath = OBJECT_PATH;
  if (finalBytes > MAX_BYTES) {
    const jpegOut = await sharp(padded.data)
      .flatten({ background: { r: 255, g: 255, b: 255 } })
      .jpeg({ quality: 82, mozjpeg: true })
      .toBuffer({ resolveWithObject: true });
    console.log(`[jpeg-fallback] bytes=${jpegOut.data.length}`);
    finalBuf = jpegOut.data;
    finalBytes = jpegOut.data.length;
    finalType = "image/jpeg";
    finalPath = OBJECT_PATH.replace(/\.png$/i, ".jpg");
    if (finalBytes > MAX_BYTES) {
      throw new Error(
        `trimmed+jpeg bytes ${finalBytes} still exceeds bucket cap ${MAX_BYTES}`,
      );
    }
  }

  // Read previous image_url for the evidence record.
  const c = new pg.Client({
    connectionString: dbUrl,
    ssl: { rejectUnauthorized: false },
  });
  await c.connect();
  const { rows: before } = await c.query(
    `SELECT id, name, image_url FROM nex_product WHERE id = $1`,
    [PRODUCT_ID],
  );
  if (before.length === 0) {
    await c.end();
    throw new Error(`product ${PRODUCT_ID} not found`);
  }
  const prevImageUrl = before[0].image_url;
  console.log(`[db] prev image_url=${prevImageUrl}`);

  console.log(
    `[storage] uploading to ${BUCKET}/${finalPath} (${finalType}, ${finalBytes} bytes, upsert)`,
  );
  const up = await supa.storage.from(BUCKET).upload(finalPath, finalBuf, {
    contentType: finalType,
    upsert: true,
    cacheControl: "31536000",
  });
  if (up.error) {
    await c.end();
    throw new Error(`storage upload failed: ${up.error.message}`);
  }
  const pub = supa.storage.from(BUCKET).getPublicUrl(finalPath);
  const newImageUrl = pub.data.publicUrl;
  console.log(`[storage] public url = ${newImageUrl}`);

  // Only touch DB when the path changed (PNG → JPG fallback).
  let dbUpdated = false;
  if (finalPath !== OBJECT_PATH || newImageUrl !== prevImageUrl) {
    await c.query("BEGIN");
    try {
      await c.query(
        `UPDATE nex_product SET image_url = $2, updated_at = now() WHERE id = $1`,
        [PRODUCT_ID, newImageUrl],
      );
      await c.query("COMMIT");
      dbUpdated = true;
    } catch (e) {
      await c.query("ROLLBACK");
      throw e;
    }
  }
  const { rows: after } = await c.query(
    `SELECT image_url, updated_at FROM nex_product WHERE id = $1`,
    [PRODUCT_ID],
  );
  await c.end();

  console.log(`[db] next image_url=${after[0].image_url} · db_updated=${dbUpdated}`);

  const outPath = resolve(
    __dirname,
    "..",
    "evidence",
    "x-rated-seed",
    `primary-replace-run-${new Date().toISOString().replace(/[:.]/g, "-")}.json`,
  );
  writeFileSync(
    outPath,
    JSON.stringify(
      {
        timestamp: new Date().toISOString(),
        product_id: PRODUCT_ID,
        source: {
          path: SOURCE_IMAGE,
          bytes: origBuf.length,
          width: origMeta.width,
          height: origMeta.height,
          format: origMeta.format,
        },
        trim: {
          width: trimmed.info.width,
          height: trimmed.info.height,
          offset_top: trimmed.info.trimOffsetTop,
          offset_left: trimmed.info.trimOffsetLeft,
        },
        output: {
          bucket: BUCKET,
          path: finalPath,
          bytes: finalBytes,
          content_type: finalType,
          margin_px: margin,
          public_url: newImageUrl,
        },
        db: {
          prev_image_url: prevImageUrl,
          next_image_url: after[0].image_url,
          updated_at: after[0].updated_at,
          db_updated: dbUpdated,
        },
      },
      null,
      2,
    ),
  );
  console.log(`[done] ${outPath}`);
}

main().catch((e) => {
  console.error("FAILED:", e);
  process.exit(1);
});
