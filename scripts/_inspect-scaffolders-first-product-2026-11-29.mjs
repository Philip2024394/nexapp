// scripts/_inspect-scaffolders-first-product-2026-11-29.mjs
//
// Read-only inspection. Finds the first product (lowest created_at)
// in the "Scaffolders Rig Belts" section of X-Rated Tool Belts, so
// we know which row's image_url to replace with belt-2.png.
//
// Sandbox-only · hard refuses prod.

import { readFileSync } from "node:fs";
import pg from "pg";

function readEnv(k) {
  for (const l of readFileSync(".env.local", "utf8").split(/\r?\n/)) {
    const m = l.match(/^([A-Z0-9_]+)=(.*)$/);
    if (m && m[1] === k) return m[2];
  }
  return null;
}

const PG_URL = process.env.SANDBOX_DATABASE_URL ?? readEnv("SANDBOX_DATABASE_URL");
if (!PG_URL || !PG_URL.includes("kdstoyyeygcopkogqsyv")) {
  console.error("DB not sandbox · refuse");
  process.exit(2);
}
if (PG_URL.includes("ijvqdvsvwtwxzcqmoqit")) {
  console.error("prod detected · refuse");
  process.exit(3);
}

const BIZ_ID = "22222222-2222-4222-8222-222222299902";

const c = new pg.Client({ connectionString: PG_URL });
await c.connect();
try {
  const { rows: sections } = await c.query(
    `SELECT id, name, sort_order
       FROM nex_product_section
      WHERE business_id = $1
      ORDER BY sort_order, created_at`,
    [BIZ_ID],
  );
  console.log("sections:");
  for (const s of sections) console.log(`  ${s.sort_order} · ${s.name} · ${s.id}`);

  const scaffolders = sections.find((s) => s.name === "Scaffolders Rig Belts");
  if (!scaffolders) {
    console.error("no Scaffolders Rig Belts section");
    process.exit(4);
  }

  const { rows: prods } = await c.query(
    `SELECT id, sku, name, image_url, status, created_at
       FROM nex_product
      WHERE business_id = $1 AND section_id = $2
      ORDER BY created_at ASC, sku ASC`,
    [BIZ_ID, scaffolders.id],
  );
  console.log(`\nproducts in Scaffolders Rig Belts (${prods.length}):`);
  for (const p of prods) {
    console.log(
      `  [${p.sku}] ${p.name} · status=${p.status} · image=${p.image_url ? "set" : "NULL"} · ${p.id}`,
    );
  }
  console.log(`\nFIRST (by created_at ASC): ${prods[0]?.sku} · ${prods[0]?.id}`);
  console.log(`image_url: ${prods[0]?.image_url ?? "NULL"}`);
} finally {
  await c.end();
}
