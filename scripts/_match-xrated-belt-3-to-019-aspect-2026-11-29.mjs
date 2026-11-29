// scripts/_match-xrated-belt-3-to-019-aspect-2026-11-29.mjs
//
// Owner directive 2026-11-29 · "019 ref is the height for all images
// on home page categories".
//
// Root cause: CoverProductCard in editorial textOnly layout sets
// aspectRatio = image intrinsic ratio + height:auto, so each card's
// rendered height tracks the uploaded photo's aspect ratio. Belt 2
// (XRTB-019) is 1679×831 (ratio 2.02); belt 3 (XRTB-020) is 1653×637
// (ratio 2.60) → renders ~23% shorter than 019.
//
// Fix: re-render belt 3 onto a canvas matching 019's aspect ratio by
// padding top+bottom with white (lossless · no content cropped), then
// re-upload to the SAME storage path so the DB row's image_url is
// untouched.
//
// Sandbox-only · hard refuses prod `ijvqdvsvwtwxzcqmoqit`. Idempotent.

import { readFileSync, writeFileSync, mkdirSync, statSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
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

if (!SB_URL || !SB_KEY || !SB_URL.includes("kdstoyyeygcopkogqsyv")) {
  console.error("REFUSED · SANDBOX_SUPABASE_URL not sandbox");
  process.exit(2);
}
if (SB_URL.includes("ijvqdvsvwtwxzcqmoqit")) {
  console.error("REFUSED · prod ref detected");
  process.exit(3);
}

const SRC = "C:/Users/Victus/Pictures/belt 3.png";
const BUCKET = "nex-business-assets";
const OBJECT_PATH = "x-rated-tool-belts/products/scaffolders-rig-belt-3.png";

// 019 reference ratio (belt 2.png intrinsic dimensions)
const REF_W = 1679;
const REF_H = 831;
const REF_RATIO = REF_W / REF_H;

const meta = await sharp(SRC).metadata();
console.log(`[A] source ${SRC} · ${meta.width}×${meta.height} · ratio ${(meta.width / meta.height).toFixed(3)}`);
console.log(`[A] target ratio ${REF_RATIO.toFixed(3)} (from 019 · ${REF_W}×${REF_H})`);

// Owner directive 2026-11-29 (eleventh pass) · "image is not showing
// full width of the image container". Prior pass padded the canvas
// with white side-bars to match 019's aspect; the container WAS full
// width but the image content was letterboxed. Switch to COVER CROP:
// center-crop the source to 019's 2.02:1 ratio so the image content
// fills the entire card width AND the card renders at 019's height.
const srcRatio = meta.width / meta.height;
let cropW, cropH;
if (srcRatio > REF_RATIO) {
  // wider than ref → crop sides (keep full height)
  cropH = meta.height;
  cropW = Math.round(meta.height * REF_RATIO);
  console.log(`[A] crop sides → ${cropW}×${cropH} (lose ${meta.width - cropW}px horizontally)`);
} else {
  // taller than ref → crop top+bottom (keep full width)
  cropW = meta.width;
  cropH = Math.round(meta.width / REF_RATIO);
  console.log(`[A] crop top+bottom → ${cropW}×${cropH} (lose ${meta.height - cropH}px vertically)`);
}

// `fit: "cover"` + `position: "centre"` performs a centre-crop to the
// target box exactly, no scaling artefacts. If the subject sits off-
// centre, switch position to "attention" to use saliency detection.
async function render(fmtFn) {
  return fmtFn(
    sharp(SRC).resize(cropW, cropH, { fit: "cover", position: "centre" }),
  ).toBuffer();
}

let finalBuf = await render((p) =>
  p.png({ palette: true, quality: 90, compressionLevel: 9, effort: 10 }),
);
let contentType = "image/png";

if (finalBuf.length > 2_000_000) {
  console.log(`    palette PNG ${(finalBuf.length / 1024).toFixed(1)} KB · too big · JPEG fallback`);
  finalBuf = await render((p) =>
    p
      .flatten({ background: { r: 255, g: 255, b: 255 } })
      .jpeg({ quality: 88, mozjpeg: true }),
  );
  contentType = "image/jpeg";
}
const finalMeta = await sharp(finalBuf).metadata();
console.log(
  `[A] final  ${finalMeta.width}×${finalMeta.height} · ratio ${(finalMeta.width / finalMeta.height).toFixed(3)} · ${(finalBuf.length / 1024).toFixed(1)} KB · ${contentType}`,
);
if (finalBuf.length > 2_097_152) {
  console.error("REFUSED · still over 2 MiB bucket cap");
  process.exit(5);
}

// Upload to same path (upsert) · DB untouched
console.log(`[B] upload to ${BUCKET}/${OBJECT_PATH}`);
const sb = createClient(SB_URL, SB_KEY, { auth: { persistSession: false } });
const { error: upErr } = await sb.storage.from(BUCKET).upload(OBJECT_PATH, finalBuf, {
  contentType,
  upsert: true,
  cacheControl: "31536000",
});
if (upErr) {
  console.error(`REFUSED · upload failed · ${upErr.message}`);
  process.exit(6);
}
const { data: pub } = sb.storage.from(BUCKET).getPublicUrl(OBJECT_PATH);
const imageUrl = pub?.publicUrl;
console.log(`    ${imageUrl}`);

// Cache-bust HEAD
const head = await fetch(`${imageUrl}?v=${Date.now()}`, { method: "HEAD" });
console.log(
  `    HEAD → ${head.status} · ${head.headers.get("content-type")} · ${head.headers.get("content-length")} B`,
);

const evidenceDir = resolve(REPO, "evidence", "x-rated-seed");
mkdirSync(evidenceDir, { recursive: true });
const stamp = new Date().toISOString().replace(/[:.]/g, "-");
const outPath = resolve(evidenceDir, `belt-3-match-019-aspect-${stamp}.json`);
writeFileSync(outPath, JSON.stringify({
  timestamp: new Date().toISOString(),
  ref_019: { w: REF_W, h: REF_H, ratio: REF_RATIO },
  source: { w: meta.width, h: meta.height, ratio: srcRatio },
  final: { w: finalMeta.width, h: finalMeta.height, ratio: finalMeta.width / finalMeta.height },
  crop: { targetW: cropW, targetH: cropH, strategy: "cover-centre" },
  bytes: finalBuf.length,
  content_type: contentType,
  object_path: OBJECT_PATH,
  image_url: imageUrl,
}, null, 2));
console.log(`[done] ${outPath}`);
console.log(`[done] XRTB-020 cover image now matches 019's 2.02:1 aspect → identical card height`);
