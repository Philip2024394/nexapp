// scripts/_patch-xrated-section-sort-order-2026-12-01.mjs
//
// Owner directive 2026-12-01 · landing overview category order:
//   1. Scaffolders Rig Belts
//   2. Tool Safety Lanyards      (was sort_order 2 → 1)
//   3. Lifting Bags              (was sort_order 3 → 2)
//   4. Tool Rig Bag              (was sort_order 1 → 3)
//   rest unchanged (Site Hammers 4 · Site Gloves 5 · Scaffolders
//   Wrenches 6 · Site Communication 7)
//
// Sandbox-only · refuses prod.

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

const TARGET = [
  { name: "Scaffolders Rig Belts",   sort_order: 0 },
  { name: "Tool Safety Lanyards",    sort_order: 1 },
  { name: "Lifting Bags",            sort_order: 2 },
  { name: "Tool Rig Bag",            sort_order: 3 },
  { name: "Site Hammers",            sort_order: 4 },
  { name: "Site Gloves",             sort_order: 5 },
  { name: "Scaffolders Wrenches",    sort_order: 6 },
  { name: "Site Communication",      sort_order: 7 },
];

const pgc = new pg.Client({ connectionString: PG_URL });

async function main() {
  await pgc.connect();

  const before = await pgc.query(
    `SELECT name, sort_order FROM public.nex_product_section
      WHERE business_id = $1 ORDER BY sort_order NULLS LAST`,
    [BIZ_ID]
  );
  console.log("[A] BEFORE:");
  for (const r of before.rows) console.log(`    ${r.sort_order} · ${r.name}`);

  await pgc.query("BEGIN");
  try {
    for (const t of TARGET) {
      const r = await pgc.query(
        `UPDATE public.nex_product_section
            SET sort_order = $1, updated_at = now()
          WHERE business_id = $2 AND name = $3
         RETURNING id, name, sort_order`,
        [t.sort_order, BIZ_ID, t.name]
      );
      if (r.rowCount !== 1) {
        throw new Error(`Section "${t.name}" not found (updated ${r.rowCount} rows)`);
      }
    }
    await pgc.query("COMMIT");
    console.log("[tx] COMMIT ok");
  } catch (e) {
    await pgc.query("ROLLBACK");
    throw e;
  }

  const after = await pgc.query(
    `SELECT name, sort_order FROM public.nex_product_section
      WHERE business_id = $1 ORDER BY sort_order NULLS LAST`,
    [BIZ_ID]
  );
  console.log("[B] AFTER:");
  for (const r of after.rows) console.log(`    ${r.sort_order} · ${r.name}`);

  await pgc.end();
}

main().catch((e) => { console.error("[FATAL]", e); process.exit(1); });
