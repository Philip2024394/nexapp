// scripts/_seed-xrated-lanyards-colors-and-price-2026-11-30.mjs
//
// Owner directive 2026-11-30 · Tool Safety Lanyards for X-Rated Tool
// Belts are £2.50 each and come in five colours: Black · Yellow ·
// Green · Red · Orange. On the product page, a buyer can pick a
// colour, set its quantity, repeat for additional colours, and add
// all selections to the cart at once.
//
// Scope:
//   · update price_pence 100 → 250 on XRTB-021 / XRTB-022 / XRTB-023
//   · stamp spec.__colors (the sealed color substrate from
//     src/lib/nex-native/catalogue/colors-spec.ts) with the five
//     colour entries using the sealed STANDARD_COLOR_PALETTE hex
//     values so the swatch + chat handoff colour names stay
//     consistent with other NEX surfaces.
//
// Sandbox-only · Supabase project kdstoyyeygcopkogqsyv.

import pg from "pg";

const DATABASE_URL =
  "postgresql://postgres.kdstoyyeygcopkogqsyv:adminphilip240176.@aws-1-eu-west-3.pooler.supabase.com:5432/postgres";

const SKUS = ["XRTB-021", "XRTB-022", "XRTB-023"];

// Hex values are copied verbatim from STANDARD_COLOR_PALETTE in
// src/lib/nex-native/catalogue/colors-spec.ts so swatches on the
// product page match other NEX surfaces exactly.
const COLOR_ENTRIES = [
  { name: "Black",  hex: "#000000", position: 0 },
  { name: "Yellow", hex: "#F4C92F", position: 1 },
  { name: "Green",  hex: "#1F9A4C", position: 2 },
  { name: "Red",    hex: "#D01E2A", position: 3 },
  { name: "Orange", hex: "#FF7A1F", position: 4 },
];

const colorsSpec = { entries: COLOR_ENTRIES };

const pool = new pg.Pool({ connectionString: DATABASE_URL });

try {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    for (const sku of SKUS) {
      const res = await client.query(
        `UPDATE nex_product
         SET price_pence = 250,
             currency = 'GBP',
             spec = COALESCE(spec, '{}'::jsonb)
                    || jsonb_build_object('__colors', $1::jsonb)
         WHERE sku = $2
         RETURNING id, sku, name, price_pence, currency,
                   spec -> '__colors' -> 'entries' AS colors`,
        [JSON.stringify(colorsSpec), sku],
      );
      if (res.rowCount === 0) {
        throw new Error(`sku ${sku} not found`);
      }
      const row = res.rows[0];
      console.log(
        `  ${row.sku}  £${(row.price_pence / 100).toFixed(2)} ${row.currency}  colours=${
          Array.isArray(row.colors) ? row.colors.length : 0
        }`,
      );
    }

    await client.query("COMMIT");
    console.log("committed.");
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
} finally {
  await pool.end();
}
