// scripts/_seed-xrated-site-communication-belt-pouch-2026-12-01.mjs
//
// Owner directive 2026-12-01 · "create belt-pouch listing for the
// walkie-talkie · secure, easy access, fits all belt sizes up to 7cm
// · £6 each · image = Professional Walkie-Talkie Leather Pouch
// Banner.png". Pouch lives in the same Site Communication section as
// the walkie-talkie XRTB-030 so storefront discovery is adjacent.
//
// Sandbox-only · hard refuses prod `ijvqdvsvwtwxzcqmoqit`.

import { readFileSync, writeFileSync, mkdirSync, statSync } from "node:fs";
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

if (!SB_URL || !SB_KEY || !SB_URL.includes("kdstoyyeygcopkogqsyv")) {
  console.error("REFUSED · SANDBOX_SUPABASE_URL not sandbox");
  process.exit(2);
}
if (!PG_URL || !PG_URL.includes("kdstoyyeygcopkogqsyv")) {
  console.error("REFUSED · SANDBOX_DATABASE_URL not sandbox");
  process.exit(3);
}
if (SB_URL.includes("ijvqdvsvwtwxzcqmoqit") || PG_URL.includes("ijvqdvsvwtwxzcqmoqit")) {
  console.error("REFUSED · prod ref detected");
  process.exit(4);
}

const BUCKET = "nex-business-assets";
const BIZ_ID = "22222222-2222-4222-8222-222222299902";
const SECTION_NAME = "Site Communication";
const PARENT_SKU = "XRTB-030";

const SRC_POUCH = "C:/Users/Victus/Downloads/Professional Walkie-Talkie Leather Pouch Banner.png";

const sb = createClient(SB_URL, SB_KEY, { auth: { persistSession: false } });
const pgc = new pg.Client({ connectionString: PG_URL });

function stamp() {
  return new Date().toISOString().replace(/[:.]/g, "-");
}

async function compressImage(srcPath) {
  const srcStat = statSync(srcPath);
  const srcBytes = srcStat.size;
  const img = sharp(srcPath);
  const meta = await img.metadata();
  const MAX = 2 * 1024 * 1024;
  let buf = await img.clone().png({ quality: 90, compressionLevel: 9, palette: true }).toBuffer();
  let contentType = "image/png";
  if (buf.length > MAX) {
    buf = await img.clone().jpeg({ quality: 82, progressive: true, mozjpeg: true }).toBuffer();
    contentType = "image/jpeg";
  }
  return { buf, contentType, srcBytes, meta };
}

async function uploadImage(label, srcPath, keyBase) {
  console.log(`[A] compress ${srcPath}`);
  const { buf, contentType, srcBytes } = await compressImage(srcPath);
  const ext = contentType === "image/png" ? "png" : "jpg";
  const key = `${keyBase}.${ext}`;
  console.log(`    source ${(srcBytes / 1024 / 1024).toFixed(2)} MB`);
  console.log(`    final   ${(buf.length / 1024).toFixed(1)} KB · ${contentType}`);
  const { error: upErr } = await sb.storage.from(BUCKET).upload(key, buf, {
    upsert: true,
    contentType,
    cacheControl: "31536000",
  });
  if (upErr) throw upErr;
  const { data: pub } = sb.storage.from(BUCKET).getPublicUrl(key);
  const publicUrl = pub.publicUrl;
  const head = await fetch(publicUrl, { method: "HEAD" });
  console.log(`    ${publicUrl}`);
  console.log(`    HEAD → ${head.status} · ${head.headers.get("content-type")} · ${head.headers.get("content-length")} B`);
  if (head.status !== 200) throw new Error(`HEAD ${head.status}`);
  return publicUrl;
}

