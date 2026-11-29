// Owner directive 2026-11-29: rewrite the description on product
// 7fe7b701 (Tool Rig Bag) · remove the word "duffel" and set the new
// copy the owner supplied.
//
// Sandbox-only · refuses prod. Idempotent.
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
  console.error("prod · refuse");
  process.exit(3);
}

const PRODUCT_ID = "7fe7b701-11b3-4949-a43a-47c7570998f7";

// Owner text 2026-11-29 verbatim, with "duffel" removed per direction.
// (Previous description ended "Made using Cord" which contradicted the
// Canvas 360D material; the new text replaces the whole description.)
const NEW_DESCRIPTION =
  "A compact, water-resistant utility designed to store and transport your tool belt - and the bag is ideal for tool belt rigs and tools and for them days working at height where lunch is a bring along must.";

if (/duffel/i.test(NEW_DESCRIPTION)) {
  throw new Error("duffel still present in new description · refuse");
}

const c = new pg.Client({ connectionString: PG_URL });
await c.connect();
try {
  const before = await c.query(
    "SELECT name, description FROM nex_product WHERE id = $1",
    [PRODUCT_ID],
  );
  console.log("before name:", before.rows[0].name);
  console.log("before description:", JSON.stringify(before.rows[0].description));

  await c.query(
    "UPDATE nex_product SET description = $2, updated_at = now() WHERE id = $1",
    [PRODUCT_ID, NEW_DESCRIPTION],
  );

  const after = await c.query(
    "SELECT name, description FROM nex_product WHERE id = $1",
    [PRODUCT_ID],
  );
  console.log("after  description:", JSON.stringify(after.rows[0].description));

  if (after.rows[0].description !== NEW_DESCRIPTION)
    throw new Error("description did not update");
  if (/duffel/i.test(after.rows[0].description))
    throw new Error("duffel still present after update");
  console.log(`OK · description rewritten on ${PRODUCT_ID}`);
} finally {
  await c.end();
}
