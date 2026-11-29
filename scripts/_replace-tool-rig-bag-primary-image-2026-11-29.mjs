// Owner directive 2026-11-29: replace the primary image_url of the
// Tool Rig Bag product (XRTB-018 · 7fe7b701) with the new PNG the
// owner supplied at
// 'C:/Users/Victus/Downloads/Construction Gear on the Scaffold (2).png'.
//
// Existing gallery_urls (gallery-2.png, gallery-3.webp,
// scaffolders-tool-belts-online.mp4) remain untouched so the three-
// image + one-video thumb layout is preserved.
//
// Sandbox-only · refuses prod. Idempotent · upserts the same storage
// path so re-runs overwrite in place.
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

const SRC_PATH = "C:/Users/Victus/Downloads/Construction Gear on the Scaffold (2).png";
const BUCKET = "nex-business-assets";
const OBJECT_PATH =
  "x-rated-tool-belts/products/tool-rig-bag-primary-2026-11-29b.png";
const PRODUCT_ID = "7fe7b701-11b3-4949-a43a-47c7570998f7";

const bytes = readFileSync(SRC_PATH);
console.log(`source: ${SRC_PATH} · ${bytes.byteLength} bytes`);

const sb = createClient(SB_URL, SB_KEY, { auth: { persistSession: false } });
const { error: upErr } = await sb.storage.from(BUCKET).upload(OBJECT_PATH, bytes, {
  contentType: "image/png",
  upsert: true,
  cacheControl: "3600",
});
if (upErr) {
  console.error("upload failed:", upErr.message);
  process.exit(4);
}
const { data: pub } = sb.storage.from(BUCKET).getPublicUrl(OBJECT_PATH);
const imageUrl = pub?.publicUrl;
if (!imageUrl) {
  console.error("public url missing");
  process.exit(5);
}
console.log(`uploaded: ${imageUrl}`);

// Head-check.
const head = await fetch(imageUrl, { method: "HEAD" });
console.log(
  `HEAD ${imageUrl} → ${head.status} · ${head.headers.get(
    "content-type",
  )} · ${head.headers.get("content-length")} B`,
);
if (head.status !== 200) {
  console.error("public URL not readable");
  process.exit(6);
}

// Update product.image_url.
const c = new pg.Client({ connectionString: PG_URL });
await c.connect();
try {
  const before = await c.query(
    "SELECT sku, name, image_url, gallery_urls FROM nex_product WHERE id = $1",
    [PRODUCT_ID],
  );
  console.log("before:", before.rows[0]);
  if (before.rows[0]?.sku !== "XRTB-018") {
    throw new Error(`wrong product · expected XRTB-018 · got ${before.rows[0]?.sku}`);
  }

  await c.query(
    "UPDATE nex_product SET image_url = $2, updated_at = now() WHERE id = $1",
    [PRODUCT_ID, imageUrl],
  );

  const after = await c.query(
    "SELECT sku, name, image_url, gallery_urls FROM nex_product WHERE id = $1",
    [PRODUCT_ID],
  );
  console.log("after :", after.rows[0]);

  if (after.rows[0].image_url !== imageUrl)
    throw new Error("image_url did not update");
  const gallery = after.rows[0].gallery_urls ?? [];
  const videoCount = gallery.filter((u) =>
    /\.(mp4|m4v|mov|webm|ogg|ogv)(\?|#|$)/i.test(u),
  ).length;
  if (videoCount !== 1)
    throw new Error(`expected gallery to still hold 1 video · got ${videoCount}`);
  if (gallery.length !== (before.rows[0].gallery_urls ?? []).length)
    throw new Error("gallery_urls length changed · must stay untouched");
  console.log(`OK · primary image replaced on ${PRODUCT_ID}`);
} finally {
  await c.end();
}
