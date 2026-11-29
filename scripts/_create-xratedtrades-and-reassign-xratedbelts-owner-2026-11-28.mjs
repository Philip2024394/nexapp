// scripts/_create-xratedtrades-and-reassign-xratedbelts-owner-2026-11-28.mjs
//
// Owner directive 2026-11-28:
//   1. Create a dedicated mock owner account for X-Rated Belts in the
//      nexapp SANDBOX (`kdstoyyeygcopkogqsyv`). Handle `xratedtrades`,
//      display "X-Rated Belts", country ID (+62), phone 81392000050,
//      email phillipofarrell@gmail.com. `is_mock_persona = true`.
//   2. Do NOT reuse nex-99901 HQ persona. Do NOT rename / transfer the
//      existing nex-99902 (Aoife Byrne) account — leave it untouched.
//   3. Rename business `22222222-2222-4222-8222-222222299902` from
//      "X-Rated Tool Belts" → "X-Rated Belts". Slug kept stable as
//      `x-rated-tool-belts` to avoid breaking in-flight code paths.
//   4. Repoint `nex_business.owner_account_id` → new xratedtrades id.
//   5. Verify the chain (account exists, business owner matches,
//      18 products still attached) before the script exits.
//
// Hard safety: aborts if the connection string / Supabase URL does not
// point at the sandbox project. Refuses the production project
// (`ijvqdvsvwtwxzcqmoqit`) outright per CLAUDE.md Rule 7.

import { readFileSync } from "node:fs";
import pg from "pg";

const SANDBOX = "kdstoyyeygcopkogqsyv";
const PROD = "ijvqdvsvwtwxzcqmoqit";

function readEnv(key) {
  const raw = readFileSync(".env.local", "utf8");
  for (const line of raw.split(/\r?\n/)) {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (m && m[1] === key) return m[2];
  }
  return null;
}

const url =
  process.env.SANDBOX_DATABASE_URL ?? readEnv("SANDBOX_DATABASE_URL");
if (!url) {
  console.error("ERR: SANDBOX_DATABASE_URL not found");
  process.exit(2);
}
if (url.includes(PROD)) {
  console.error("REFUSE: connection string points at PROD · aborting");
  process.exit(3);
}
if (!url.includes(SANDBOX)) {
  console.error("REFUSE: connection string is not sandbox · aborting");
  process.exit(4);
}

// ── Canonical IDs ──────────────────────────────────────────────────
const XRT_ACCOUNT_ID = "88888888-8888-4888-8888-888888888888";
const BUSINESS_ID = "22222222-2222-4222-8222-222222299902";
const OLD_OWNER_ID = "11111111-1111-4111-8111-111111111112"; // Aoife Byrne, preserved
const NEW_DISPLAY_NAME = "X-Rated Belts";
const SLUG_KEEP = "x-rated-tool-belts";
// `nex_handle` is system-allocated and format-checked (`^nex-[0-9]{5,}$`
// per migration 013). The user-visible vanity label 'xratedtrades' goes
// into `chosen_handle` (migration 204). Keep both.
const NEX_HANDLE = "nex-99908";
const CHOSEN_HANDLE = "xratedtrades";
const PHONE_CC = "+62";
const PHONE_NATL = "81392000050";
const LOCALE = "id";
const COUNTRY_ISO = "ID";

const client = new pg.Client({ connectionString: url });
await client.connect();
console.log(`CONNECTED to sandbox (${SANDBOX}) via pooler`);

