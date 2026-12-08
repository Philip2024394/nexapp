// scripts/import-plastering-register-2026-12-08.mjs
//
// Owner directive 2026-12-08 · global plastering industry contact register.
// Follows the scaffolders 2026-12-05 pattern (CLAUDE.md § 8.b sandbox-only,
// all rows land marketing_eligibility='not_eligible_pending_review').
//
// Input: every CSV under tmp/email-import/plastering/ with header
//        email,country,jurisdiction,segment,source_url
// Output: upserts into nex_contact_register + appends sightings to
//         nex_contact_research_source, logs run in nex_email_import.
//
// Idempotent on both tables (functional unique index on lower(email);
// unique on (contact_register_id, source_label, COALESCE(source_url,''))).
//
// Credential doctrine 2026-12-03: project-ref decomposed via new URL(dsn);
// hostname + ref match is required. Never prints the DSN.

import fs from 'node:fs';
import path from 'node:path';
import pg from 'pg';

const envRaw = fs.readFileSync('.env.local', 'utf8');
const vars = {};
for (const line of envRaw.split(/\r?\n/)) {
  const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
  if (m) vars[m[1]] = m[2].replace(/^"|"$/g, '');
}
const SANDBOX_REF = 'kdstoyyeygcopkogqsyv';
const PROD_REF    = 'ijvqdvsvwtwxzcqmoqit';
const dsn = vars.NEX_POSTGRES_URL || vars.DATABASE_URL;
if (!dsn) { console.error('NO_DSN'); process.exit(2); }
const u = new URL(dsn);
const unameParts = (u.username || '').split('.');
const projectRef = unameParts[1] || (u.hostname.endsWith('.supabase.co') ? u.hostname.split('.')[0] : null);
console.log(JSON.stringify({ host: u.hostname, pathname: u.pathname, projectRef_matches_sandbox: projectRef === SANDBOX_REF }));
if (projectRef !== SANDBOX_REF) { console.error('IDENTITY_MISMATCH_STOP'); process.exit(10); }
if (projectRef === PROD_REF)    { console.error('PROD_DETECTED_STOP');    process.exit(11); }

const EMAIL_SHAPE = /^[a-z0-9._%+\-]+@[a-z0-9.\-]+\.[a-z]{2,}$/i;
const COLLECTION_DATE = '2026-12-08';
const BATCH = 200;
const SRC_DIR = path.resolve('tmp/email-import/plastering');

// ── 1 · read every CSV in SRC_DIR ────────────────────────────────────────
const files = fs.readdirSync(SRC_DIR).filter(f => f.endsWith('.csv'));
if (files.length === 0) { console.error('NO_CSVS_IN_PLASTERING'); process.exit(3); }

/** @type {{email:string,country:string|null,jurisdiction:string|null,segment:string,source_url:string|null,source_label:string,source_file:string}[]} */
const rows = [];
for (const f of files) {
  const abs = path.join(SRC_DIR, f);
  const txt = fs.readFileSync(abs, 'utf8');
  const lines = txt.split(/\r?\n/).filter(l => l.trim().length > 0);
  if (lines.length < 2) continue;
  const header = lines[0].toLowerCase().split(',').map(h => h.trim());
  const col = (name) => header.indexOf(name);
  const iEmail = col('email');
  const iCountry = col('country');
  const iJur = col('jurisdiction');
  const iSeg = col('segment');
  const iUrl = col('source_url');
  if (iEmail < 0) {
    console.error(`[skip] ${f} missing email column; header=${header.join(',')}`);
    continue;
  }
  const sourceLabelBase = `plastering-${f.replace(/\.csv$/, '')}-2026-12-08.v1`;
  for (let i = 1; i < lines.length; i++) {
    // naive CSV split — agents are instructed to avoid commas in fields
    const parts = lines[i].split(',').map(p => p.trim());
    const email = (parts[iEmail] || '').toLowerCase();
    if (!EMAIL_SHAPE.test(email)) continue;
    const country = iCountry >= 0 ? (parts[iCountry] || null) : null;
    const jurisdiction = iJur >= 0 ? (parts[iJur] || null) : null;
    const segment = iSeg >= 0 ? (parts[iSeg] || 'plastering') : 'plastering';
    const source_url = iUrl >= 0 ? (parts[iUrl] || null) : null;
    rows.push({
      email,
      country: country && country.length > 0 ? country : null,
      jurisdiction: jurisdiction && jurisdiction.length > 0 ? jurisdiction.toUpperCase().slice(0, 3) : null,
      segment: segment || 'plastering',
      source_url,
      source_label: sourceLabelBase,
      source_file: `tmp/email-import/plastering/${f}`,
    });
  }
}
console.log(`[plastering] files=${files.length} valid_rows=${rows.length}`);

