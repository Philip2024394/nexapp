// Owner directive 2026-11-29: brand on product 7fe7b701 should be
// "X-Rated Belts" (not "X-Rated Tool Belts"). Owner typed
// "X- Rated Belts" · interpreting the inner space as a typo and
// standardising on the dictionary hyphenation.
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
const NEW_BRAND = "X-Rated Belts";

const c = new pg.Client({ connectionString: PG_URL });
await c.connect();
try {
  const before = await c.query(
    "SELECT spec FROM nex_product WHERE id = $1",
    [PRODUCT_ID],
  );
  console.log("before brand:", before.rows[0].spec?.brand);

  const spec = structuredClone(before.rows[0].spec ?? {});
  spec.brand = NEW_BRAND;

  await c.query(
    "UPDATE nex_product SET spec = $2, updated_at = now() WHERE id = $1",
    [PRODUCT_ID, spec],
  );

  const after = await c.query(
    "SELECT spec FROM nex_product WHERE id = $1",
    [PRODUCT_ID],
  );
  console.log("after  brand:", after.rows[0].spec?.brand);

  if (after.rows[0].spec?.brand !== NEW_BRAND)
    throw new Error("brand did not update");
  console.log(`OK · brand set to "${NEW_BRAND}" on ${PRODUCT_ID}`);
} finally {
  await c.end();
}
