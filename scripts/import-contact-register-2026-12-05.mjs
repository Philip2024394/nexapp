// Import the two 2026-12-05 research registers into the sandbox
// nex_contact_register + nex_contact_research_source tables.
//
// Owner directive 2026-12-05 · AUTONOMOUS COMPLETION DIRECTIVE
// Target: sandbox Supabase kdstoyyeygcopkogqsyv (identity-preflighted)
// Production: SEALED (never touched)
//
// Sources:
//   1. tmp/email-research/international-scaffolding-emails-deduplicated.csv  (1,267)
//   2. tmp/email-import/uk-scaffolders-london-2026-12-05.unique.v2.csv       (8,602)
//
// Behaviour:
//   - Starts a nex_email_import row per source
//   - Per email row:
//       - validate against shape regex (mirrors migration 036/375 CHECK)
//       - UPSERT into nex_contact_register (lower(email) conflict target)
//           new: insert with all captured fields + defaults
//           existing: bump last_seen_at + seen_count + updated_at
//       - INSERT into nex_contact_research_source
//           unique on (contact_register_id, source_label, COALESCE(source_url,''))
//           ON CONFLICT DO NOTHING -> idempotent reruns
//   - Finalises import row with status + counts
//
// Compliance:
//   - marketing_eligibility defaults to 'not_eligible_pending_review' (migration-level default)
//   - marketing_compliance_status defaults to 'consent_required' unless row-level value is one of the allowed enum members
//   - suppression untouched by this script (manual admin action)
//
// Credential doctrine 2026-12-03: full DSN never printed; only hostname/pathname + project-ref match.

import fs from 'node:fs';
import pg from 'pg';

/* env + identity preflight */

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

/* CSV helpers */

const EMAIL_SHAPE = /^[a-z0-9._%+\-]+@[a-z0-9.\-]+\.[a-z]{2,}$/i;
const ALLOWED_COMPLIANCE = new Set([
  'consent_required',
  'potentially_permissible_b2b_review_required',
  'documented_consent',
  'uncertain',
  'suppressed',
]);

function parseCsv(text) {
  const rows = [];
  let row = [];
  let cell = '';
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQuotes) {
      if (c === '"') {
        if (text[i + 1] === '"') { cell += '"'; i++; }
        else { inQuotes = false; }
      } else { cell += c; }
    } else {
      if (c === '"')      { inQuotes = true; }
      else if (c === ',') { row.push(cell); cell = ''; }
      else if (c === '\n'){ row.push(cell); rows.push(row); row = []; cell = ''; }
      else if (c === '\r'){ /* skip */ }
      else                { cell += c; }
    }
  }
  if (cell.length || row.length) { row.push(cell); rows.push(row); }
  return rows.filter(r => r.length && !(r.length === 1 && r[0] === ''));
}

function csvToObjects(text) {
  const rows = parseCsv(text);
  const header = rows[0];
  return rows.slice(1).map(r => {
    const o = {};
    for (let i = 0; i < header.length; i++) o[header[i]] = r[i] ?? '';
    return o;
  });
}

function nonEmpty(v) { return v !== undefined && v !== null && String(v).trim() !== ''; }
function normCompliance(v) {
  if (!nonEmpty(v)) return 'consent_required';
  return ALLOWED_COMPLIANCE.has(v) ? v : 'consent_required';
}
function parseDate(v) {
  if (!nonEmpty(v)) return null;
  const m = String(v).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  return v;
}

/* row normalisation */

function normaliseIntlRow(r) {
  const email = (r.email || '').trim().toLowerCase();
  if (!email || !EMAIL_SHAPE.test(email)) return { invalid: true, email };
  return {
    email,
    country:            r.country || null,
    country_normalised: r.country ? r.country.trim().toLowerCase() : null,
    jurisdiction:       (r.jurisdiction || '').trim() || null,
    region:             r.region || null,
    company_name:       r.company_name || null,
    website:            r.website || null,
    contact_type:       r.contact_type || null,
    industry_category:  r.industry_category || null,
    email_type:         r.email_type || null,
    marketing_compliance_status: normCompliance(r.marketing_compliance_status),
    consent_or_permission_evidence: r.consent_or_permission_evidence || null,
    verification_status: r.verification_status || null,
    duplicate_group:    r.duplicate_group || null,
    sighting_source_url: r.source_url || null,
    sighting_source_type: r.source_type || null,
    sighting_evidence_snippet: r.evidence_snippet || null,
    sighting_collection_date: parseDate(r.collection_date) || '2026-12-05',
  };
}

