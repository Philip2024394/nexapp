// scripts/_patch-xrated-walkie-talkie-prices-and-copy-2026-12-01.mjs
//
// Owner directive 2026-12-01 · approved pricing + professional
// description + full tech spec for XRTB-030 Site Walkie-Talkie.
//
// Approved prices (owner-confirmed):
//   · 1 unit · solo pack — £14.99 (1499p)
//   · 2 units · pair pack — £24.99 (2499p)
//   · 4 units · crew pack — £42.99 (4299p)
//
// Description: owner directive is to keep licence copy OUT of the
// listing · site-tradesman voice · mention matching belt pouch by
// name so customers can find it in the same Site Communication
// section. Tech spec stamped into spec jsonb as a structured block.
//
// Cross-link: spec.related.accessory_product_id points at the belt-
// pouch product XRTB-031 so a future "related products" rail can
// render the pouch automatically.
//
// Sandbox-only · hard refuses prod `ijvqdvsvwtwxzcqmoqit`.

import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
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

if (!PG_URL || !PG_URL.includes("kdstoyyeygcopkogqsyv")) {
  console.error("REFUSED · SANDBOX_DATABASE_URL not sandbox");
  process.exit(3);
}
if (PG_URL.includes("ijvqdvsvwtwxzcqmoqit")) {
  console.error("REFUSED · prod ref detected");
  process.exit(4);
}

const BIZ_ID = "22222222-2222-4222-8222-222222299902";
const WALKIE_SKU = "XRTB-030";
const POUCH_SKU = "XRTB-031";

const pgc = new pg.Client({ connectionString: PG_URL });

function stamp() {
  return new Date().toISOString().replace(/[:.]/g, "-");
}

const DESCRIPTION = [
  "Stay in sync across the whole site — no mobile signal needed.",
  "",
  "Built for trades, foremen and crews working steel, scaffold, warehouse and multi-storey builds where phones drop out and shouting gets you nowhere. This 10km long-range UHF handheld keeps your team talking across floors, across sites and across the car park — one squeeze on the PTT button and you are heard loud and clear.",
  "",
  "WHY SITE CREWS PICK THIS RADIO",
  "• Real 10km range on 5W UHF — plenty for any job site, open ground, event or warehouse floor",
  "• 2800 mAh Li-ion battery — a full 15–20 hour shift on one charge",
  "• 12 cm antenna delivers noticeably cleaner reach than the short-stub minis",
  "• Loud, clear speaker designed to cut through grinders, hammers and traffic",
  "• Charge in the van via power bank or 12V — never dead when the shift starts",
  "• LED torch built in for dark voids, risers and early starts",
  "• Emergency alarm, low-battery warning, time-out timer",
  "• Compact and light — 198g, clips neatly to your belt or rig",
  "",
  "TECH SPEC",
  "• Frequency: UHF 400–470 MHz",
  "• Output power: 5W",
  "• Channels: 16",
  "• Channel spacing: 25 kHz",
  "• Battery: 2800 mAh Li-ion",
  "• Talk time: 15–20 hours",
  "• Frequency stability: 2.5 ppm",
  "• Operating temperature: −30°C to +60°C",
  "• Antenna impedance: 50 Ω",
  "• Dimensions (with battery, no antenna): 60 × 33 × 115 mm",
  "• Antenna length: 12 cm",
  "• Weight (with battery + antenna): 198g",
  "",
  "EVERY UNIT COMES WITH",
  "• Walkie-talkie",
  "• Earphone",
  "• Li-ion battery",
  "• Antenna",
  "• Desktop charger",
  "• Belt clip",
  "• Lanyard",
  "• Manual (1 per pack)",
  "",
  "PICK YOUR PACK",
  "• 1 unit · solo pack — £14.99",
  "• 2 units · pair pack — £24.99 · save £4.99",
  "• 4 units · crew pack — £42.99 · save £16.97",
  "",
  "MATCHING BELT POUCH AVAILABLE",
  "Heavy-duty belt pouch sized for this exact radio — keeps it secure on the scaffold, protected from knocks and dust, quick to the hand. Fits all work belts up to 7 cm wide. See \"Walkie-Talkie Belt Pouch · Fits Site Walkie-Talkie 10km\" in the same Site Communication category — £6.",
  "",
  "DELIVERY calculated at checkout.",
].join("\n");

