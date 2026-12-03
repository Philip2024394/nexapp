// X-Rated Tool Belts · Cycle 4 · apply 8 authorised __xrated_category
// assignments. Sealed 2026-12-02.
//
// Owner-authorised 2026-12-02 for sandbox kdstoyyeygcopkogqsyv ONLY.
// P003 (Microfibre Cleaning Cloths) and P005 (Rechargeable LED Head
// Torch) are deliberately NOT touched · owner directive: "leave unset
// pending suitable category-rule review".
//
// Writes only spec.__xrated_category · preserves every other spec
// subkey (including __pilot, __wholesale, __competitor_research,
// __landed_cost, __quality_evidence). Matches the invariant proved by
// `set-xrated-category-invariants.test.ts`:
//   · spec-only UPDATE payload
//   · no price_pence / status / stock / quality_evidence writes
//   · spread-copy preserves every other subkey
//
// Setting the tag does NOT promote any product to QUALITY APPROVED.
import { readFileSync } from "node:fs";
import pg from "pg";

function readEnv(k) {
  for (const l of readFileSync(".env.local", "utf8").split(/\r?\n/)) {
    const m = l.match(/^([A-Z0-9_]+)=(.*)$/);
    if (m && m[1] === k) return m[2];
  }
  return null;
}

const PG_URL =
  process.env.SANDBOX_DATABASE_URL ?? readEnv("SANDBOX_DATABASE_URL");
if (!PG_URL || !PG_URL.includes("kdstoyyeygcopkogqsyv")) {
  console.error("DB not sandbox · refuse");
  process.exit(3);
}

// Owner-authorised mapping · exact literal from the authorising
// message. P003 and P005 intentionally absent.
const ASSIGNMENTS = [
  { sku: "XRTB-P001", id: "041c5445-ce11-49e2-9080-be7d6cf0cad8", category: "electrical_plumbing" },
  { sku: "XRTB-P002", id: "1fc4aa42-5353-4c71-ab1f-54e64309133c", category: "hand_tools_blades" },
  { sku: "XRTB-P004", id: "d3e8655c-b409-4d18-9505-994b46648daf", category: "hand_tools_blades" },
  { sku: "XRTB-P006", id: "cd749ac1-8e5e-4a01-9354-7f49928e74ea", category: "tool_storage_accessories" },
  { sku: "XRTB-P007", id: "1448e711-7130-4f30-bbaa-6deda08a1a6b", category: "hand_tools_blades" },
  { sku: "XRTB-P008", id: "8b099f06-2922-47f6-a8b9-151663241064", category: "hand_tools_blades" },
  { sku: "XRTB-P009", id: "729a8e06-81f8-425b-abba-2c177ddbad9d", category: "hand_tools_blades" },
  { sku: "XRTB-P010", id: "1be4eabd-dbb9-43c0-acbe-d5a37937d462", category: "construction_workshop" },
];

// Sealed enum from rules.ts · defence in depth so a typo in the
// table above cannot slip through.
const ALLOWED = new Set([
  "tool_belts_holders",
  "gloves_ppe",
  "hand_tools_blades",
  "workwear_clothing",
  "tool_storage_accessories",
  "electrical_plumbing",
  "construction_workshop",
]);
for (const a of ASSIGNMENTS) {
  if (!ALLOWED.has(a.category)) {
    console.error(`unknown category ${a.category} for ${a.sku} · refuse`);
    process.exit(5);
  }
}

const c = new pg.Client({ connectionString: PG_URL });
await c.connect();
const report = [];
try {
  await c.query("BEGIN");
  for (const a of ASSIGNMENTS) {
    const r = await c.query(
      "SELECT id, sku, spec, status, price_pence FROM nex_product WHERE id = $1",
      [a.id],
    );
    if (r.rowCount !== 1) {
      throw new Error(`product ${a.sku} (${a.id}) not found`);
    }
    const row = r.rows[0];
    if (row.sku !== a.sku) {
      throw new Error(
        `SKU mismatch · DB ${row.sku} ≠ expected ${a.sku} (${a.id})`,
      );
    }
    const prevSpec =
      row.spec !== null && typeof row.spec === "object" && !Array.isArray(row.spec)
        ? row.spec
        : {};
    const prevTag = prevSpec.__xrated_category ?? null;
    const nextSpec = { ...prevSpec, __xrated_category: a.category };
    const beforePrice = row.price_pence;
    const beforeStatus = row.status;

    await c.query(
      "UPDATE nex_product SET spec = $1::jsonb WHERE id = $2",
      [JSON.stringify(nextSpec), a.id],
    );

    // Re-read · prove price_pence + status unchanged, spec subkeys preserved.
    const re = await c.query(
      "SELECT spec, status, price_pence FROM nex_product WHERE id = $1",
      [a.id],
    );
    const after = re.rows[0];
    if (after.price_pence !== beforePrice) {
      throw new Error(`price_pence changed for ${a.sku} · abort`);
    }
    if (after.status !== beforeStatus) {
      throw new Error(`status changed for ${a.sku} · abort`);
    }
    const preservedKeys = Object.keys(prevSpec)
      .filter((k) => k !== "__xrated_category")
      .sort();
    const afterKeys = Object.keys(after.spec)
      .filter((k) => k !== "__xrated_category")
      .sort();
    const missing = preservedKeys.filter((k) => !afterKeys.includes(k));
    if (missing.length > 0) {
      throw new Error(
        `spec subkeys lost for ${a.sku}: ${missing.join(",")} · abort`,
      );
    }
    if (after.spec.__xrated_category !== a.category) {
      throw new Error(
        `__xrated_category not set for ${a.sku} (got ${after.spec.__xrated_category})`,
      );
    }
    report.push({
      sku: a.sku,
      id: a.id,
      prevTag,
      newTag: a.category,
      status: after.status,
      pricePence: after.price_pence,
      specKeyCount: Object.keys(after.spec).length,
    });
  }

  // Also confirm P003 + P005 untouched · evidentiary row.
  for (const skipped of [
    { sku: "XRTB-P003", id: "6d39f442-1526-47a5-bcba-da97d31f5430" },
    { sku: "XRTB-P005", id: "e91da63c-e374-41b7-a69e-b603f67c2bde" },
  ]) {
    const r = await c.query(
      "SELECT spec FROM nex_product WHERE id = $1",
      [skipped.id],
    );
    const tag =
      r.rows[0]?.spec && typeof r.rows[0].spec === "object"
        ? r.rows[0].spec.__xrated_category ?? null
        : null;
    report.push({
      sku: skipped.sku,
      id: skipped.id,
      prevTag: tag,
      newTag: tag,
      note: "LEFT UNSET per owner directive",
    });
  }

  await c.query("COMMIT");
  console.log(JSON.stringify({ ok: true, report }, null, 2));
} catch (err) {
  await c.query("ROLLBACK");
  console.error(JSON.stringify({ ok: false, error: String(err) }, null, 2));
  process.exit(6);
} finally {
  await c.end();
}