function normaliseUkRow(email) {
  const e = (email || '').trim().toLowerCase();
  if (!e || !EMAIL_SHAPE.test(e)) return { invalid: true, email: e };
  return {
    email: e,
    country: 'United Kingdom',
    country_normalised: 'united kingdom',
    jurisdiction: 'GB',
    region: null,
    company_name: null,
    website: null,
    contact_type: 'corporate_general',
    industry_category: 'scaffolding_contractor',
    email_type: 'info',
    marketing_compliance_status: 'potentially_permissible_b2b_review_required',
    consent_or_permission_evidence: null,
    verification_status: 'shape_only_no_delivery_check',
    duplicate_group: null,
    sighting_source_url: null,
    sighting_source_type: 'uk_scaffolders_london_research_2026_12_05',
    sighting_evidence_snippet: null,
    sighting_collection_date: '2026-12-05',
  };
}

/* pg + per-batch runner */

const client = new pg.Client({ connectionString: dsn, ssl: { rejectUnauthorized: false } });
await client.connect();

const UPSERT_REGISTER = `
INSERT INTO nex_contact_register (
  email, country, country_normalised, jurisdiction, region,
  company_name, website,
  contact_type, industry_category, email_type,
  marketing_compliance_status, consent_or_permission_evidence,
  verification_status, duplicate_group,
  first_seen_at, last_seen_at, seen_count
) VALUES (
  $1, $2, $3, $4, $5,
  $6, $7,
  $8, $9, $10,
  $11, $12,
  $13, $14,
  $15::date, $15::date, 1
)
ON CONFLICT ((lower(email))) DO UPDATE SET
  last_seen_at = GREATEST(nex_contact_register.last_seen_at, EXCLUDED.last_seen_at),
  seen_count   = nex_contact_register.seen_count + 1,
  updated_at   = now(),
  country            = COALESCE(nex_contact_register.country,            EXCLUDED.country),
  country_normalised = COALESCE(nex_contact_register.country_normalised, EXCLUDED.country_normalised),
  jurisdiction       = COALESCE(nex_contact_register.jurisdiction,       EXCLUDED.jurisdiction),
  region             = COALESCE(nex_contact_register.region,             EXCLUDED.region),
  company_name       = COALESCE(nex_contact_register.company_name,       EXCLUDED.company_name),
  website            = COALESCE(nex_contact_register.website,            EXCLUDED.website),
  contact_type       = COALESCE(nex_contact_register.contact_type,       EXCLUDED.contact_type),
  industry_category  = COALESCE(nex_contact_register.industry_category,  EXCLUDED.industry_category),
  email_type         = COALESCE(nex_contact_register.email_type,         EXCLUDED.email_type)
RETURNING id, (xmax = 0) AS inserted
`;

const INSERT_SIGHTING = `
INSERT INTO nex_contact_research_source (
  contact_register_id, import_id, source_label, source_file,
  source_url, source_type, evidence_snippet, collection_date,
  research_jurisdiction, industry_category_at_source, contact_type_at_source,
  marketing_compliance_status_at_source, consent_or_permission_evidence_at_source
) VALUES (
  $1, $2, $3, $4,
  $5, $6, $7, $8::date,
  $9, $10, $11,
  $12, $13
)
ON CONFLICT (contact_register_id, source_label, COALESCE(source_url, ''))
DO NOTHING
RETURNING id
`;

async function startImportRun(sourceLabel, sourceFile, description, submittedCount) {
  const r = await client.query(
    `INSERT INTO nex_email_import (source_label, source_file, source_description, rows_submitted, status, imported_by)
     VALUES ($1, $2, $3, $4, 'running', 'claude-code autonomous directive 2026-12-05')
     RETURNING id`,
    [sourceLabel, sourceFile, description, submittedCount],
  );
  return r.rows[0].id;
}

async function finishImportRun(id, patch) {
  await client.query(
    `UPDATE nex_email_import
       SET completed_at = now(),
           status = $2,
           rows_inserted = $3,
           rows_updated = $4,
           rows_skipped_duplicate = $5,
           rows_skipped_invalid = $6,
           rows_suppressed_hit = $7,
           error_message = $8
     WHERE id = $1`,
    [
      id,
      patch.status,
      patch.rows_inserted,
      patch.rows_updated,
      patch.rows_skipped_duplicate,
      patch.rows_skipped_invalid,
      patch.rows_suppressed_hit,
      patch.error_message || null,
    ],
  );
}

