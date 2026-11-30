// scripts/_clean-xrated-lifting-bag-description-2026-11-30.mjs
//
// Owner directive 2026-11-30 · "remove this #". The product-detail
// page renders description as plain text (<p>{text}</p> with
// white-space: pre-wrap), no markdown parser, so `#`, `###` and `**`
// show literally. Replace with a plain-text version that keeps every
// word and bullet but drops the markdown syntax.
//
// Transactional · BEGIN/COMMIT · ROLLBACK on error · idempotent.
// Sandbox-only · hard refuses prod `ijvqdvsvwtwxzcqmoqit`.

import { readFileSync } from "node:fs";
import pg from "pg";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const __dirname = dirname(fileURLToPath(import.meta.url));
const REPO = resolve(__dirname, "..");

function readEnv(k) {
  for (const l of readFileSync(resolve(REPO, ".env.local"), "utf8").split(/\r?\n/)) {
    const m = l.match(/^([A-Z0-9_]+)=(.*)$/);
    if (m && m[1] === k) return m[2].replace(/^"|"$/g, "");
  }
  return null;
}

const PG_URL = process.env.SANDBOX_DATABASE_URL ?? readEnv("SANDBOX_DATABASE_URL");
if (!PG_URL || !PG_URL.includes("kdstoyyeygcopkogqsyv")) {
  console.error("REFUSED · SANDBOX_DATABASE_URL not sandbox");
  process.exit(2);
}
if (PG_URL.includes("ijvqdvsvwtwxzcqmoqit")) {
  console.error("REFUSED · prod ref detected");
  process.exit(3);
}

const BIZ_ID = "22222222-2222-4222-8222-222222299902";
const TARGET_SKU = "XRTB-025";
const TARGET_PRODUCT_ID = "b43fbd26-29f8-4803-a668-98cae9beb664";

const DESCRIPTION = `Heavy-Duty Scaffolders Lifting Bags

Built for the demands of the scaffolding trade.

Make carrying and transporting scaffolding equipment easier with our heavy-duty Scaffolders Lifting Bags. Designed with durability and practicality in mind, these bags feature reinforced construction, triple-stitched seams and a strengthened base for added support.

Made for busy construction sites and everyday scaffolding work, they provide a practical storage and carrying solution for scaffold fittings, tools and site equipment.

Key Features

• Three Colours Available: Choose from Red, Orange or Blue.
• Triple-Stitched Construction: Reinforced stitching for added strength and durability.
• 5cm Wide Heavy-Duty Straps: Strong, wide webbing straps designed for comfortable handling.
• Reinforced Base Support: Strengthened base construction to help support the contents of the bag.
• Heavy-Duty Fabric: Designed for demanding working environments.
• Practical Design: Ideal for scaffolders, construction workers and building contractors.

Available Colours
• Red
• Orange
• Blue

Available Capacities
• 30 kg
• 50 kg

A practical, durable lifting bag for professional scaffolders and construction trades.

Please refer to the individual product specifications for applicable load limits and safe working capacities.`;

const c = new pg.Client({ connectionString: PG_URL });
await c.connect();
try {
  const before = await c.query(
    "SELECT sku, name, description FROM nex_product WHERE id = $1 AND business_id = $2 AND sku = $3",
    [TARGET_PRODUCT_ID, BIZ_ID, TARGET_SKU],
  );
  if (!before.rows[0]) throw new Error("XRTB-025 not found");
  console.log(`[before] ${before.rows[0].sku} · bytes=${before.rows[0].description?.length ?? 0}`);
  console.log(`         first 100: ${JSON.stringify(before.rows[0].description?.slice(0, 100))}`);

  await c.query("BEGIN");
  const { rows } = await c.query(
    `UPDATE nex_product
       SET description = $4, updated_at = now()
     WHERE id = $1 AND business_id = $2 AND sku = $3
     RETURNING sku, description`,
    [TARGET_PRODUCT_ID, BIZ_ID, TARGET_SKU, DESCRIPTION],
  );
  await c.query("COMMIT");
  console.log(`[after]  ${rows[0].sku} · bytes=${rows[0].description.length}`);
  console.log(`         first 100: ${JSON.stringify(rows[0].description.slice(0, 100))}`);

  // Sanity · confirm no stray markdown markers remain
  const stray = rows[0].description.match(/(^|\n)#+ |\*\*/);
  if (stray) {
    console.warn(`[warn] stray markdown found: ${JSON.stringify(stray[0])}`);
  } else {
    console.log(`[ok] no stray markdown markers`);
  }
} catch (e) {
  await c.query("ROLLBACK");
  console.error(`REFUSED · rolled back · ${e.message}`);
  process.exit(9);
} finally {
  await c.end();
}
