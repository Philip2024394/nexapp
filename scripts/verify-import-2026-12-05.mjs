// Post-import verification — sandbox identity-preflighted.
import fs from 'node:fs';
import pg from 'pg';

const envRaw = fs.readFileSync('.env.local', 'utf8');
const vars = {};
for (const line of envRaw.split(/\r?\n/)) {
  const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
  if (m) vars[m[1]] = m[2].replace(/^"|"$/g, '');
}
const SANDBOX_REF = 'kdstoyyeygcopkogqsyv';
const dsn = vars.NEX_POSTGRES_URL || vars.DATABASE_URL;
const u = new URL(dsn);
const unameParts = (u.username || '').split('.');
const projectRef = unameParts[1] || (u.hostname.endsWith('.supabase.co') ? u.hostname.split('.')[0] : null);
console.log(JSON.stringify({ host: u.hostname, projectRef_matches_sandbox: projectRef === SANDBOX_REF }));
if (projectRef !== SANDBOX_REF) process.exit(10);

const client = new pg.Client({ connectionString: dsn, ssl: { rejectUnauthorized: false } });
await client.connect();

const q = async (sql) => (await client.query(sql)).rows;

console.log('--- aggregate counts ---');
console.log(await q(`
  SELECT
    (SELECT count(*) FROM nex_contact_register) AS register_total,
    (SELECT count(*) FROM nex_contact_research_source) AS sightings_total,
    (SELECT count(*) FROM nex_email_import) AS imports_total,
    (SELECT count(*) FROM nex_contact_register WHERE jurisdiction = 'GB') AS gb_count,
    (SELECT count(*) FROM nex_contact_register WHERE marketing_eligibility = 'not_eligible_pending_review') AS pending_review,
    (SELECT count(*) FROM nex_contact_register WHERE marketing_eligibility = 'eligible') AS eligible,
    (SELECT count(*) FROM nex_contact_register WHERE seen_count > 1) AS seen_more_than_once,
    (SELECT count(DISTINCT country) FROM nex_contact_register WHERE country IS NOT NULL) AS distinct_countries,
    (SELECT count(DISTINCT jurisdiction) FROM nex_contact_register WHERE jurisdiction IS NOT NULL) AS distinct_jurisdictions
`));

console.log('--- import run history ---');
console.log(await q(`
  SELECT source_label, status, rows_submitted, rows_inserted, rows_updated,
         rows_skipped_duplicate, rows_skipped_invalid,
         started_at, completed_at
  FROM nex_email_import
  ORDER BY started_at
`));

console.log('--- top countries ---');
console.log(await q(`
  SELECT country, count(*) AS c
  FROM nex_contact_register
  GROUP BY country
  ORDER BY c DESC
  LIMIT 25
`));

console.log('--- top jurisdictions ---');
console.log(await q(`
  SELECT jurisdiction, count(*) AS c
  FROM nex_contact_register
  GROUP BY jurisdiction
  ORDER BY c DESC
`));

console.log('--- compliance status breakdown ---');
console.log(await q(`
  SELECT marketing_compliance_status, count(*) AS c
  FROM nex_contact_register
  GROUP BY marketing_compliance_status
  ORDER BY c DESC
`));

console.log('--- eligibility breakdown ---');
console.log(await q(`
  SELECT marketing_eligibility, count(*) AS c
  FROM nex_contact_register
  GROUP BY marketing_eligibility
  ORDER BY c DESC
`));

console.log('--- industry breakdown ---');
console.log(await q(`
  SELECT industry_category, count(*) AS c
  FROM nex_contact_register
  GROUP BY industry_category
  ORDER BY c DESC
`));

console.log('--- sightings per source_label ---');
console.log(await q(`
  SELECT source_label, count(*) AS c, count(DISTINCT contact_register_id) AS distinct_contacts
  FROM nex_contact_research_source
  GROUP BY source_label
  ORDER BY c DESC
`));

console.log('--- cross-source contacts (seen by both INTL and UK) ---');
console.log(await q(`
  SELECT count(*) AS cross_source_contacts
  FROM (
    SELECT contact_register_id
    FROM nex_contact_research_source
    GROUP BY contact_register_id
    HAVING count(DISTINCT source_label) > 1
  ) x
`));

console.log('--- sample 5 cross-source contacts ---');
console.log(await q(`
  SELECT r.email, r.country, r.jurisdiction, r.seen_count,
         array_agg(DISTINCT s.source_label ORDER BY s.source_label) AS sources
  FROM nex_contact_register r
  JOIN nex_contact_research_source s ON s.contact_register_id = r.id
  WHERE r.seen_count > 1
  GROUP BY r.id, r.email, r.country, r.jurisdiction, r.seen_count
  LIMIT 5
`));

await client.end();