async function main() {
  await pgc.connect();

  // --- resolve walkie-talkie row ---
  const walkieRes = await pgc.query(
    `SELECT id, sku, name, price_pence, spec
       FROM public.nex_product
      WHERE business_id = $1 AND sku = $2 LIMIT 1`,
    [BIZ_ID, WALKIE_SKU]
  );
  if (walkieRes.rowCount === 0) throw new Error(`${WALKIE_SKU} not found`);
  const walkie = walkieRes.rows[0];
  console.log(`[A] found ${walkie.sku} · ${walkie.id} · current base price ${walkie.price_pence}p`);

  // --- resolve pouch (optional; cross-link only stamped if found) ---
  const pouchRes = await pgc.query(
    `SELECT id, sku, name FROM public.nex_product
      WHERE business_id = $1 AND sku = $2 LIMIT 1`,
    [BIZ_ID, POUCH_SKU]
  );
  const pouch = pouchRes.rowCount > 0 ? pouchRes.rows[0] : null;
  if (pouch) {
    console.log(`[A] found pouch ${pouch.sku} · ${pouch.id} · will cross-link`);
  } else {
    console.log(`[A] pouch ${POUCH_SKU} not found — cross-link skipped (run pouch seed first)`);
  }

  // --- build new spec jsonb ---
  // Start from existing spec (preserve __colors etc. if any), overwrite
  // only the fields we own. Keep unknown keys intact.
  const existingSpec =
    walkie.spec && typeof walkie.spec === "object" && !Array.isArray(walkie.spec)
      ? walkie.spec
      : {};

  const newSpec = {
    ...existingSpec,
    brand: "X-Rated Tool Belts",
    category: "Site Communication · Walkie-Talkies",
    frequency_band: "UHF 400–470 MHz",
    output_power_w: 5,
    channels: 16,
    channel_spacing_khz: 25,
    battery_mah: 2800,
    battery_type: "Li-ion",
    talk_time_hours: "15–20",
    frequency_stability_ppm: 2.5,
    operating_temperature_c: "−30 to +60",
    antenna_impedance_ohm: 50,
    antenna_length_cm: 12,
    dimensions_mm: "60 × 33 × 115 (with battery, no antenna)",
    weight_g: 198,
    led_torch: true,
    emergency_alarm: true,
    low_battery_warning: true,
    time_out_timer: true,
    pack_contents_per_unit: [
      "Walkie-talkie",
      "Earphone",
      "Li-ion battery",
      "Antenna",
      "Desktop charger",
      "Belt clip",
      "Lanyard",
    ],
    manual_per_pack: 1,
    __sizes: {
      entries: [
        { name: "1 unit · solo pack", price_pence: 1499, position: 0 },
        { name: "2 units · pair pack", price_pence: 2499, position: 1 },
        { name: "4 units · crew pack", price_pence: 4299, position: 2 },
      ],
    },
  };

  if (pouch) {
    newSpec.related = {
      accessory_product_id: pouch.id,
      accessory_sku: pouch.sku,
      accessory_name: pouch.name,
      role: "has-accessory",
    };
  }

  // --- transactional UPDATE ---
  await pgc.query("BEGIN");
  try {
    const updRes = await pgc.query(
      `UPDATE public.nex_product
         SET description = $1,
             price_pence = $2,
             spec        = $3,
             updated_at  = now()
       WHERE id = $4
       RETURNING id, sku, name, price_pence, currency, status`,
      [DESCRIPTION, 1499, newSpec, walkie.id]
    );
    const row = updRes.rows[0];
    console.log("[B] UPDATE ok:", row);
    console.log("    sizes:", newSpec.__sizes.entries);
    await pgc.query("COMMIT");
    console.log("[tx] COMMIT ok");

    // Evidence
    const evidenceDir = resolve(REPO, "evidence", "x-rated-seed");
    mkdirSync(evidenceDir, { recursive: true });
    const evidencePath = resolve(
      evidenceDir,
      `walkie-talkie-prices-and-copy-${stamp()}.json`
    );
    writeFileSync(
      evidencePath,
      JSON.stringify(
        {
          directive: "approve £14.99 / £24.99 / £42.99 · professional description · tech spec · pouch cross-link · no licence copy per owner",
          supabase_ref: "kdstoyyeygcopkogqsyv (sandbox)",
          product_id: walkie.id,
          sku: WALKIE_SKU,
          base_price_pence: 1499,
          sizes: newSpec.__sizes.entries,
          cross_linked_to: pouch ? { id: pouch.id, sku: pouch.sku, name: pouch.name } : null,
          description_chars: DESCRIPTION.length,
          notes: {
            licence_copy_omitted_per_owner_direction: true,
            mentions_belt_pouch_in_description: true,
            prices_vs_market: {
              "1u": "below £16–£18 median · 49% gross margin",
              "2u": "at median £20–£28 · 42% gross margin · saves customer £4.99",
              "4u": "below £47 top · 38% gross margin · saves customer £16.97",
            },
          },
        },
        null,
        2
      )
    );
    console.log(`[done] ${evidencePath}`);
    console.log(`[done] ${WALKIE_SKU} updated · £14.99 / £24.99 / £42.99 · pouch cross-link ${pouch ? "stamped" : "SKIPPED"}`);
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