// Dedup within this batch by (email, source_label) — same email in two
// files still counts as two sightings but only one register row.
const seenPair = new Set();
const dedupRows = [];
for (const r of rows) {
  const k = `${r.email}\u0001${r.source_label}`;
  if (seenPair.has(k)) continue;
  seenPair.add(k);
  dedupRows.push(r);
}
console.log(`[plastering] dedup_rows=${dedupRows.length}`);

// ── 2 · connect ──────────────────────────────────────────────────────────
const client = new pg.Client({
  connectionString: dsn,
  ssl: { rejectUnauthorized: false },
  keepAlive: true,
  statement_timeout: 120_000,
});
await client.connect();

const SEGMENT_TO_INDUSTRY = {
  plasterer: 'plasterer',
  renderer: 'rendering_contractor',
  stucco: 'stucco_contractor',
  supplier: 'plastering_trade_supplier',
  training: 'plastering_training_school',
  association: 'plastering_trade_association',
  plastering: 'plasterer',
};

// group rows by source_label so each source file gets its own import run
const byLabel = new Map();
for (const r of dedupRows) {
  if (!byLabel.has(r.source_label)) byLabel.set(r.source_label, []);
  byLabel.get(r.source_label).push(r);
}

let grandInserted = 0, grandUpdated = 0, grandNewSightings = 0, grandDupSightings = 0;
const t0 = Date.now();

