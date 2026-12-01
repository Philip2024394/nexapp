// Owner directive 2026-12-01: patch the Hi-Vis Five-Pocket Safety Vest
// (XRTB-032 · f8b1bc9e-d070-4012-8792-4a00f2b3942f) with:
//   1. owner-supplied size-chart poster uploaded to storage and
//      appended to gallery_urls (so the thumb strip and gallery
//      surfaces pick it up as a peer image, the hero stays on the
//      product shot)
//   2. per-size cm measurements (chest / length / shoulder-each) +
//      tolerance merged into spec.__sizes.entries, read verbatim from
//      the poster
//   3. Indonesian aliases (Hijau / Biru / Merah / Biru Muda /
//      Hijau Tua / Kuning / Hitam) added to spec.__colors.entries so
//      bilingual lookups still find each swatch
//   4. new internal-only spec.__branding block capturing the
//      founder's directive: logo print available · minimum 200
//      products · printing cost applies on top of unit price
//
// Pure merge · no row create · idempotent (re-runnable, dedups the
// gallery URL and refreshes alias/branding values). Sandbox only ·
// refuses prod.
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

const SRC_PATH = "C:/Users/Victus/Downloads/Hi-Vis Vest Size Chart Poster.png";
const BUCKET = "nex-business-assets";
const OBJECT_PATH = "x-rated-tool-belts/products/site-clothes-hi-vis-vest-size-chart-2026-12-01.png";
const PRODUCT_ID = "f8b1bc9e-d070-4012-8792-4a00f2b3942f";

// Measurements lifted verbatim from the owner-supplied poster.
const SIZE_CHART_CM = {
  S:    { chest_cm: 66, length_cm: 53, shoulder_each_cm: 12 },
  M:    { chest_cm: 67, length_cm: 55, shoulder_each_cm: 12 },
  L:    { chest_cm: 68, length_cm: 56, shoulder_each_cm: 12 },
  XL:   { chest_cm: 68, length_cm: 58, shoulder_each_cm: 13 },
  XXL:  { chest_cm: 69, length_cm: 61, shoulder_each_cm: 15 },
  XXXL: { chest_cm: 69, length_cm: 63, shoulder_each_cm: 15 },
};
const TOLERANCE_CM = "1-2";

// Indonesian ↔ English aliases the founder supplied today.
const COLOR_ALIASES = {
  "Green":      "Hijau",
  "Blue":       "Biru",
  "Orange":     "Orange",      // same word in ID
  "Red":        "Merah",
  "Light Blue": "Biru Muda",
  "Dark Green": "Hijau Tua",
  "Yellow":     "Kuning",
  "Black":      "Hitam",
  "Pink":       "Pink",        // same word in ID
};

const bytes = readFileSync(SRC_PATH);
console.log(`size chart: ${SRC_PATH} · ${bytes.byteLength} bytes`);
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
const chartUrl = pub?.publicUrl;
if (!chartUrl) {
  console.error("public url missing");
  process.exit(5);
}
console.log(`uploaded: ${chartUrl}`);

const head = await fetch(chartUrl, { method: "HEAD" });
console.log(
  `HEAD ${chartUrl} → ${head.status} · ${head.headers.get("content-type")} · ${head.headers.get("content-length")} B`,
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

  // ── gallery: dedup the chart URL, keep video at the end so the
  // thumb strip order stays stable: [chart image, ..., video].
  const withoutChart = current.filter((u) => u !== chartUrl);
  const videoRe = /\.(mp4|m4v|mov|webm|ogg|ogv)(\?|#|$)/i;
  const videos = withoutChart.filter((u) => videoRe.test(u));
  const others = withoutChart.filter((u) => !videoRe.test(u));
  const nextGallery = [...others, chartUrl, ...videos];

  // ── spec.__sizes: merge cm measurements + tolerance onto each entry
  // keyed by `name`. Entries not in the chart (none expected) pass
  // through untouched.
  const nextSizes = {
    ...(spec.__sizes ?? {}),
    tolerance_cm: TOLERANCE_CM,
    chart_image_url: chartUrl,
    entries: (spec.__sizes?.entries ?? []).map((e) => {
      const cm = SIZE_CHART_CM[e.name];
      return cm
        ? { ...e, chest_cm: cm.chest_cm, length_cm: cm.length_cm, shoulder_each_cm: cm.shoulder_each_cm }
        : e;
    }),
  };

  // ── spec.__colors: attach ID alias on each entry by English name.
  const nextColors = {
    ...(spec.__colors ?? {}),
    entries: (spec.__colors?.entries ?? []).map((e) => {
      const alias = COLOR_ALIASES[e.name];
      return alias ? { ...e, alias_id: alias } : e;
    }),
  };

  // ── spec.__branding: new internal-only block. `customer_visible`
  // is false because the UI copy is yet to be sealed; founder can
  // flip the flag or author the public wording in a later cycle.
  const nextBranding = {
    logo_printing_available: true,
    minimum_order_quantity: 200,
    printing_cost_applies: true,
    printing_cost_notes:
      "Printing cost applies on top of the unit price. Exact cost depends on logo size, colours and placement; quoted per order on branded runs of 200+ units.",
    customer_visible: false,
    sealed_on: "2026-12-01",
  };

  const nextSpec = {
    ...spec,
    __sizes: nextSizes,
    __colors: nextColors,
    __branding: nextBranding,
  };

  await c.query(
    "UPDATE nex_product SET gallery_urls = $2, spec = $3, updated_at = now() WHERE id = $1",
    [PRODUCT_ID, nextGallery, nextSpec],
  );
  const after = await c.query(
    "SELECT gallery_urls, spec FROM nex_product WHERE id = $1",
    [PRODUCT_ID],
  );
  console.log("after gallery_urls:", after.rows[0].gallery_urls);
  console.log("after spec.__sizes:", JSON.stringify(after.rows[0].spec.__sizes, null, 2));
  console.log("after spec.__colors:", JSON.stringify(after.rows[0].spec.__colors, null, 2));
  console.log("after spec.__branding:", JSON.stringify(after.rows[0].spec.__branding, null, 2));

  // Guards.
  if (!after.rows[0].gallery_urls.includes(chartUrl))
    throw new Error("chart URL did not attach");
  const videoCount = after.rows[0].gallery_urls.filter((u) => videoRe.test(u)).length;
  if (videoCount !== 1) throw new Error(`expected 1 video URL · got ${videoCount}`);
  const imageCount = after.rows[0].gallery_urls.length - videoCount;
  if (imageCount < 1) throw new Error("size chart image missing from gallery after patch");
  for (const e of after.rows[0].spec.__sizes.entries) {
    if (e.chest_cm == null || e.length_cm == null || e.shoulder_each_cm == null) {
      throw new Error(`size ${e.name} missing cm measurements after patch`);
    }
  }
  console.log(`OK · patched Hi-Vis Vest ${PRODUCT_ID}`);
} finally {
  await c.end();
}
