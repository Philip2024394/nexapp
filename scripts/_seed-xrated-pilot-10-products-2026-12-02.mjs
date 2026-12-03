// scripts/_seed-xrated-pilot-10-products-2026-12-02.mjs
//
// Owner directive 2026-12-02 · "OWNER APPROVAL — PROCEED WITH PILOT
// STEP 2". Creates the 10 X-Rated pilot products as DRAFT records in
// the SANDBOX Supabase project only. Follows the proven seed-script
// pattern of _seed-xrated-site-clothes-hi-vis-vest-2026-12-01.mjs
// (sandbox-only guard · idempotent · evidence JSON).
//
// Owner conditions honoured:
//   1. Hard-refuse the sealed production project (ijvqdvsvwtwxzcqmoqit)
//   2. Read + validate the complete 10-product manifest before any
//      database change
//   3. Confirm business UUID + taxonomy IDs
//   4. Check existing records by (business_id, SKU) before upserting
//   5. If any SKU already exists → STOP and report · do NOT overwrite
//   6. All 10 records set to status='draft'
//   7. section_id = NULL
//   8. image_url = NULL · placeholder renders · no invented imagery
//   9. No publication · no supplier contact · no schema change
//   10. Capture returned product UUIDs + all relevant results
//   11. Post-run verify exactly 10 pilot rows with correct SKU, dept,
//       cat, price, currency, specs, draft status
//   12. Row-level failure reporting · never claim pilot succeeded if
//       any row failed
//
// After Step 2 the HQ View Listing step wires each View Listing
// control to the exact product UUID captured here.
//
// Also written into spec.__pilot (admin namespace · filtered out of
// the customer-facing page by the shared spec-sheet extractor):
//   · cycle: "2026-12-02-upload-pilot"
//   · process_test_only: true
//   · quality_approval_status: "not_approved"
//   · research_pending: [...]  (per-product list)
//   · pilot_index: 1..10
// This prevents anyone in HQ mistaking the pilot rows for
// quality-approved products.

import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import pg from "pg";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const __dirname = dirname(fileURLToPath(import.meta.url));
const REPO = resolve(__dirname, "..");
const MANIFEST_PATH = resolve(REPO, "evidence/xrated-pilot-2026-12-02/pilot-selection.json");
const EVIDENCE_DIR = resolve(REPO, "evidence/xrated-pilot-2026-12-02");

// -- 0 · env + prod guard --------------------------------------------------
function readEnv(k) {
  for (const l of readFileSync(resolve(REPO, ".env.local"), "utf8").split(/\r?\n/)) {
    const m = l.match(/^([A-Z0-9_]+)=(.*)$/);
    if (m && m[1] === k) return m[2].replace(/^"|"$/g, "");
  }
  return null;
}

const SB_URL = process.env.SANDBOX_SUPABASE_URL ?? readEnv("SANDBOX_SUPABASE_URL");
const PG_URL = process.env.SANDBOX_DATABASE_URL ?? readEnv("SANDBOX_DATABASE_URL");

if (!SB_URL || !SB_URL.includes("kdstoyyeygcopkogqsyv")) {
  console.error("REFUSED · SANDBOX_SUPABASE_URL is not the sandbox project");
  process.exit(2);
}
if (!PG_URL || !PG_URL.includes("kdstoyyeygcopkogqsyv")) {
  console.error("REFUSED · SANDBOX_DATABASE_URL is not the sandbox project");
  process.exit(3);
}
if (SB_URL.includes("ijvqdvsvwtwxzcqmoqit") || PG_URL.includes("ijvqdvsvwtwxzcqmoqit")) {
  console.error("REFUSED · sealed production project reference detected");
  process.exit(4);
}

const BIZ_ID = "22222222-2222-4222-8222-222222299902"; // X-Rated Tool Belts · sandbox