try {
  for (const [sourceLabel, groupRows] of byLabel) {
    const sourceFile = groupRows[0].source_file;
    const importRow = await client.query(
      `INSERT INTO nex_email_import (source_label, source_file, source_description, rows_submitted, status, imported_by)
       VALUES ($1, $2, $3, $4, 'running', 'claude-code autonomous directive 2026-12-08 · plastering')
       RETURNING id`,
      [sourceLabel, sourceFile, 'Global plastering industry contact register, 2026-12-08 owner directive', groupRows.length],
    );
    const importId = importRow.rows[0].id;

    let inserted = 0, updated = 0, newSightings = 0, dupSightings = 0;

    for (let b = 0; b < groupRows.length; b += BATCH) {
      const chunk = groupRows.slice(b, b + BATCH);

      // ── UPSERT into nex_contact_register ──────────────────────────────
      const upsertValues = [];
      const upsertParams = [];
      let p = 1;
      for (const r of chunk) {
        upsertValues.push(`($${p++}, $${p++}, $${p++}, $${p++}, $${p++}, $${p++}, $${p++}, $${p++}, $${p++}, $${p++}, $${p++}::date, $${p++}::date)`);
        upsertParams.push(
          r.email,
          r.country,
          r.country ? r.country.toLowerCase() : null,
          r.jurisdiction,
          'corporate_general',
          SEGMENT_TO_INDUSTRY[r.segment] || 'plasterer',
          'info',
          'potentially_permissible_b2b_review_required',
          'shape_only_no_delivery_check',
          null,
          COLLECTION_DATE,
          COLLECTION_DATE,
        );
      }
      const upRes = await client.query(`
        INSERT INTO nex_contact_register (
          email, country, country_normalised, jurisdiction,
          contact_type, industry_category, email_type,
          marketing_compliance_status, verification_status,
          consent_or_permission_evidence,
          first_seen_at, last_seen_at
        ) VALUES ${upsertValues.join(', ')}
        ON CONFLICT ((lower(email))) DO UPDATE SET
          last_seen_at = GREATEST(nex_contact_register.last_seen_at, EXCLUDED.last_seen_at),
          seen_count   = nex_contact_register.seen_count + 1,
          updated_at   = now(),
          country            = COALESCE(nex_contact_register.country,            EXCLUDED.country),
          country_normalised = COALESCE(nex_contact_register.country_normalised, EXCLUDED.country_normalised),
          jurisdiction       = COALESCE(nex_contact_register.jurisdiction,       EXCLUDED.jurisdiction),
          contact_type       = COALESCE(nex_contact_register.contact_type,       EXCLUDED.contact_type),
          industry_category  = COALESCE(nex_contact_register.industry_category,  EXCLUDED.industry_category),
          email_type         = COALESCE(nex_contact_register.email_type,         EXCLUDED.email_type)
        RETURNING id, email, (xmax = 0) AS inserted
      `, upsertParams);
      const emailToId = new Map();
      for (const row of upRes.rows) {
        emailToId.set(row.email.toLowerCase(), row.id);
        if (row.inserted) inserted++; else updated++;
      }

      // ── INSERT into nex_contact_research_source ───────────────────────
      const sightingValues = [];
      const sightingParams = [];
      let q = 1;
      for (const r of chunk) {
        const contactId = emailToId.get(r.email);
        if (!contactId) continue;
        sightingValues.push(`($${q++}, $${q++}, $${q++}, $${q++}, $${q++}, $${q++}::date, $${q++}, $${q++}, $${q++}, $${q++}, $${q++})`);
        sightingParams.push(
          contactId,
          importId,
          sourceLabel,
          sourceFile,
          `plastering_${r.segment}_research_2026_12_08`,
          COLLECTION_DATE,
          r.jurisdiction,
          SEGMENT_TO_INDUSTRY[r.segment] || 'plasterer',
          'corporate_general',
          'potentially_permissible_b2b_review_required',
          r.source_url,
        );
      }
      const sRes = await client.query(`
        INSERT INTO nex_contact_research_source (
          contact_register_id, import_id, source_label, source_file,
          source_type, collection_date,
          research_jurisdiction, industry_category_at_source, contact_type_at_source,
          marketing_compliance_status_at_source, source_url
        ) VALUES ${sightingValues.join(', ')}
        ON CONFLICT (contact_register_id, source_label, COALESCE(source_url, ''))
        DO NOTHING
        RETURNING id
      `, sightingParams);
      newSightings += sRes.rowCount;
      dupSightings += (chunk.length - sRes.rowCount);
    }

    await client.query(
      `UPDATE nex_email_import
         SET completed_at = now(), status = 'completed',
             rows_inserted = $2, rows_updated = $3,
             rows_skipped_duplicate = $4, rows_skipped_invalid = $5,
             rows_suppressed_hit = 0
       WHERE id = $1`,
      [importId, inserted, updated, dupSightings, 0],
    );

    grandInserted += inserted;
    grandUpdated  += updated;
    grandNewSightings += newSightings;
    grandDupSightings += dupSightings;
    const secs = ((Date.now() - t0) / 1000).toFixed(1);
    console.log(`[${sourceLabel}] inserted=${inserted} updated=${updated} new_sightings=${newSightings} dup_sightings=${dupSightings} · ${secs}s`);
  }
  console.log('[plastering] GRAND', { grandInserted, grandUpdated, grandNewSightings, grandDupSightings });
} catch (e) {
  console.error('FATAL:', e.code, (e.message || '').split('\n').slice(0, 5).join(' | '));
  process.exit(20);
} finally {
  await client.end();
}
