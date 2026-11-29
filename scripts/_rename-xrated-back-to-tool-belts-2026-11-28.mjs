// Revert business display_name to "X-Rated Tool Belts" per owner
// correction 2026-11-28. Keeps the xratedtrades owner handle, keeps
// the slug `x-rated-tool-belts`, keeps all 18 products attached, keeps
// account `is_mock_persona=true`. Sandbox-only · refuses prod.
import { readFileSync } from "node:fs";
import pg from "pg";
function readEnv(k) {
  for (const l of readFileSync(".env.local", "utf8").split(/\r?\n/)) {
    const m = l.match(/^([A-Z0-9_]+)=(.*)$/);
    if (m && m[1] === k) return m[2];
  }
  return null;
}
const url = process.env.SANDBOX_DATABASE_URL ?? readEnv("SANDBOX_DATABASE_URL");
if (!url || !url.includes("kdstoyyeygcopkogqsyv")) { console.error("not sandbox · refuse"); process.exit(2); }
if (url.includes("ijvqdvsvwtwxzcqmoqit")) { console.error("prod · refuse"); process.exit(3); }

const BUSINESS_ID = "22222222-2222-4222-8222-222222299902";
const XRT_ACCOUNT_ID = "88888888-8888-4888-8888-888888888888";
const FINAL_NAME = "X-Rated Tool Belts";

const c = new pg.Client({ connectionString: url });
await c.connect();
try {
  await c.query(
    "UPDATE nex_business SET display_name = $2, updated_at = now() WHERE id = $1",
    [BUSINESS_ID, FINAL_NAME],
  );
  await c.query(
    "UPDATE nex_account SET display_name = $2 WHERE id = $1",
    [XRT_ACCOUNT_ID, FINAL_NAME],
  );
  const b = await c.query("SELECT display_name, slug, owner_account_id FROM nex_business WHERE id = $1", [BUSINESS_ID]);
  const a = await c.query("SELECT nex_handle, chosen_handle, display_name FROM nex_account WHERE id = $1", [XRT_ACCOUNT_ID]);
  const p = await c.query("SELECT count(*)::int AS n FROM nex_product WHERE business_id = $1", [BUSINESS_ID]);
  console.log("business:", b.rows[0]);
  console.log("account :", a.rows[0]);
  console.log("products:", p.rows[0].n);
  if (b.rows[0].display_name !== FINAL_NAME) throw new Error("business name not updated");
  if (a.rows[0].display_name !== FINAL_NAME) throw new Error("account name not updated");
  if (b.rows[0].owner_account_id !== XRT_ACCOUNT_ID) throw new Error("owner wrong");
  if (p.rows[0].n < 18) throw new Error("product count regressed");
  console.log("OK");
} finally {
  await c.end();
}