// -- 1 · load + validate manifest -----------------------------------------
console.log(`[1] load manifest ${MANIFEST_PATH}`);
const manifest = JSON.parse(readFileSync(MANIFEST_PATH, "utf8"));
if (!Array.isArray(manifest.products) || manifest.products.length !== 10) {
  console.error(`REFUSED · manifest.products length ${manifest.products?.length} · expected 10`);
  process.exit(5);
}
for (const p of manifest.products) {
  const required = ["index", "sku", "name", "price_pence_gbp", "department_id", "category_id", "tags", "spec_canonical_only"];
  for (const k of required) {
    if (p[k] === undefined || p[k] === null) {
      console.error(`REFUSED · manifest row ${p.sku ?? "?"} missing ${k}`);
      process.exit(6);
    }
  }
  if (!/^XRTB-P0\d{2}$/.test(p.sku)) {
    console.error(`REFUSED · SKU ${p.sku} does not match pilot pattern XRTB-P0NN`);
    process.exit(7);
  }
}
console.log(`    10 products validated · SKUs XRTB-P001..XRTB-P010`);

// -- descriptions (owner condition 11 requires "correct specifications")
// Each description names only what is reasonable from research · no
// fabricated certifications, test ratings, or performance claims.
const DESCRIPTIONS = {
  "XRTB-P001": [
    "Standard PTFE thread seal tape for sealing threaded pipe joints on water and gas lines.",
    "",
    "- 12mm wide · 10m length per roll",
    "- White PTFE (polytetrafluoroethylene)",
    "- General plumbing use · joint sealing",
    "",
    "Research-pending: density rating · thread-count rating · independent certifications.",
  ].join("\n"),
  "XRTB-P002": [
    "12-inch combination square for marking, measuring and checking 90° and 45° angles.",
    "",
    "- 305mm (12\") hardened steel blade with imperial and metric scales",
    "- Cast metal body with integrated spirit vial",
    "- Carpentry, metalwork and general layout",
    "",
    "Research-pending: blade hardness (HRC) · scale accuracy tolerance · manufacturer identity.",
  ].join("\n"),
  "XRTB-P003": [
    "Pack of five general-purpose microfibre cleaning cloths for site, workshop and vehicle use.",
    "",
    "- 300 × 300mm per cloth",
    "- Polyester microfibre construction",
    "- Reusable · machine-washable",
    "",
    "Research-pending: GSM fabric weight · wash-cycle rating · colourfastness.",
  ].join("\n"),
  "XRTB-P004": [
    "8-inch combination pliers with gripping jaw, side cutter and polymer grips.",
    "",
    "- 200mm length",
    "- Chrome-vanadium steel construction",
    "- Polymer grip handles",
    "",
    "Research-pending: handle insulation voltage rating · jaw hardness (HRC) · manufacturer identity. No VDE or insulated claim is made on this listing until documentation is sourced.",
  ].join("\n"),
  "XRTB-P005": [
    "Rechargeable LED head torch with adjustable headband and USB charging.",
    "",
    "- Adjustable headband fits most sizes",
    "- USB charging cable included",
    "- Hands-free site, workshop, camping and inspection use",
    "",
    "Research-pending: lumen output · battery capacity (mAh) · runtime hours · IP rating · charging time.",
  ].join("\n"),
  "XRTB-P006": [
    "Ratchet strap for securing loads on vans, trailers, pickups and rigid-body vehicles.",
    "",
    "- 25mm wide polyester webbing · 5m length",
    "- Forged steel ratchet mechanism",
    "- End hooks for anchoring",
    "",
    "Research-pending: working load limit (WLL) certification · break load test evidence · stitching count. The 500kg figure in some research listings is NOT confirmed until supplier documentation is sourced; this listing does not claim WLL until it is.",
  ].join("\n"),
  "XRTB-P007": [
    "16oz claw hammer with drop-forged head and shock-absorbing fibreglass handle.",
    "",
    "- 453g (16oz) head weight",
    "- Drop-forged steel head · heat-treated striking face",
    "- Fibreglass handle with rubber grip",
    "- Carpentry, framing, general site use",
    "",
    "Research-pending: head hardness (HRC) · handle break-resistance · manufacturer identity.",
  ].join("\n"),
  "XRTB-P008": [
    "19-piece HSS twist drill bit set for general-purpose drilling in metal, wood and plastic.",
    "",
    "- Sizes 1.0mm to 10.0mm in 0.5mm increments",
    "- High-speed steel (HSS) construction",
    "- Storage case included",
    "",
    "Research-pending: bit hardness (HRC) · surface coating · point angle. No titanium or cobalt claim is made until supplier documentation is sourced.",
  ].join("\n"),
  "XRTB-P009": [
    "32-inch aluminium spirit level with three vials for horizontal, vertical and 45° readings.",
    "",
    "- 812mm (32\") extruded aluminium body",
    "- Three vials · horizontal, vertical, 45°",
    "- Milled edge for straight-edge marking",
    "",
    "Research-pending: vial accuracy (mm/m) · milled-edge tolerance · manufacturer identity.",
  ].join("\n"),
  "XRTB-P010": [
    "Three-piece brush set for masonry, concrete and general site cleaning.",
    "",
    "- Three sizes · polypropylene bristles",
    "- Hardwood handles",
    "- Dust clearing, mortar prep, general site use",
    "",
    "Research-pending: bristle diameter · exact handle lengths · bristle density.",
  ].join("\n"),
};

