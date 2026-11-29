// Owner directive 2026-11-29: set the X-Rated Belts shop profile
// image (nex_business.logo_url) to the owner-supplied PNG at
// c:/Users/Victus/Downloads/Glossy Orange 3D X Emblem.png.
//
// Target shop slug: x-rated-tool-belts (the canonical slug for the
// shop the owner refers to as "X-Rated Belts" · see migration 014
// nex_business.logo_url field · also rendered by chat/page.tsx via
// business.logo_url and by the anon preview header).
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
if (SB_URL.includes("ijvqdvsvwtwxzcqmoqit") || PG_URL.includes("ijvqdvsvwtwxzcqmoqit")) {
  console.error("prod · refuse");
  process.exit(4);
}

const SRC_PATH = "C:/Users/Victus/Downloads/Glossy Orange 3D X Emblem.png";
const BUCKET = "nex-business-assets";
const OBJECT_PATH = "x-rated-tool-belts/brand/logo-2026-11-29.png";
const BUSINESS_SLUG = "x-rated-tool-belts";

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
  process.exit(5);
}
const { data: pub } = sb.storage.from(BUCKET).getPublicUrl(OBJECT_PATH);
const logoUrl = pub?.publicUrl;
if (!logoUrl) {
  console.error("public url missing");
  process.exit(6);
}
console.log(`uploaded: ${logoUrl}`);

// Head-check so we fail loud if the bucket isn't public.
const head = await fetch(logoUrl, { method: "HEAD" });
console.log(
  `HEAD ${logoUrl} → ${head.status} · ${head.headers.get(
    "content-type",
  )} · ${head.headers.get("content-length")} B`,
);
if (head.status !== 200) {
  console.error("public URL not readable");
  process.exit(7);
}

// Update nex_business.logo_url by slug.
const c = new pg.Client({ connectionString: PG_URL });
await c.connect();
try {
  const before = await c.query(
    "SELECT id, slug, display_name, logo_url FROM nex_business WHERE slug = $1",
    [BUSINESS_SLUG],
  );
  if (before.rows.length !== 1) {
    throw new Error(
      `expected exactly one row for slug ${BUSINESS_SLUG} · got ${before.rows.length}`,
    );
  }
  console.log("before:", before.rows[0]);

  await c.query(
    "UPDATE nex_business SET logo_url = $2, updated_at = now() WHERE slug = $1",
    [BUSINESS_SLUG, logoUrl],
  );

  const after = await c.query(
    "SELECT id, slug, display_name, logo_url FROM nex_business WHERE slug = $1",
    [BUSINESS_SLUG],
  );
  console.log("after :", after.rows[0]);

  if (after.rows[0].logo_url !== logoUrl)
    throw new Error("logo_url did not update");
  console.log(`OK · shop logo set on "${after.rows[0].display_name}" (${after.rows[0].id})`);
} finally {
  await c.end();
}
