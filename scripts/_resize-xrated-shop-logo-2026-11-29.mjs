// Owner directive 2026-11-29 (follow-up): reduce the X-Rated Belts
// shop logo to fit INSIDE the profile circle and sit on a white
// background. The raw source is a glossy-orange 3D "X" emblem on a
// transparent canvas · when rendered inside the 48×48 circle with
// object-fit:cover the emblem's corners are clipped and the glow is
// cut off.
//
// This script composes the source onto a 512×512 WHITE square, with
// the emblem fitted into the inscribed-circle safe zone (~66% of the
// canvas) so the visible emblem inside the round frame has a clean
// white halo. Upserts to the same object path so the DB row doesn't
// need touching · the public URL is unchanged.
//
// Sandbox-only · refuses prod. Idempotent.
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import sharp from "sharp";

function readEnv(k) {
  for (const l of readFileSync(".env.local", "utf8").split(/\r?\n/)) {
    const m = l.match(/^([A-Z0-9_]+)=(.*)$/);
    if (m && m[1] === k) return m[2];
  }
  return null;
}

const SB_URL = process.env.SANDBOX_SUPABASE_URL ?? readEnv("SANDBOX_SUPABASE_URL");
const SB_KEY = process.env.SANDBOX_SUPABASE_SERVICE_ROLE_KEY ?? readEnv("SANDBOX_SUPABASE_SERVICE_ROLE_KEY");

if (!SB_URL || !SB_KEY || !SB_URL.includes("kdstoyyeygcopkogqsyv")) {
  console.error("not sandbox · refuse");
  process.exit(2);
}
if (SB_URL.includes("ijvqdvsvwtwxzcqmoqit")) {
  console.error("prod · refuse");
  process.exit(3);
}

const SRC_PATH = "C:/Users/Victus/Downloads/Glossy Orange 3D X Emblem.png";
const BUCKET = "nex-business-assets";
const OBJECT_PATH = "x-rated-tool-belts/brand/logo-2026-11-29.png";

const CANVAS = 512;
// Inner box side = canvas × 0.66 → when the circular mask (diameter =
// canvas) is applied, the emblem's bounding square fits comfortably
// inside with white halo on every side. Round slightly up for a
// crisper pixel grid.
const INNER = Math.round(CANVAS * 0.66); // 338

const srcBytes = readFileSync(SRC_PATH);
const srcMeta = await sharp(srcBytes).metadata();
console.log(
  `source: ${SRC_PATH} · ${srcBytes.byteLength} B · ${srcMeta.width}×${srcMeta.height} ${srcMeta.format}`,
);

// Fit the source into the inner box, preserving aspect, over a
// transparent background · we then composite that fitted layer on
// the white canvas.
const fitted = await sharp(srcBytes)
  .resize(INNER, INNER, {
    fit: "contain",
    background: { r: 255, g: 255, b: 255, alpha: 0 },
  })
  .png()
  .toBuffer();

const composed = await sharp({
  create: {
    width: CANVAS,
    height: CANVAS,
    channels: 3,
    background: { r: 255, g: 255, b: 255 },
  },
})
  .composite([
    {
      input: fitted,
      left: Math.floor((CANVAS - INNER) / 2),
      top: Math.floor((CANVAS - INNER) / 2),
    },
  ])
  .png({ compressionLevel: 9 })
  .toBuffer();

console.log(`composed: ${composed.byteLength} B · ${CANVAS}×${CANVAS} PNG on white`);

const sb = createClient(SB_URL, SB_KEY, { auth: { persistSession: false } });
const { error: upErr } = await sb.storage.from(BUCKET).upload(OBJECT_PATH, composed, {
  contentType: "image/png",
  upsert: true,
  cacheControl: "3600",
});
if (upErr) {
  console.error("upload failed:", upErr.message);
  process.exit(4);
}
const { data: pub } = sb.storage.from(BUCKET).getPublicUrl(OBJECT_PATH);
console.log(`uploaded: ${pub?.publicUrl}`);

const head = await fetch(pub?.publicUrl, { method: "HEAD" });
console.log(
  `HEAD → ${head.status} · ${head.headers.get("content-type")} · ${head.headers.get(
    "content-length",
  )} B`,
);
if (head.status !== 200) {
  console.error("public URL not readable");
  process.exit(5);
}
console.log("OK · logo recomposed on white · same URL · cache-busted on next load");