try {
  // ── 0. Guard: refuse if the nex-99908 handle OR the chosen_handle
  //    is already owned by a different account (never rename / transfer
  //    someone else's account) ─────────────────────────────────────
  for (const [col, val] of [
    ["nex_handle", NEX_HANDLE],
    ["chosen_handle", CHOSEN_HANDLE],
  ]) {
    const r = await client.query(
      `SELECT id, nex_handle, chosen_handle, display_name, is_mock_persona
         FROM nex_account WHERE ${col} = $1`,
      [val],
    );
    if (r.rowCount > 0 && r.rows[0].id !== XRT_ACCOUNT_ID) {
      console.error(
        `REFUSE: ${col}='${val}' is already owned by id=${r.rows[0].id} (${r.rows[0].display_name}, mock=${r.rows[0].is_mock_persona}).`,
      );
      process.exit(5);
    }
  }

  // ── 1. Upsert xratedtrades account ───────────────────────────────
  const beforeAcct = await client.query(
    "SELECT id, nex_handle, chosen_handle FROM nex_account WHERE id = $1",
    [XRT_ACCOUNT_ID],
  );
  if (beforeAcct.rowCount > 0) {
    console.log(
      `EXISTS account (${XRT_ACCOUNT_ID}) · handle=${beforeAcct.rows[0].nex_handle} · chosen=${beforeAcct.rows[0].chosen_handle} · updating`,
    );
    await client.query(
      `UPDATE nex_account SET
         display_name = $2,
         nex_handle = $3,
         chosen_handle = $4,
         phone_country_code = $5,
         phone_national_number = $6,
         locale = $7,
         last_known_country_iso = $8,
         is_mock_persona = true
       WHERE id = $1`,
      [
        XRT_ACCOUNT_ID,
        NEW_DISPLAY_NAME,
        NEX_HANDLE,
        CHOSEN_HANDLE,
        PHONE_CC,
        PHONE_NATL,
        LOCALE,
        COUNTRY_ISO,
      ],
    );
  } else {
    await client.query(
      `INSERT INTO nex_account (
         id, display_name, nex_handle, chosen_handle,
         phone_country_code, phone_national_number,
         locale, last_known_country_iso, is_mock_persona
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, true)`,
      [
        XRT_ACCOUNT_ID,
        NEW_DISPLAY_NAME,
        NEX_HANDLE,
        CHOSEN_HANDLE,
        PHONE_CC,
        PHONE_NATL,
        LOCALE,
        COUNTRY_ISO,
      ],
    );
    console.log(`CREATED xratedtrades account · ${XRT_ACCOUNT_ID}`);
  }

  // Minimal profile row so discovery / avatar fallback paths resolve.
  await client.query(
    `INSERT INTO nex_account_profile (account_id, is_public, is_discoverable)
     VALUES ($1, true, false)
     ON CONFLICT (account_id) DO NOTHING`,
    [XRT_ACCOUNT_ID],
  );

  // ── 2. Rename business + reassign owner ──────────────────────────
  const beforeBiz = await client.query(
    "SELECT id, display_name, slug, owner_account_id FROM nex_business WHERE id = $1",
    [BUSINESS_ID],
  );
  if (beforeBiz.rowCount === 0) {
    console.error(`FAIL: business ${BUSINESS_ID} not found in sandbox`);
    process.exit(6);
  }
  console.log(
    `BEFORE business · name='${beforeBiz.rows[0].display_name}' slug='${beforeBiz.rows[0].slug}' owner=${beforeBiz.rows[0].owner_account_id}`,
  );
  await client.query(
    `UPDATE nex_business
        SET display_name = $2,
            slug = $3,
            owner_account_id = $4,
            updated_at = now()
      WHERE id = $1`,
    [BUSINESS_ID, NEW_DISPLAY_NAME, SLUG_KEEP, XRT_ACCOUNT_ID],
  );

  // ── 3. Verify ────────────────────────────────────────────────────
  const afterBiz = await client.query(
    "SELECT id, display_name, slug, owner_account_id FROM nex_business WHERE id = $1",
    [BUSINESS_ID],
  );
  console.log(
    `AFTER business · name='${afterBiz.rows[0].display_name}' slug='${afterBiz.rows[0].slug}' owner=${afterBiz.rows[0].owner_account_id}`,
  );

  const afterAcct = await client.query(
    `SELECT id, nex_handle, chosen_handle, display_name,
            phone_country_code, phone_national_number,
            locale, last_known_country_iso, is_mock_persona
       FROM nex_account WHERE id = $1`,
    [XRT_ACCOUNT_ID],
  );
  console.log("AFTER xratedtrades account:", afterAcct.rows[0]);

  const aoifeStill = await client.query(
    "SELECT id, nex_handle, display_name FROM nex_account WHERE id = $1",
    [OLD_OWNER_ID],
  );
  console.log(
    `PRESERVED old owner · ${aoifeStill.rows[0]?.nex_handle} · ${aoifeStill.rows[0]?.display_name} (left untouched)`,
  );

  const prodCount = await client.query(
    "SELECT count(*)::int AS n FROM nex_product WHERE business_id = $1",
    [BUSINESS_ID],
  );
  console.log(`PRODUCTS still linked to business: ${prodCount.rows[0].n}`);

  // ── 4. Hard assertions ────────────────────────────────────────────
  if (afterBiz.rows[0].owner_account_id !== XRT_ACCOUNT_ID)
    throw new Error("owner reassignment failed");
  if (afterBiz.rows[0].display_name !== NEW_DISPLAY_NAME)
    throw new Error("business rename failed");
  if (afterAcct.rows[0].nex_handle !== NEX_HANDLE)
    throw new Error("nex_handle mismatch");
  if (afterAcct.rows[0].chosen_handle !== CHOSEN_HANDLE)
    throw new Error("chosen_handle mismatch");
  if (prodCount.rows[0].n < 18)
    throw new Error(
      `product count regressed: expected >=18, got ${prodCount.rows[0].n}`,
    );
  console.log("ALL ASSERTIONS PASSED");
} catch (e) {
  console.error(`FAIL: ${e.message}`);
  process.exit(1);
} finally {
  await client.end();
}
console.log("DONE");
