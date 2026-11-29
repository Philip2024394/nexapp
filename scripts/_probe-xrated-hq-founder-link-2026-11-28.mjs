// Read-only · owner note "xrated belts is also connected to founder
// in hq". Enumerate every table in the sandbox that mentions the
// X-Rated Tool Belts business id AND the HQ founder account id, to
// confirm whether reassigning nex_business.owner_account_id broke an
// HQ relationship or whether the founder link lives in a separate
// membership / admin table that survived.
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
if (!url || !url.includes("kdstoyyeygcopkogqsyv")) { console.error("not sandbox"); process.exit(2); }

const BUSINESS_ID = "22222222-2222-4222-8222-222222299902";
const HQ_FOUNDER_ID_GUESS = "11111111-1111-4111-8111-111111111111"; // nex-99901 convention

const c = new pg.Client({ connectionString: url });
await c.connect();
try {
  // 1. Find the HQ founder account by handle (robust to id drift).
  const hq = await c.query(
    `SELECT id, nex_handle, chosen_handle, display_name, is_mock_persona
       FROM nex_account WHERE nex_handle = 'nex-99901'`,
  );
  console.log("HQ founder:", hq.rows[0]);
  const hqId = hq.rows[0]?.id;
  if (!hqId) { console.error("no nex-99901 account"); process.exit(4); }

  // 2. List every table with business_id or account_id FK-ish column.
  const tables = await c.query(
    `SELECT table_schema, table_name, column_name
       FROM information_schema.columns
      WHERE table_schema NOT IN ('pg_catalog','information_schema')
        AND column_name IN (
          'business_id','owner_account_id','account_id','member_account_id',
          'admin_account_id','created_by','created_by_account_id'
        )
      ORDER BY table_schema, table_name, column_name`,
  );
  const byTable = new Map();
  for (const r of tables.rows) {
    const key = `${r.table_schema}.${r.table_name}`;
    if (!byTable.has(key)) byTable.set(key, []);
    byTable.get(key).push(r.column_name);
  }

  // 3. For each table, probe for rows that mention the business or HQ.
  console.log("\n--- tables touching business_id OR account_id ---");
  for (const [table, cols] of byTable) {
    const businessCol = cols.find((c) => c === "business_id");
    const accountCols = cols.filter((c) => c !== "business_id");
    if (!businessCol && accountCols.length === 0) continue;

    // Business-scope query
    if (businessCol) {
      const where = accountCols.length
        ? `${businessCol} = $1 AND (${accountCols.map((c) => `${c} = $2`).join(" OR ")})`
        : `${businessCol} = $1`;
      const params = accountCols.length ? [BUSINESS_ID, hqId] : [BUSINESS_ID];
      try {
        const q = await c.query(
          `SELECT count(*)::int AS n FROM ${table} WHERE ${where}`,
          params,
        );
        if (q.rows[0].n > 0) {
          console.log(`  ${table} · ${q.rows[0].n} row(s) linking business+HQ via (${accountCols.join("|") || businessCol})`);
          // Fetch first match to inspect shape.
          const sample = await c.query(
            `SELECT * FROM ${table} WHERE ${where} LIMIT 1`,
            params,
          );
          console.log("    sample:", sample.rows[0]);
        }
      } catch (e) {
        console.log(`  ${table} · probe failed: ${e.message}`);
      }
    }
  }

  // 4. Also look for HQ-related rows anywhere that reference the business
  //    via arbitrary columns (e.g. nex.business_canonical, etc.).
  console.log("\n--- rows with HQ account referenced in business-shaped tables ---");
  const biz = await c.query(
    `SELECT id, slug, display_name, owner_account_id
       FROM nex_business WHERE id = $1`,
    [BUSINESS_ID],
  );
  console.log("nex_business:", biz.rows[0]);
} finally {
  await c.end();
}
