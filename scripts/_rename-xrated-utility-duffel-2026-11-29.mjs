// Owner directive 2026-11-29:
//   · rename product 7fe7b701 "Black X-Rated Utility Duffel Bag"
//     → "Tool Rig Bag"
//   · spec.materials  "Canvas D365" → "Canvas 360D"
//   · spec.additional.size_label "S" is incorrect (we don't have
//     sized variants) · drop the key entirely
//
// Sandbox-only · refuses prod. Idempotent · re-runs are a no-op.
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
const NEW_NAME = "Tool Rig Bag";
const NEW_MATERIAL = "Canvas 360D";

const c = new pg.Client({ connectionString: PG_URL });
await c.connect();
try {
  const before = await c.query(
    "SELECT name, spec FROM nex_product WHERE id = $1",
    [PRODUCT_ID],
  );
  console.log("before name:", before.rows[0].name);
  console.log("before spec:", JSON.stringify(before.rows[0].spec, null, 2));

  const spec = structuredClone(before.rows[0].spec ?? {});
  // Replace materials[0] (there is only one entry per owner data).
  if (Array.isArray(spec.materials)) {
    spec.materials = [NEW_MATERIAL];
  } else {
    spec.materials = [NEW_MATERIAL];
  }
  // Remove size_label entirely · we don't carry sized variants.
  if (spec.additional && typeof spec.additional === "object") {
    delete spec.additional.size_label;
  }

  await c.query(
    "UPDATE nex_product SET name = $2, spec = $3, updated_at = now() WHERE id = $1",
    [PRODUCT_ID, NEW_NAME, spec],
  );

  const after = await c.query(
    "SELECT name, spec FROM nex_product WHERE id = $1",
    [PRODUCT_ID],
  );
  console.log("after  name:", after.rows[0].name);
  console.log("after  spec:", JSON.stringify(after.rows[0].spec, null, 2));

  if (after.rows[0].name !== NEW_NAME) throw new Error("name did not update");
  if (
    !Array.isArray(after.rows[0].spec?.materials) ||
    after.rows[0].spec.materials[0] !== NEW_MATERIAL
  )
    throw new Error("material did not update");
  if (
    after.rows[0].spec?.additional &&
    Object.prototype.hasOwnProperty.call(after.rows[0].spec.additional, "size_label")
  )
    throw new Error("size_label was not removed");
  console.log(`OK · product ${PRODUCT_ID} renamed · material + size scrubbed`);
} finally {
  await c.end();
}
