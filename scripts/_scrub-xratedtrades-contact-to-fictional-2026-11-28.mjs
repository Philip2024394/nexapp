// Owner directive 2026-11-28 (video-verification cycle · item #7):
// the xratedtrades mock account must carry FICTIONAL test contact
// details, not the owner's real Indonesian number. We overwrite
// `phone_national_number` with an unmistakably sequential test
// pattern (keeps the +62 country code so locale-aware code paths
// still read as Indonesian). `is_mock_persona` stays true. No other
// field is touched. Sandbox-only · refuses prod.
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
if (!url || !url.includes("kdstoyyeygcopkogqsyv")) {
  console.error("not sandbox · refuse");
  process.exit(2);
}
if (url.includes("ijvqdvsvwtwxzcqmoqit")) {
  console.error("prod · refuse");
  process.exit(3);
}

const XRT_ACCOUNT_ID = "88888888-8888-4888-8888-888888888888";
// Telkomsel-shape Indonesian mobile (11 digits, 812 prefix) with an
// unmistakably sequential tail. Not a real allocated subscriber.
const FICTIONAL_NATL = "81200000050";
const COUNTRY_CC = "+62";

const c = new pg.Client({ connectionString: url });
await c.connect();
try {
  const before = await c.query(
    `SELECT phone_country_code, phone_national_number, is_mock_persona
       FROM nex_account WHERE id = $1`,
    [XRT_ACCOUNT_ID],
  );
  console.log("before:", before.rows[0]);

  await c.query(
    `UPDATE nex_account
        SET phone_country_code = $2,
            phone_national_number = $3,
            is_mock_persona = true
      WHERE id = $1`,
    [XRT_ACCOUNT_ID, COUNTRY_CC, FICTIONAL_NATL],
  );

  const after = await c.query(
    `SELECT phone_country_code, phone_national_number, is_mock_persona
       FROM nex_account WHERE id = $1`,
    [XRT_ACCOUNT_ID],
  );
  console.log("after :", after.rows[0]);

  if (after.rows[0].phone_national_number !== FICTIONAL_NATL)
    throw new Error("phone scrub did not take");
  if (!after.rows[0].is_mock_persona)
    throw new Error("is_mock_persona flag lost");
  console.log("OK · xratedtrades contact is now fictional test data");
} finally {
  await c.end();
}
