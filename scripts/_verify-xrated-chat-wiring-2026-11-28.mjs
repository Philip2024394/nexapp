// Read-only verification · a customer tapping "Ask Seller" on an
// X-Rated Tool Belts product must hit a conversation whose owner is
// the xratedtrades account. We confirm the chain:
//
//   nex_business.slug = 'x-rated-tool-belts'
//     → nex_business.owner_account_id
//     → nex_account.id  (nex_handle, chosen_handle, display_name)
//     → nex_product.business_id count
//
// Sandbox-only · refuses prod project.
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

const c = new pg.Client({ connectionString: url });
await c.connect();
try {
  const chain = await c.query(
    `SELECT
       b.id           AS business_id,
       b.slug         AS slug,
       b.display_name AS biz_name,
       b.owner_account_id,
       a.nex_handle,
       a.chosen_handle,
       a.display_name AS owner_name,
       a.is_mock_persona
     FROM nex_business b
     JOIN nex_account  a ON a.id = b.owner_account_id
     WHERE b.slug = 'x-rated-tool-belts'`,
  );
  console.log("chain:", chain.rows[0]);

  const products = await c.query(
    `SELECT count(*)::int AS n,
            count(*) FILTER (WHERE gallery_urls IS NOT NULL
                             AND array_length(gallery_urls, 1) > 0)::int AS with_gallery,
            count(*) FILTER (WHERE EXISTS (
              SELECT 1 FROM unnest(gallery_urls) u
              WHERE u ~* '\\.(mp4|m4v|mov|webm|ogg|ogv)(\\?|#|$)'
            ))::int AS with_video
     FROM nex_product
     WHERE business_id = $1`,
    [chain.rows[0].business_id],
  );
  console.log("products:", products.rows[0]);

  // Assertions
  if (chain.rows[0].chosen_handle !== "xratedtrades")
    throw new Error("owner chosen_handle not xratedtrades");
  if (chain.rows[0].nex_handle !== "nex-99908")
    throw new Error("owner nex_handle not nex-99908");
  if (chain.rows[0].biz_name !== "X-Rated Tool Belts")
    throw new Error("business name not 'X-Rated Tool Belts'");
  if (chain.rows[0].owner_name !== "X-Rated Tool Belts")
    throw new Error("owner display_name not 'X-Rated Tool Belts'");
  if (!chain.rows[0].is_mock_persona)
    throw new Error("owner not flagged as mock persona");
  if (products.rows[0].n < 18)
    throw new Error("product count regressed below 18");
  console.log("ALL ASSERTIONS PASSED · chat wiring intact");
} finally {
  await c.end();
}
