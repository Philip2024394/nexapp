// Owner directive 2026-12-01: upload the Hi-Vis Vest printing
// placement guide and extend spec.__branding on XRTB-032
// (f8b1bc9e-d070-4012-8792-4a00f2b3942f) with:
//
//   1. placement guide image appended to gallery_urls so the thumb
//      strip shows [size-chart, placement-guide, …, video]
//   2. spec.__branding.placement_guide_image_url pointing at the
//      uploaded PNG
//   3. spec.__branding.print_zones listing the two zones the guide
//      shows (front left chest + back), kept as a structured list so
//      the UI can render chips/toggles later instead of hard-coding
//      strings in markup
//
// Keeps everything the 2026-12-01 size-chart+branding patch sealed
// (logo_printing_available, minimum_order_quantity: 200,
// printing_cost_applies, notes). Pure spec/gallery merge · no row
// create · idempotent. Sandbox only · refuses prod.
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import pg from "pg";

function readEnv(k) {
  for (const l of readFileSync(".env.local", "utf8").split(/\r?\n/)) {
    const m = l.match(/^([A-Z0-9_]+)=(.*)$/);
    if (m && m[1] === k) return m[2];
  }
  return null;
}

const SB_URL = process.env.SANDBOX_SUPABASE_URL ?? readEnv("SANDBOX_SUPABASE_URL");
const SB_KEY = process.env.SANDBOX_SUPABASE_SERVICE_ROLE_KEY ?? readEnv("SANDBOX_SUPABASE_SERVICE_ROLE_KEY");
const PG_URL = process.env.SANDBOX_DATABASE_URL ?? readEnv("SANDBOX_DATABASE_URL");

if (!SB_URL || !SB_KEY || !SB_URL.includes("kdstoyyeygcopkogqsyv")) {
  console.error("not sandbox · refuse");
  process.exit(2);
}
if (!PG_URL || !PG_URL.includes("kdstoyyeygcopkogqsyv")) {
  console.error("DB not sandbox · refuse");
  process.exit(3);
}

const SRC_PATH = "C:/Users/Victus/Downloads/Hi-Vis Vest Printing Placement Guide.png";
const BUCKET = "nex-business-assets";
const OBJECT_PATH = "x-rated-tool-belts/products/site-clothes-hi-vis-vest-printing-placement-2026-12-01.png";
const PRODUCT_ID = "f8b1bc9e-d070-4012-8792-4a00f2b3942f";

// Read verbatim from the owner-supplied guide.
const PRINT_ZONES = [
  {
    key: "front_left_chest",
    label_en: "Front · Left Chest",
    label_id: "Depan · Dada Kiri",
    position: 0,
  },
  {
    key: "back",
    label_en: "Back",
    label_id: "Belakang",
    position: 1,
  },
];

const bytes = readFileSync(SRC_PATH);
console.log(`placement guide: ${SRC_PATH} · ${bytes.byteLength} bytes`);
if (bytes.byteLength > 2 * 1024 * 1024) {
  console.error("source exceeds 2MB cap · refuse (recompress upstream)");
  process.exit(7);
}

const sb = createClient(SB_URL, SB_KEY, { auth: { persistSession: false } });
const { error: upErr } = await sb.storage
  .from(BUCKET)
  .upload(OBJECT_PATH, bytes, {
    contentType: "image/png",
    upsert: true,
    cacheControl: "3600",
  });
if (upErr) {
  console.error("upload failed:", upErr.message);
  process.exit(4);
}
const { data: pub } = sb.storage.from(BUCKET).getPublicUrl(OBJECT_PATH);
const guideUrl = pub?.publicUrl;
if (!guideUrl) {
  console.error("public url missing");
  process.exit(5);
}
console.log(`uploaded: ${guideUrl}`);

const head = await fetch(guideUrl, { method: "HEAD" });
console.log(
  `HEAD ${guideUrl} → ${head.status} · ${head.headers.get("content-type")} · ${head.headers.get("content-length")} B`,
);
if (head.status !== 200) {
  console.error("public URL not readable");
  process.exit(6);
}

const c = new pg.Client({ connectionString: PG_URL });
await c.connect();
try {
  const before = await c.query(
    "SELECT name, gallery_urls, spec FROM nex_product WHERE id = $1",
    [PRODUCT_ID],
  );
  if (before.rowCount !== 1) throw new Error(`product ${PRODUCT_ID} not found`);
  const current = Array.isArray(before.rows[0]?.gallery_urls)
    ? before.rows[0].gallery_urls
    : [];
  const spec = before.rows[0].spec ?? {};
  console.log("product:", before.rows[0].name);
  console.log("before gallery_urls:", current);

  // gallery: dedup the guide URL, keep videos at the end. Existing
  // non-video images (including the size chart) stay in their
  // current order; the guide is appended after them so the order
  // reads [existing-images…, placement-guide, video].
  const videoRe = /\.(mp4|m4v|mov|webm|ogg|ogv)(\?|#|$)/i;
  const withoutGuide = current.filter((u) => u !== guideUrl);
  const videos = withoutGuide.filter((u) => videoRe.test(u));
  const others = withoutGuide.filter((u) => !videoRe.test(u));
  const nextGallery = [...others, guideUrl, ...videos];

  // Extend the existing __branding block without disturbing the
  // sealed fields from the 2026-12-01 size-chart patch.
  const prevBranding = spec.__branding ?? {};
  const nextBranding = {
    ...prevBranding,
    placement_guide_image_url: guideUrl,
    print_zones: PRINT_ZONES,
    print_zones_sealed_on: "2026-12-01",
  };

  const nextSpec = { ...spec, __branding: nextBranding };

  await c.query(
    "UPDATE nex_product SET gallery_urls = $2, spec = $3, updated_at = now() WHERE id = $1",
    [PRODUCT_ID, nextGallery, nextSpec],
  );
  const after = await c.query(
    "SELECT gallery_urls, spec FROM nex_product WHERE id = $1",
    [PRODUCT_ID],
  );
  console.log("after gallery_urls:", after.rows[0].gallery_urls);
  console.log("after spec.__branding:", JSON.stringify(after.rows[0].spec.__branding, null, 2));

  // Guards.
  if (!after.rows[0].gallery_urls.includes(guideUrl))
    throw new Error("placement guide URL did not attach");
  const videoCount = after.rows[0].gallery_urls.filter((u) => videoRe.test(u)).length;
  if (videoCount !== 1) throw new Error(`expected 1 video URL · got ${videoCount}`);
  if (after.rows[0].spec.__branding.placement_guide_image_url !== guideUrl) {
    throw new Error("spec.__branding.placement_guide_image_url not persisted");
  }
  if (!Array.isArray(after.rows[0].spec.__branding.print_zones) ||
      after.rows[0].spec.__branding.print_zones.length !== 2) {
    throw new Error("spec.__branding.print_zones not persisted as 2-item array");
  }
  // Prior branding fields must survive.
  for (const k of ["logo_printing_available","minimum_order_quantity","printing_cost_applies","printing_cost_notes","customer_visible","sealed_on"]) {
    if (after.rows[0].spec.__branding[k] === undefined) {
      throw new Error(`prior branding field ${k} missing after patch`);
    }
  }
  console.log(`OK · placement guide + zones attached to ${PRODUCT_ID}`);
} finally {
  await c.end();
}