async function main() {
  await pgc.connect();

  const pouchUrl = await uploadImage(
    "pouch-banner",
    SRC_POUCH,
    `x-rated-tool-belts/products/site-comms-walkie-talkie-belt-pouch-2026-12-01`
  );

  // --- find section id (must already exist from walkie-talkie seed) ---
  const sectionRes = await pgc.query(
    `SELECT id FROM public.nex_product_section
      WHERE business_id = $1 AND name = $2 LIMIT 1`,
    [BIZ_ID, SECTION_NAME]
  );
  if (sectionRes.rowCount === 0) {
    throw new Error(`Section "${SECTION_NAME}" not found — run walkie-talkie seed first`);
  }
  const sectionId = sectionRes.rows[0].id;
  console.log(`[B.0] section "${SECTION_NAME}" → ${sectionId}`);

  // --- resolve parent walkie-talkie id so we can cross-link ---
  const parentRes = await pgc.query(
    `SELECT id FROM public.nex_product
      WHERE business_id = $1 AND sku = $2 LIMIT 1`,
    [BIZ_ID, PARENT_SKU]
  );
  if (parentRes.rowCount === 0) {
    throw new Error(`Parent walkie-talkie ${PARENT_SKU} not found`);
  }
  const parentProductId = parentRes.rows[0].id;
  console.log(`[B.0] parent ${PARENT_SKU} → ${parentProductId}`);

  const sku = "XRTB-031";
  const name = "Walkie-Talkie Belt Pouch · Fits Site Walkie-Talkie 10km";

  const description = [
    "A heavy-duty belt pouch sized and shaped for the Site Walkie-Talkie · Long-Range UHF Pair (10km). Keeps your radio secure on the scaffold, protected from knocks and dust on the site floor, and quick to the hand the moment you need it.",
    "",
    "WHY SITE CREWS CHOOSE THIS POUCH",
    "• Shaped to fit — purpose-sized for the Site Walkie-Talkie 10km (198g · 60 × 33 × 115 mm)",
    "• Universal belt loop — fits all standard work belts up to 7 cm wide",
    "• Quick-access flap — single-handed open, keeps the radio locked in on the move",
    "• Secure closure — prevents the radio sliding out when you lean, climb or crouch",
    "• Antenna cut-out — radio sits snug without crushing the antenna",
    "• Site-grade material — resists site knocks, dust and daily wear",
    "• Comfortable on the hip — slim profile, sits flat against the belt",
    "",
    "WHAT IT FITS",
    "• Site Walkie-Talkie · Long-Range UHF Pair (10km) — direct fit",
    "• Most compact UHF handhelds of a similar 60 × 115 mm body size",
    "",
    "WHAT'S IN THE BOX",
    "• 1 × walkie-talkie belt pouch",
    "",
    "Looking for the matching radio? See our Site Walkie-Talkie · Long-Range UHF Pair (10km) in the same Site Communication category.",
  ].join("\n");

  // Spec: single-size product, uses __sizes for quantity-only variant if
  // owner later wants multi-pack pouches. For now we stamp a single
  // pack entry so the quantity picker renders consistently.
  const specObj = {
    brand: "X-Rated Tool Belts",
    category: "Site Communication · Walkie-Talkie Accessories",
    designed_for: "Site Walkie-Talkie · Long-Range UHF Pair (10km)",
    belt_fit: "Fits all belts up to 7 cm wide",
    closure: "Quick-access flap",
    antenna_cut_out: true,
    intended_use: "Construction site, trades, foremen, scaffolders",
    sold_as: "Single pouch",
    related: {
      parent_product_id: parentProductId,
      parent_sku: PARENT_SKU,
      parent_name: "Site Walkie-Talkie · Long-Range UHF Pair (10km)",
      role: "accessory-for",
    },
    __sizes: {
      entries: [
        { name: "1 pouch", price_pence: 600, position: 0 },
      ],
    },
  };

  // --- transactional INSERT ---
  await pgc.query("BEGIN");
  try {
    const insertRes = await pgc.query(
      `INSERT INTO public.nex_product
         (business_id, section_id, sku, name, description,
          image_url, gallery_urls, price_pence, currency, status,
          department_id, category_id, spec)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)
       RETURNING id, sku, name, image_url, price_pence, currency, section_id, status`,
      [
        BIZ_ID,
        sectionId,
        sku,
        name,
        description,
        pouchUrl,
        [], // no extra gallery images
        600, // £6.00
        "GBP",
        "live",
        "tools_diy_construction",
        "hand_tools",
        specObj,
      ]
    );
    const row = insertRes.rows[0];
    console.log("[B.1] new product:", { ...row, sizes: specObj.__sizes.entries });
    await pgc.query("COMMIT");
    console.log("[tx] COMMIT ok");

    // Evidence
    const evidenceDir = resolve(REPO, "evidence", "x-rated-seed");
    mkdirSync(evidenceDir, { recursive: true });
    const evidencePath = resolve(
      evidenceDir,
      `site-communication-belt-pouch-new-card-${stamp()}.json`
    );
    writeFileSync(
      evidencePath,
      JSON.stringify(
        {
          directive: "add walkie-talkie belt pouch in Site Communication · £6 each · fits all belts up to 7cm · linked to XRTB-030",
          supabase_ref: "kdstoyyeygcopkogqsyv (sandbox)",
          business_id: BIZ_ID,
          section_id: sectionId,
          section_name: SECTION_NAME,
          parent_product_id: parentProductId,
          parent_sku: PARENT_SKU,
          product: row,
          image_url: pouchUrl,
          price_gbp: 6.00,
          cross_link_strategy: [
            "same category as walkie-talkie (storefront adjacency)",
            "spec.related.parent_product_id captures the cross-sell link",
            "walkie-talkie description mentions matching pouch by name",
          ],
        },
        null,
        2
      )
    );
    console.log(`[done] ${evidencePath}`);
    console.log(`[done] ${sku} ("${name}") inserted in section "${SECTION_NAME}"`);
    console.log(`[done] price £6.00 · cross-linked to walkie-talkie ${PARENT_SKU}`);
  } catch (e) {
    await pgc.query("ROLLBACK");
    throw e;
  } finally {
    await pgc.end();
  }
}

main().catch((e) => {
  console.error("[FATAL]", e);
  process.exit(1);
});
