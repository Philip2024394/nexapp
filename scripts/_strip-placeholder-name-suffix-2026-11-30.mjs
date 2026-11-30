// scripts/_strip-placeholder-name-suffix-2026-11-30.mjs
//
// Owner directive 2026-11-30 · "remove this from all listing
// PLACEHOLDER NAME". Strips any trailing " · PLACEHOLDER NAME"
// (or variants with different whitespace / punctuation) from every
// `nex_product.name` across every business in the sandbox.
//
// Pattern targeted · regex removes a trailing separator (middle dot,
// hyphen, pipe, dash) + optional whitespace + "PLACEHOLDER NAME"
// (case-insensitive), AND the literal standalone string
// "PLACEHOLDER NAME". The trimmed name is also right-trimmed so no
// trailing whitespace is left.
//
// Transactional · one BEGIN · reports every row touched · ROLLBACK
// on any error. Idempotent · running twice is a no-op.
//
// Sandbox-only · hard refuses prod `ijvqdvsvwtwxzcqmoqit`.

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
if (!PG_URL || !PG_URL.includes("kdstoyyeygcopkogqsyv")) {
  console.error("REFUSED · SANDBOX_DATABASE_URL not sandbox");
  process.exit(2);
}
if (PG_URL.includes("ijvqdvsvwtwxzcqmoqit")) {
  console.error("REFUSED · prod ref detected");
  process.exit(3);
}

// Separator chars we might have inserted between the base name and the
// placeholder marker · middle dot (·), bullet (•), hyphen (-), dash
// (–/—), pipe (|), colon (:), plus whitespace.
const SUFFIX_RE =
  /\s*[·•\-\u2013\u2014\|:]\s*PLACEHOLDER\s+NAME\s*$/i;
const STANDALONE_RE = /^PLACEHOLDER\s+NAME\s*$/i;

function stripPlaceholder(name) {
  if (!name) return name;
  let next = name.replace(SUFFIX_RE, "");
  if (STANDALONE_RE.test(next)) next = "";
  next = next.trimEnd();
  return next;
}

const c = new pg.Client({ connectionString: PG_URL });
await c.connect();

try {
  // Find every candidate first so we can print before/after per row
  const { rows: candidates } = await c.query(
    `SELECT id, business_id, sku, name
       FROM nex_product
      WHERE name ILIKE '%PLACEHOLDER NAME%'
      ORDER BY business_id, sku`,
  );
  console.log(`[scan] ${candidates.length} rows contain "PLACEHOLDER NAME"`);
  if (candidates.length === 0) {
    console.log("[scan] nothing to do · exiting cleanly");
    await c.end();
    process.exit(0);
  }

  await c.query("BEGIN");

  let updated = 0;
  let skippedEmpty = 0;
  for (const row of candidates) {
    const stripped = stripPlaceholder(row.name);
    if (stripped === row.name) {
      console.log(`[skip] ${row.sku} · pattern matched ILIKE but regex left name unchanged · "${row.name}"`);
      continue;
    }
    if (stripped.length === 0) {
      console.log(`[skip] ${row.sku} · stripping would leave name EMPTY · keeping original "${row.name}" · OWNER TO SUPPLY REAL NAME`);
      skippedEmpty++;
      continue;
    }
    console.log(`  ${row.sku}  "${row.name}"  →  "${stripped}"`);
    await c.query(
      `UPDATE nex_product
         SET name = $2, updated_at = now()
       WHERE id = $1`,
      [row.id, stripped],
    );
    updated++;
  }

  await c.query("COMMIT");
  console.log(`\n[tx] COMMIT ok · updated=${updated} · skippedEmpty=${skippedEmpty}`);
} catch (e) {
  await c.query("ROLLBACK");
  console.error(`REFUSED · rolled back · ${e.message}`);
  process.exit(9);
} finally {
  await c.end();
}

// Readback · confirm no stragglers
const v = new pg.Client({ connectionString: PG_URL });
await v.connect();
try {
  const { rows } = await v.query(
    `SELECT sku, name FROM nex_product
      WHERE name ILIKE '%PLACEHOLDER NAME%'
      ORDER BY sku`,
  );
  if (rows.length === 0) {
    console.log(`\n[readback] no rows still contain "PLACEHOLDER NAME" — clean`);
  } else {
    console.log(`\n[readback] ${rows.length} rows still contain "PLACEHOLDER NAME":`);
    for (const r of rows) console.log(`   ${r.sku}  "${r.name}"`);
  }
} finally {
  await v.end();
}
