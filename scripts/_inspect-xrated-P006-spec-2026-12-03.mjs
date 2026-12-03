// Read-only · what does the DB say about XRTB-P006's "500 kg"?
// Sandbox-only · hard refuses prod · no credential printing.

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
if (!PG_URL || !PG_URL.includes("kdstoyyeygcopkogqsyv")) { console.error("REFUSED"); process.exit(2); }
if (PG_URL.includes("ijvqdvsvwtwxzcqmoqit")) { console.error("REFUSED prod"); process.exit(3); }

const c = new pg.Client({ connectionString: PG_URL });
await c.connect();
try {
  const r = await c.query(
    `SELECT sku, name, description, spec FROM nex_product WHERE sku = 'XRTB-P006'`,
  );
  if (!r.rows.length) { console.log("XRTB-P006 not found"); process.exit(0); }
  const row = r.rows[0];
  console.log(`SKU: ${row.sku}`);
  console.log(`Name: ${row.name}`);
  console.log(`\nDescription:\n${row.description ?? "(null)"}`);
  console.log(`\nSpec keys: ${Object.keys(row.spec ?? {}).join(", ")}`);
  console.log(`\nFull spec JSON:`);
  console.log(JSON.stringify(row.spec ?? {}, null, 2));
} finally { await c.end(); }
