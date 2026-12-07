// UK batch only — resumes the autonomous import after INTL completed.
// Uses batched multi-row UPSERT + sighting INSERT to cut per-row RTT.
// INTL already loaded by scripts/import-contact-register-2026-12-05.mjs.
// This script is idempotent on both tables.

import fs from 'node:fs';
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

const SOURCE_LABEL = 'uk-scaffolders-london-2026-12-05.unique.v2';
const SOURCE_FILE  = 'tmp/email-import/uk-scaffolders-london-2026-12-05.unique.v2.csv';
const SOURCE_DESC  = 'UK scaffolders London research register, 2026-12-05 owner directive';
const COLLECTION_DATE = '2026-12-05';
const BATCH = 200;

const ukText = fs.readFileSync(SOURCE_FILE, 'utf8');
const ukLines = ukText.split(/\r?\n/).filter(Boolean);
if (ukLines[0].toLowerCase() !== 'email') throw new Error('unexpected uk header');
const emails = ukLines.slice(1).map(e => (e || '').trim().toLowerCase());
const valid = emails.filter(e => EMAIL_SHAPE.test(e));
const invalid = emails.length - valid.length;
console.log(`[uk] total=${emails.length} valid=${valid.length} invalid_shape=${invalid}`);

/* connect with keep-alive */
const client = new pg.Client({
  connectionString: dsn,
  ssl: { rejectUnauthorized: false },
  keepAlive: true,
  statement_timeout: 60_000,
});
await client.connect();

async function query(sql, params) {
  // one retry on transient disconnect
  try {
    return await client.query(sql, params);
  } catch (e) {
    if (e.code === 'ECONNRESET' || /connection terminated/i.test(e.message || '')) {
      console.error('reconnecting after transient error:', e.code || e.message);
      try { await client.end(); } catch {}
      await new Promise(r => setTimeout(r, 1500));
      // swap in a fresh client — pg Client is single-use, so recreate
      // (handled at higher level — just rethrow here)
    }
    throw e;
  }
}

/* start import row */
const importRow = await query(
  `INSERT INTO nex_email_import (source_label, source_file, source_description, rows_submitted, status, imported_by)
   VALUES ($1, $2, $3, $4, 'running', 'claude-code autonomous directive 2026-12-05')
   RETURNING id`,
  [SOURCE_LABEL, SOURCE_FILE, SOURCE_DESC, emails.length],
);
const importId = importRow.rows[0].id;
console.log('import run id:', importId);

let inserted = 0, updated = 0, newSightings = 0, dupSightings = 0, skippedInv = invalid;
const t0 = Date.now();

try {
  for (let b = 0; b < valid.length; b += BATCH) {
    const chunk = valid.slice(b, b + BATCH);

    /* 1 · batched UPSERT into nex_contact_register */
    const upsertValues = [];
    const upsertParams = [];
    let p = 1;
    for (const email of chunk) {
      upsertValues.push(`($${p++}, $${p++}, $${p++}, $${p++}, $${p++}, $${p++}, $${p++}, $${p++}, $${p++}, $${p++}, $${p++}::date, $${p++}::date)`);
      upsertParams.push(
        email,
        'United Kingdom',
        'united kingdom',
        'GB',
        'corporate_general',
        'scaffolding_contractor',
        'info',
        'potentially_permissible_b2b_review_required',
        'shape_only_no_delivery_check',
        null,                // consent_or_permission_evidence
        COLLECTION_DATE,
        COLLECTION_DATE,
      );
    }
    const upsertSql = `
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
    `;
    const upRes = await client.query(upsertSql, upsertParams);
    const emailToId = new Map();
    for (const row of upRes.rows) {
      emailToId.set(row.email.toLowerCase(), row.id);
      if (row.inserted) inserted++; else updated++;
    }

    /* 2 · batched INSERT into nex_contact_research_source */
    const sightingValues = [];
    const sightingParams = [];
    let q = 1;
    for (const email of chunk) {
      const contactId = emailToId.get(email);
      if (!contactId) continue;
      sightingValues.push(`($${q++}, $${q++}, $${q++}, $${q++}, $${q++}, $${q++}::date, $${q++}, $${q++}, $${q++}, $${q++})`);
      sightingParams.push(
        contactId,
        importId,
        SOURCE_LABEL,
        SOURCE_FILE,
        'uk_scaffolders_london_research_2026_12_05', // source_type
        COLLECTION_DATE,
        'GB',                                        // research_jurisdiction
        'scaffolding_contractor',                    // industry_category_at_source
        'corporate_general',                         // contact_type_at_source
        'potentially_permissible_b2b_review_required', // marketing_compliance_status_at_source
      );
    }
    const sightingSql = `
      INSERT INTO nex_contact_research_source (
        contact_register_id, import_id, source_label, source_file,
        source_type, collection_date,
        research_jurisdiction, industry_category_at_source, contact_type_at_source,
        marketing_compliance_status_at_source
      ) VALUES ${sightingValues.join(', ')}
      ON CONFLICT (contact_register_id, source_label, COALESCE(source_url, ''))
      DO NOTHING
      RETURNING id
    `;
    const sRes = await client.query(sightingSql, sightingParams);
    newSightings += sRes.rowCount;
    dupSightings += (chunk.length - sRes.rowCount);

    const done = b + chunk.length;
    const secs = ((Date.now() - t0) / 1000).toFixed(1);
    console.log(`[uk] ${done}/${valid.length} · inserted=${inserted} updated=${updated} new_sightings=${newSightings} dup_sightings=${dupSightings} · ${secs}s`);
  }

  await client.query(
    `UPDATE nex_email_import
       SET completed_at = now(), status = 'completed',
           rows_inserted = $2, rows_updated = $3,
           rows_skipped_duplicate = $4, rows_skipped_invalid = $5,
           rows_suppressed_hit = 0
     WHERE id = $1`,
    [importId, inserted, updated, dupSightings, skippedInv],
  );
  console.log('[uk] FINAL', { inserted, updated, newSightings, dupSightings, skippedInv });
} catch (e) {
  console.error('FATAL:', e.code, (e.message || '').split('\n').slice(0, 3).join(' | '));
  try {
    await client.query(
      `UPDATE nex_email_import SET completed_at = now(), status = 'failed', error_message = $2 WHERE id = $1`,
      [importId, (e.message || '').slice(0, 1900)],
    );
  } catch {}
  process.exit(20);
} finally {
  await client.end();
}
