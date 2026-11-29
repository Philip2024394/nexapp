// Owner directive 2026-11-28 (video-verification cycle · item #2):
// Upload the owner-supplied "scaffolders tool belts online .mp4" to
// the existing sandbox product-media bucket and attach the resulting
// public URL to the X-Rated Tool Belts headline product's
// gallery_urls (7fe7b701 · Black X-Rated Utility Duffel Bag). This
// is the first video peer gallery item, so the UI wire-up can now
// be exercised against the owner's real asset.
//
// Sandbox-only · refuses prod. Idempotent · running twice overwrites
// the same storage path and leaves gallery_urls with a single video
// entry (dedupe step).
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

const SRC_PATH = "C:/Users/Victus/Downloads/scaffolders tool belts online .mp4";
const BUCKET = "nex-business-assets";
const OBJECT_PATH = "x-rated-tool-belts/videos/scaffolders-tool-belts-online.mp4";
const PRODUCT_ID = "7fe7b701-11b3-4949-a43a-47c7570998f7";

const bytes = readFileSync(SRC_PATH);
console.log(`source: ${SRC_PATH} · ${bytes.byteLength} bytes`);

const sb = createClient(SB_URL, SB_KEY, { auth: { persistSession: false } });
const { error: upErr } = await sb.storage
  .from(BUCKET)
  .upload(OBJECT_PATH, bytes, {
    contentType: "video/mp4",
    upsert: true,
    cacheControl: "3600",
  });
if (upErr) {
  console.error("upload failed:", upErr.message);
  process.exit(4);
}
const { data: pub } = sb.storage.from(BUCKET).getPublicUrl(OBJECT_PATH);
const videoUrl = pub?.publicUrl;
if (!videoUrl) {
  console.error("public url missing");
  process.exit(5);
}
console.log(`uploaded: ${videoUrl}`);

// Head-check the public URL.
const head = await fetch(videoUrl, { method: "HEAD" });
console.log(`HEAD ${videoUrl} → ${head.status} · ${head.headers.get("content-type")} · ${head.headers.get("content-length")} B`);
if (head.status !== 200) {
  console.error("public URL not readable");
  process.exit(6);
}

// Attach to the product's gallery_urls (dedup).
const c = new pg.Client({ connectionString: PG_URL });
await c.connect();
try {
  const before = await c.query(
    "SELECT gallery_urls FROM nex_product WHERE id = $1",
    [PRODUCT_ID],
  );
  const current = Array.isArray(before.rows[0]?.gallery_urls)
    ? before.rows[0].gallery_urls
    : [];
  console.log("before gallery_urls:", current);

  // Remove any prior copies of this video URL, then append once at
  // the end (so image thumbs 1-3 stay stable and video sits in the
  // dedicated 4th slot).
  const next = [...current.filter((u) => u !== videoUrl), videoUrl];

  await c.query(
    "UPDATE nex_product SET gallery_urls = $2, updated_at = now() WHERE id = $1",
    [PRODUCT_ID, next],
  );
  const after = await c.query(
    "SELECT name, gallery_urls FROM nex_product WHERE id = $1",
    [PRODUCT_ID],
  );
  console.log("after product:", after.rows[0].name);
  console.log("after gallery_urls:", after.rows[0].gallery_urls);

  if (!after.rows[0].gallery_urls.includes(videoUrl))
    throw new Error("video URL did not attach");
  const videoCount = after.rows[0].gallery_urls.filter((u) =>
    /\.(mp4|m4v|mov|webm|ogg|ogv)(\?|#|$)/i.test(u),
  ).length;
  if (videoCount !== 1)
    throw new Error(`expected 1 video URL · got ${videoCount}`);
  console.log(`OK · video attached as peer gallery item on ${PRODUCT_ID}`);
} finally {
  await c.end();
}
