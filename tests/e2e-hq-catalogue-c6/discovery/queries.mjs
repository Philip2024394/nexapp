// tests/e2e-hq-catalogue-c6/discovery/queries.mjs
//
// Owner build 2026-12-02 · Option B.
// Per-SKU search-query generator. Pure function · no network.
// Pairs the Cycle-9 manifest targetSpec with query strings for:
//   · Google + Indonesian (Tokopedia primary · Shopee Mall secondary)
//   · Google + English   (Amazon UK + eBay UK)
//
// Query strings here are the EXACT ones the operator (human or agent)
// feeds to WebSearch. Keeping them in code = reproducible research.

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const INDO_KEYWORDS = {
  "XRTB-P001": ["seal tape", "selotip pipa", "ptfe tape", "siltip drat"],
  "XRTB-P003": ["kain microfiber 30x30", "lap microfiber", "kain lap kendaraan 30cm"],
  "XRTB-P005": ["senter kepala led usb", "headlamp cas usb", "lampu kepala rechargeable"],
  "XRTB-P006": ["tali ratchet 25mm 5m", "ratchet strap 25mm 5m", "pengikat barang 800kg"],
  "XRTB-P007": ["palu 16oz kayu", "palu cakar 16oz hickory", "palu tukang 16oz"],
};

export function loadManifest() {
  const manifestPath = path.join(__dirname, "..", "cycle9-manifest.json");
  return JSON.parse(readFileSync(manifestPath, "utf8"));
}

function targetSpecPhrase(sku, ts) {
  const parts = [];
  if (ts.width_mm) parts.push(`${ts.width_mm}mm`);
  if (ts.length_m) parts.push(`${ts.length_m}m`);
  if (ts.size_cm) parts.push(ts.size_cm);
  if (ts.pack && ts.pack > 1) parts.push(`${ts.pack} pack`);
  if (ts.material) parts.push(ts.material);
  if (ts.colour) parts.push(ts.colour);
  if (ts.weight_oz) parts.push(`${ts.weight_oz}oz`);
  if (ts.break_load_kg) parts.push(`${ts.break_load_kg}kg`);
  if (ts.charging) parts.push(ts.charging);
  return parts.join(" ").trim();
}

export function queriesForProduct(product) {
  const { sku, name, targetSpec } = product;
  const specPhrase = targetSpecPhrase(sku, targetSpec);
  const indoKw = INDO_KEYWORDS[sku] || [];

  return {
    sku,
    name,
    tokopedia: indoKw.map(
      (kw) => `site:tokopedia.com ${kw} ${specPhrase}`.trim(),
    ),
    shopee_mall: indoKw.map(
      (kw) => `site:shopee.co.id/*-i. "mall" ${kw} ${specPhrase}`.trim(),
    ),
    amazon_uk: [
      `site:amazon.co.uk ${name}`,
      `site:amazon.co.uk ${specPhrase}`,
    ].filter(Boolean),
    ebay_uk: [
      `site:ebay.co.uk/itm ${name}`,
      `site:ebay.co.uk/itm ${specPhrase}`,
    ].filter(Boolean),
  };
}

export function allQueries() {
  const manifest = loadManifest();
  return manifest.products.map(queriesForProduct);
}

// CLI: `node discovery/queries.mjs`  → prints every query, grouped by SKU.
if (import.meta.url === `file://${process.argv[1].replace(/\\/g, "/")}`) {
  const groups = allQueries();
  for (const g of groups) {
    console.log(`\n=== ${g.sku} · ${g.name} ===`);
    for (const ch of ["tokopedia", "shopee_mall", "amazon_uk", "ebay_uk"]) {
      console.log(`[${ch}]`);
      for (const q of g[ch]) console.log(`  ${q}`);
    }
  }
}
