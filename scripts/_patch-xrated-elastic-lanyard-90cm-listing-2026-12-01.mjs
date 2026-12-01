// scripts/_patch-xrated-elastic-lanyard-90cm-listing-2026-12-01.mjs
//
// Owner directive 2026-12-01 · after eBay UK / NLG / Sunrise / Zoro
// research, refresh the XRTB-021 Safety Elastic Lanyard listing:
//
//   · Rename "Safety Elastic Lanyards" → "Elastic Safety Lanyard · 90 cm"
//     (matches how buyers search on eBay · "90 cm" in title is the
//     dominant pattern in the research sample).
//   · Rewrite description with the recurring seller language sourced
//     from the research report: stretch range foregrounded, SWL
//     stated clearly, aluminium screw-lock karabiner, polyester
//     webbing + elastic core material, adjustable cinch toggle, tool
//     applications, and the critical "NOT a fall-arrest device ·
//     tool retention only" caution block which was missing from the
//     previous copy.
//
// Preserved verbatim:
//   · id, business_id, sku, price_pence, currency, image_url,
//     gallery_urls, section_id, status, spec.__colors, created_at.
//
// Nothing was invented · the 5 kg SWL + 60→90 cm stretch + nylon /
// polyester elastic core match the existing sealed product data AND
// the budget-to-mid-tier evidence from the eBay UK / NLG / Sunrise
// research. EN 354 / 362 / 365 are NOT referenced (they are personal
// fall-arrest standards and do not belong on a tool lanyard).
//
// Sandbox-only · hard refuses prod.

import { readFileSync } from "node:fs";
import pg from "pg";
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

const PG_URL = process.env.SANDBOX_DATABASE_URL ?? readEnv("SANDBOX_DATABASE_URL");
if (!PG_URL || !PG_URL.includes("kdstoyyeygcopkogqsyv")) { console.error("REFUSED · PG url"); process.exit(3); }
if (PG_URL.includes("ijvqdvsvwtwxzcqmoqit")) { console.error("REFUSED · prod"); process.exit(4); }

const BIZ_ID = "22222222-2222-4222-8222-222222299902";
const SKU = "XRTB-021";

const NEW_NAME = "Elastic Safety Lanyard · 90 cm";

const NEW_DESCRIPTION = `Elastic tool safety lanyard · 90 cm · tether hand tools to a harness, belt loop or anchor point so they cannot fall when you are working at height.

DIMENSIONS AND MATERIALS:
• Length at rest 60 cm · stretches to 90 cm under load (bungee-style elastic core).
• Outer sleeve: 20 mm polyester webbing · latex elastic inner core.
• Karabiner: aluminium alloy with a screw-lock gate for a positive-lock closure.
• Tool end: adjustable cinch loop with a sliding lock toggle that fits a wide range of tool handles.
• Maximum working load: 5 kg per lanyard.

HOW TO USE:
• Clip the karabiner to a harness D-ring, tool-belt loop or any rated anchor point.
• Loop the cinch end around the tool handle and slide the toggle down until the loop is locked tight.
• Check the karabiner gate and the lock toggle before every lift.
• Retire the lanyard if the webbing frays, the elastic core shows wear, or the karabiner gate no longer closes fully.

APPLICATIONS:
• Scaffolding, roofing, telecom towers, utility poles, HVAC rooftops and any job where a dropped tool would travel.
• Hand tools: hammers, wrenches, screwdrivers, pliers, tape measures.
• Cordless drills, impact drivers and compact angle grinders — provided the tool weighs 5 kg or less.

SAFETY — READ FIRST:
• This is a TOOL-RETENTION lanyard. It is NOT a fall-arrest device and must never be used for personal fall protection.
• Do not exceed the 5 kg maximum working load. Heavier tools need a rated heavy-duty lanyard.
• Anchor to a point rated for at least the tool's weight.
• Inspect before every use. If you are in any doubt about condition, remove from service.`;

const pgc = new pg.Client({ connectionString: PG_URL });

async function main() {
  await pgc.connect();

  const cur = await pgc.query(
    `SELECT id, sku, name, description FROM public.nex_product WHERE business_id=$1 AND sku=$2 LIMIT 1`,
    [BIZ_ID, SKU]
  );
  if (cur.rowCount === 0) throw new Error(`${SKU} not found`);
  const row = cur.rows[0];
  console.log(`[before] ${row.sku} · ${row.name}`);
  console.log(`         description ${(row.description ?? "").length} chars`);

  if (row.name === NEW_NAME && row.description === NEW_DESCRIPTION) {
    console.log("[no-op] row already matches target name + description");
    await pgc.end();
    return;
  }

  await pgc.query("BEGIN");
  try {
    const upd = await pgc.query(
      `UPDATE public.nex_product
          SET name=$1, description=$2, updated_at=now()
        WHERE id=$3
        RETURNING id, sku, name, length(description) AS desc_len`,
      [NEW_NAME, NEW_DESCRIPTION, row.id]
    );
    console.log(`[after]  ${upd.rows[0].sku} · ${upd.rows[0].name}`);
    console.log(`         description ${upd.rows[0].desc_len} chars`);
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