async function processBatch({ sourceLabel, sourceFile, description, rows }) {
  const importId = await startImportRun(sourceLabel, sourceFile, description, rows.length);
  let inserted = 0, updated = 0, skippedInv = 0, suppressedHit = 0;
  let newSightings = 0, duplicateSightings = 0;

  const t0 = Date.now();
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    if (r.invalid) { skippedInv++; continue; }
    try {
      const up = await client.query(UPSERT_REGISTER, [
        r.email,
        r.country, r.country_normalised, r.jurisdiction, r.region,
        r.company_name, r.website,
        r.contact_type, r.industry_category, r.email_type,
        r.marketing_compliance_status, r.consent_or_permission_evidence,
        r.verification_status, r.duplicate_group,
        r.sighting_collection_date,
      ]);
      const { id: contactId, inserted: wasInserted } = up.rows[0];
      if (wasInserted) inserted++; else updated++;

      const sighting = await client.query(INSERT_SIGHTING, [
        contactId, importId, sourceLabel, sourceFile,
        r.sighting_source_url, r.sighting_source_type, r.sighting_evidence_snippet,
        r.sighting_collection_date,
        r.jurisdiction, r.industry_category, r.contact_type,
        r.marketing_compliance_status, r.consent_or_permission_evidence,
      ]);
      if (sighting.rowCount === 1) newSightings++; else duplicateSightings++;
    } catch (e) {
      skippedInv++;
      if (skippedInv < 5) console.error(`[${sourceLabel}] row ${i} err:`, e.code, (e.message||'').split('\n')[0]);
    }
    if ((i + 1) % 500 === 0) {
      const secs = ((Date.now() - t0) / 1000).toFixed(1);
      console.log(`[${sourceLabel}] ${i+1}/${rows.length} · inserted=${inserted} updated=${updated} invalid=${skippedInv} · ${secs}s`);
    }
  }

  await finishImportRun(importId, {
    status: 'completed',
    rows_inserted: inserted,
    rows_updated: updated,
    rows_skipped_duplicate: duplicateSightings,
    rows_skipped_invalid: skippedInv,
    rows_suppressed_hit: suppressedHit,
    error_message: null,
  });
  return { importId, inserted, updated, duplicateSightings, newSightings, skippedInv };
}

/* run */

try {
  const intlText = fs.readFileSync('tmp/email-research/international-scaffolding-emails-deduplicated.csv', 'utf8');
  const intlObjects = csvToObjects(intlText);
  const intlRows = intlObjects.map(normaliseIntlRow);
  console.log(`[intl] parsed ${intlRows.length} rows`);

  const intlResult = await processBatch({
    sourceLabel: 'international-scaffolding-emails-deduplicated.v1',
    sourceFile: 'tmp/email-research/international-scaffolding-emails-deduplicated.csv',
    description: 'International scaffolding ecosystem research register, 2026-12-05 owner directive',
    rows: intlRows,
  });
  console.log('[intl] final:', intlResult);

  const ukText = fs.readFileSync('tmp/email-import/uk-scaffolders-london-2026-12-05.unique.v2.csv', 'utf8');
  const ukLines = ukText.split(/\r?\n/).filter(Boolean);
  const header = ukLines[0];
  if (header.toLowerCase() !== 'email') {
    throw new Error(`[uk] unexpected header: ${header}`);
  }
  const ukRows = ukLines.slice(1).map(normaliseUkRow);
  console.log(`[uk] parsed ${ukRows.length} rows`);

  const ukResult = await processBatch({
    sourceLabel: 'uk-scaffolders-london-2026-12-05.unique.v2',
    sourceFile: 'tmp/email-import/uk-scaffolders-london-2026-12-05.unique.v2.csv',
    description: 'UK scaffolders London research register, 2026-12-05 owner directive',
    rows: ukRows,
  });
  console.log('[uk] final:', ukResult);

  const counts = await client.query(`
    SELECT
      (SELECT count(*) FROM nex_contact_register) AS register_total,
      (SELECT count(*) FROM nex_contact_research_source) AS sightings_total,
      (SELECT count(*) FROM nex_email_import) AS imports_total,
      (SELECT count(*) FROM nex_contact_register WHERE jurisdiction = 'GB') AS gb_count,
      (SELECT count(*) FROM nex_contact_register WHERE marketing_eligibility = 'not_eligible_pending_review') AS pending_review_count,
      (SELECT count(*) FROM nex_contact_register WHERE marketing_eligibility = 'eligible') AS eligible_count,
      (SELECT count(DISTINCT country) FROM nex_contact_register WHERE country IS NOT NULL) AS distinct_countries
  `);
  console.log('POST_IMPORT_COUNTS:', counts.rows[0]);

  const perCountry = await client.query(`
    SELECT country, count(*) AS c
    FROM nex_contact_register
    GROUP BY country
    ORDER BY c DESC
    LIMIT 25
  `);
  console.log('TOP_COUNTRIES:', perCountry.rows);

  const perCompliance = await client.query(`
    SELECT marketing_compliance_status, count(*) AS c
    FROM nex_contact_register
    GROUP BY marketing_compliance_status
    ORDER BY c DESC
  `);
  console.log('COMPLIANCE_BREAKDOWN:', perCompliance.rows);

  const eligBreakdown = await client.query(`
    SELECT marketing_eligibility, count(*) AS c
    FROM nex_contact_register
    GROUP BY marketing_eligibility
    ORDER BY c DESC
  `);
  console.log('ELIGIBILITY_BREAKDOWN:', eligBreakdown.rows);

} catch (e) {
  console.error('FATAL:', e.code, (e.message || '').split('\n').slice(0, 3).join(' | '));
  process.exit(20);
} finally {
  await client.end();
}
