// scripts/sync-xrated-cycle9-research-to-sandbox.mjs
//
// Owner directive 2026-12-02 · Option B BUILD scope.
//
// Idempotent SANDBOX-ONLY sync of the five Cycle-9 X-Rated SKUs'
// CompetitorResearch JSONB into `nex_product.spec.__competitor_research`
// so the HQ admin product-card shows the researched data.
//
// Source of truth: the five emitted JSON files produced by
// `tests/e2e-hq-catalogue-c6/discovery/rank-and-emit.mjs`:
//
//   tests/e2e-hq-catalogue-c6/discovery/emitted/XRTB-P00{1,3,5,6,7}.competitor-research.json
//
// Each emitted file is shaped `{ sku, name, spec }`. The sync reads the
// current product row's `spec`, overlays the emitted `spec` keys
// (preserving any other spec keys the admin has edited elsewhere), and
// writes the merged object back via the service-role Supabase client.
//
// HARD REFUSALS (same pattern as scripts/seed-x-rated-utility-duffel-s-2026-11-28.mjs):
//   · prod ref `ijvqdvsvwtwxzcqmoqit` detected in env       → exit 2
//   · sandbox ref `kdstoyyeygcopkogqsyv` not detected       → exit 3
//   · any emitted JSON file missing                          → exit 4
//   · any target SKU not present in sandbox nex_product      → exit 5
//   · `spec` not an object after parse                       → exit 6
//
// Dry-run by default — pass `--apply` to actually write. Dry-run prints
// the per-SKU diff summary (channels touched, measurement status,
// pack-offer counts) so the operator can eyeball before committing.
//
// Writes `evidence/xrated-cycle9/sync-run-{timestamp}.json` with the
// per-SKU result (ok / skipped-no-change / updated).

import pg from "pg";
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const __dirname = dirname(fileURLToPath(import.meta.url));
const REPO = resolve(__dirname, "..");

// ─── Load .env.local ────────────────────────────────────────────────
const env = (() => {
  const t = readFileSync(resolve(REPO, ".env.local"), "utf8");
  const out = {};
  for (const line of t.split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (!m) continue;
    let v = m[2].trim();
    if (
      (v.startsWith('"') && v.endsWith('"')) ||
      (v.startsWith("'") && v.endsWith("'"))
    ) {
      v = v.slice(1, -1);
    }
    out[m[1]] = v;
  }
  return out;
})();

const dbUrl = env.DATABASE_URL;
if (!dbUrl) {
  console.error("REFUSED · missing DATABASE_URL in .env.local");
  process.exit(1);
}
if (/ijvqdvsvwtwxzcqmoqit/.test(dbUrl)) {
  console.error("REFUSED · prod ref ijvqdvsvwtwxzcqmoqit detected in env");
  process.exit(2);
}
if (!/kdstoyyeygcopkogqsyv/.test(dbUrl)) {
  console.error("REFUSED · expected sandbox ref kdstoyyeygcopkogqsyv in env");
  process.exit(3);
}

const APPLY = process.argv.includes("--apply");
const SKUS = ["XRTB-P001", "XRTB-P003", "XRTB-P005", "XRTB-P006", "XRTB-P007"];
const EMITTED_DIR = resolve(
  REPO,
  "tests/e2e-hq-catalogue-c6/discovery/emitted",
);

// Load all five emitted JSON files first; abort on any missing.
const emitted = {};
for (const sku of SKUS) {
  const file = resolve(EMITTED_DIR, `${sku}.competitor-research.json`);
  if (!existsSync(file)) {
    console.error(`REFUSED · emitted file missing: ${file}`);
    process.exit(4);
  }
  emitted[sku] = JSON.parse(readFileSync(file, "utf8"));
}

function summariseResearch(spec) {
  const r = spec && spec.__competitor_research;
  if (!r || typeof r !== "object") {
    return { status: "no-research-blob" };
  }
  const channels = ["amazon", "ebay", "shopee_mall", "tokopedia"];
  const perChannel = {};
  for (const ch of channels) {
    const c = r[ch];
    if (!c || typeof c !== "object") {
      perChannel[ch] = { price: null, packs: 0, candidates: 0 };
      continue;
    }
    perChannel[ch] = {
      price: c.price_pence ?? null,
      packs: Array.isArray(c.pack_offers) ? c.pack_offers.length : 0,
      candidates: Array.isArray(c.candidates) ? c.candidates.length : 0,
    };
  }
  return {
    status: "present",
    measurementStatus: r.measurement_status ?? null,
    derivedPresent: r.derived_measurements !== null && r.derived_measurements !== undefined,
    perChannel,
  };
}

const client = new pg.Client({ connectionString: dbUrl });
await client.connect();

const runStarted = new Date().toISOString();
const report = {
  run_started_at: runStarted,
  mode: APPLY ? "apply" : "dry-run",
  env: { db_host: dbUrl.split("@")[1]?.split("/")[0] ?? "redacted" },
  per_sku: {},
};

try {
  for (const sku of SKUS) {
    const envelope = emitted[sku];
    const incomingSpec = envelope.spec;
    if (!incomingSpec || typeof incomingSpec !== "object") {
      console.error(`REFUSED · ${sku} emitted spec is not an object`);
      process.exit(6);
    }
    const sel = await client.query(
      "SELECT id, spec FROM nex_product WHERE sku = $1 LIMIT 1",
      [sku],
    );
    if (sel.rowCount === 0) {
      console.error(`REFUSED · ${sku} not found in sandbox nex_product`);
      process.exit(5);
    }
    const row = sel.rows[0];
    const currentSpec =
      row.spec && typeof row.spec === "object" ? row.spec : {};
    // Merge: incoming spec keys overlay, other keys preserved.
    const mergedSpec = { ...currentSpec, ...incomingSpec };
    const before = summariseResearch(currentSpec);
    const after = summariseResearch(mergedSpec);
    const unchanged =
      JSON.stringify(currentSpec.__competitor_research ?? null) ===
      JSON.stringify(mergedSpec.__competitor_research ?? null);

    report.per_sku[sku] = {
      product_id: row.id,
      name: envelope.name,
      before,
      after,
      action: unchanged ? "skipped-no-change" : APPLY ? "updated" : "would-update",
    };

    if (unchanged) {
      console.log(`[${sku}] no change`);
      continue;
    }
    if (!APPLY) {
      console.log(
        `[${sku}] WOULD UPDATE · status=${after.measurementStatus} · derived=${after.derivedPresent} · packs=${JSON.stringify(after.perChannel && Object.fromEntries(Object.entries(after.perChannel).map(([k, v]) => [k, v.packs])))}`,
      );
      continue;
    }
    const upd = await client.query(
      "UPDATE nex_product SET spec = $1 WHERE id = $2",
      [mergedSpec, row.id],
    );
    console.log(
      `[${sku}] UPDATED · rows=${upd.rowCount} · status=${after.measurementStatus}`,
    );
  }
} finally {
  await client.end();
}

// Evidence.
const evidenceDir = resolve(REPO, "evidence", "xrated-cycle9");
if (!existsSync(evidenceDir)) mkdirSync(evidenceDir, { recursive: true });
const evidenceFile = resolve(
  evidenceDir,
  `sync-run-${runStarted.replace(/[:.]/g, "-")}.json`,
);
writeFileSync(evidenceFile, JSON.stringify(report, null, 2));
console.log(`\nEvidence: ${evidenceFile}`);
console.log(
  `Mode: ${APPLY ? "APPLY (written)" : "DRY-RUN (pass --apply to write)"}`,
);