// Collect per-product research_pending fields for spec.__pilot marker.
function researchPending(sku) {
  const row = manifest.products.find((p) => p.sku === sku);
  return Array.isArray(row?.research_pending) ? row.research_pending : [];
}

// -- 2 · DB connect --------------------------------------------------------
const c = new pg.Client({ connectionString: PG_URL });
await c.connect();

const runEvidence = {
  timestamp: new Date().toISOString(),
  pilot: "X-Rated 10-product listing pilot",
  owner_approval: "OWNER APPROVAL — PROCEED WITH PILOT STEP 2 (2026-12-02)",
  sandbox_project: "kdstoyyeygcopkogqsyv",
  business_id: BIZ_ID,
  manifest_path: MANIFEST_PATH,
  before_state: [],
  after_state: [],
  taxonomy_verification: null,
  business_verification: null,
  conflicts: [],
  inserts: [],
  verification: { intended: 10, verified: 0, failed: [], passed: [] },
  overall_status: "NOT_RUN",
};

try {
  // -- 3 · business UUID verification --------------------------------------
  console.log(`[3] verify business ${BIZ_ID}`);
  const bizQ = await c.query(
    "SELECT id, display_name, slug FROM nex_business WHERE id = $1",
    [BIZ_ID],
  );
  if (bizQ.rows.length !== 1) {
    runEvidence.overall_status = "ABORT_BUSINESS_NOT_FOUND";
    writeFileSync(
      resolve(EVIDENCE_DIR, `seed-run-ABORT-business-not-found-${Date.now()}.json`),
      JSON.stringify(runEvidence, null, 2),
    );
    console.error(`REFUSED · business ${BIZ_ID} not found in sandbox`);
    process.exit(8);
  }
  runEvidence.business_verification = bizQ.rows[0];
  console.log(`    OK · ${bizQ.rows[0].display_name} (slug=${bizQ.rows[0].slug})`);

  // -- 4 · taxonomy ID verification ----------------------------------------
  // The sealed taxonomy lives in code (departments.ts). mig 239 added
  // CHECK constraints against the same set of IDs. We rely on those
  // DB-level constraints to validate dept_id / cat_id at INSERT time.
  // Still enumerate what the manifest asked for for the evidence file.
  const taxonomyAsked = new Set();
  for (const p of manifest.products) {
    taxonomyAsked.add(`${p.department_id}::${p.category_id}`);
  }
  runEvidence.taxonomy_verification = {
    distinct_pairs_requested: Array.from(taxonomyAsked).sort(),
    method: "DB CHECK constraint from mig 239 validates at INSERT",
  };
  console.log(`[4] taxonomy pairs requested: ${taxonomyAsked.size}`);
  for (const pair of taxonomyAsked) console.log(`    - ${pair}`);

  // -- 5 · pre-flight · check for existing SKUs ----------------------------
  const SKUS = manifest.products.map((p) => p.sku);
  console.log(`[5] pre-flight · look up ${SKUS.length} pilot SKUs`);
  const preQ = await c.query(
    `SELECT sku, id, name, status, section_id, image_url, price_pence,
            department_id, category_id, created_at
       FROM nex_product
      WHERE business_id = $1 AND sku = ANY($2::text[])`,
    [BIZ_ID, SKUS],
  );
  runEvidence.before_state = preQ.rows;
  if (preQ.rows.length > 0) {
    // Owner condition 5: STOP and REPORT · do not silently overwrite.
    runEvidence.conflicts = preQ.rows;
    runEvidence.overall_status = "ABORT_SKU_CONFLICT";
    const outPath = resolve(EVIDENCE_DIR, `seed-run-ABORT-sku-conflict-${Date.now()}.json`);
    writeFileSync(outPath, JSON.stringify(runEvidence, null, 2));
    console.error(`REFUSED · ${preQ.rows.length} pilot SKU(s) already exist in sandbox:`);
    for (const r of preQ.rows) console.error(`    - ${r.sku} (id=${r.id}, status=${r.status})`);
    console.error(`    Evidence: ${outPath}`);
    console.error(`    No records were created or modified.`);
    process.exit(9);
  }
  console.log(`    OK · no existing pilot SKUs found · safe to insert 10 new rows`);

  // -- 6 · transactional insert of 10 DRAFT rows ---------------------------
  console.log(`[6] BEGIN · insert 10 pilot DRAFT rows`);
  await c.query("BEGIN");

  for (const p of manifest.products) {
    const specPayload = {
      // Canonical keys (migration 075)
      ...(p.spec_canonical_only?.materials ? { materials: p.spec_canonical_only.materials } : {}),
      ...(p.spec_canonical_only?.dimensions ? { dimensions: p.spec_canonical_only.dimensions } : {}),
      ...(p.spec_canonical_only?.weight ? { weight: p.spec_canonical_only.weight } : {}),
      ...(p.spec_canonical_only?.included ? { included: p.spec_canonical_only.included } : {}),
      // Admin namespace (filtered by shared spec-sheet extractor) ·
      // records the pilot provenance so no one mistakes a pilot row
      // for a quality-approved product.
      __pilot: {
        cycle: "2026-12-02-upload-pilot",
        process_test_only: true,
        quality_approval_status: "not_approved",
        research_pending: researchPending(p.sku),
        pilot_index: p.index,
        sealed_by: "owner approval 2026-12-02",
        supplier_evidence_ref: p.supplier_evidence_ref ?? null,
        trademark_avoidance_note: p.trademark_avoidance_note ?? null,
        compliance_note: p.compliance_note ?? null,
      },
    };

    try {
      const { rows } = await c.query(
        `INSERT INTO nex_product (
           business_id, name, description, price_pence, currency, status,
           image_url, stock_status, sku, department_id, category_id, section_id,
           tags, spec
         ) VALUES (
           $1, $2, $3, $4, $5, 'draft',
           NULL, $6, $7, $8, $9, NULL,
           $10::text[], $11::jsonb
         )
         RETURNING id, sku, name, status, section_id, image_url, price_pence,
                   currency, department_id, category_id, tags, stock_status,
                   spec -> '__pilot' AS pilot_marker,
                   created_at`,
        [
          BIZ_ID,
          p.name,
          DESCRIPTIONS[p.sku],
          p.price_pence_gbp,
          "GBP",
          p.stock_status,
          p.sku,
          p.department_id,
          p.category_id,
          p.tags,
          JSON.stringify(specPayload),
        ],
      );
      runEvidence.inserts.push({ sku: p.sku, status: "INSERTED", row: rows[0] });
      console.log(`    ✓ ${p.sku} · id=${rows[0].id} · £${(rows[0].price_pence/100).toFixed(2)}`);
    } catch (err) {
      runEvidence.inserts.push({
        sku: p.sku,
        status: "INSERT_FAILED",
        error: { message: err.message, code: err.code, detail: err.detail },
      });
      console.error(`    ✗ ${p.sku} · ${err.message}`);
      throw err; // triggers ROLLBACK
    }
  }

  await c.query("COMMIT");
  console.log(`[6] COMMIT · 10 rows inserted transactionally`);

  // -- 7 · post-verify ------------------------------------------------------
  console.log(`[7] post-verify · re-read all 10 by SKU`);
  const verifyQ = await c.query(
    `SELECT sku, id, name, status, section_id, image_url, price_pence,
            currency, department_id, category_id, stock_status, tags,
            spec ? '__pilot' AS has_pilot_marker,
            spec -> '__pilot' ->> 'process_test_only' AS pilot_flag,
            spec -> '__pilot' ->> 'quality_approval_status' AS quality_flag,
            created_at
       FROM nex_product
      WHERE business_id = $1 AND sku = ANY($2::text[])
      ORDER BY sku`,
    [BIZ_ID, SKUS],
  );
  runEvidence.after_state = verifyQ.rows;

  for (const row of verifyQ.rows) {
    const expected = manifest.products.find((p) => p.sku === row.sku);
    const checks = {
      status_is_draft:          row.status === "draft",
      section_id_is_null:       row.section_id === null,
      image_url_is_null:        row.image_url === null,
      currency_is_GBP:          row.currency === "GBP",
      price_matches_manifest:   Number(row.price_pence) === expected.price_pence_gbp,
      department_matches:       row.department_id === expected.department_id,
      category_matches:         row.category_id   === expected.category_id,
      has_pilot_marker:         row.has_pilot_marker === true,
      pilot_flag_true:          row.pilot_flag === "true",
      quality_not_approved:     row.quality_flag === "not_approved",
    };
    const allPass = Object.values(checks).every(Boolean);
    const entry = { sku: row.sku, id: row.id, checks, allPass };
    if (allPass) runEvidence.verification.passed.push(entry);
    else         runEvidence.verification.failed.push(entry);
  }
  runEvidence.verification.verified = runEvidence.verification.passed.length;

  if (runEvidence.verification.failed.length === 0 && runEvidence.verification.verified === 10) {
    runEvidence.overall_status = "PASS_ALL_10";
    console.log(`[7] PASS · 10/10 rows verified`);
  } else {
    runEvidence.overall_status = "FAIL_PARTIAL";
    console.error(`[7] FAIL · ${runEvidence.verification.verified}/10 verified · ${runEvidence.verification.failed.length} failed row(s)`);
    for (const f of runEvidence.verification.failed) {
      console.error(`    ✗ ${f.sku} failed checks: ${Object.entries(f.checks).filter(([,v])=>!v).map(([k])=>k).join(", ")}`);
    }
  }
} catch (err) {
  try { await c.query("ROLLBACK"); } catch {}
  runEvidence.overall_status = "ABORT_TRANSACTION_ROLLED_BACK";
  runEvidence.error = { message: err.message, code: err.code, detail: err.detail };
  console.error(`ABORTED · transaction rolled back · ${err.message}`);
} finally {
  await c.end();
}

// -- 8 · write evidence ----------------------------------------------------
mkdirSync(EVIDENCE_DIR, { recursive: true });
const ts = new Date().toISOString().replace(/[:.]/g, "-");
const evidencePath = resolve(EVIDENCE_DIR, `seed-run-${ts}-${runEvidence.overall_status}.json`);
writeFileSync(evidencePath, JSON.stringify(runEvidence, null, 2));
console.log(`\nEvidence: ${evidencePath}`);
console.log(`Overall:  ${runEvidence.overall_status}`);

if (runEvidence.overall_status !== "PASS_ALL_10") process.exit(1);
