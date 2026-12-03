// tests/e2e-hq-catalogue-c6/cycle9-report.mjs
//
// Aggregates the post-processed per-SKU rev JSONs into a single
// per-marketplace success-rate matrix across all five products.
//
// Usage:
//   node tests/e2e-hq-catalogue-c6/cycle9-report.mjs [sku1 sku2 ...]
// Defaults to XRTB-P001 P003 P005 P006 P007 if no SKUs given.

import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DEFAULT_SKUS = ["XRTB-P001", "XRTB-P003", "XRTB-P005", "XRTB-P006", "XRTB-P007"];
const MARKETS = ["ebay_uk", "amazon_uk", "shopee_mall_id", "tokopedia"];

async function main() {
  const skus = process.argv.slice(2).length > 0 ? process.argv.slice(2) : DEFAULT_SKUS;
  const perMkt = {};
  for (const m of MARKETS) {
    perMkt[m] = {
      marketplace: m,
      urlsAttempted: 0,
      pagesOpened: 0,
      pagesBlocked: 0,
      titlesExtracted: 0,
      pricesExtracted: 0,
      priceParseErrors: 0,
      verifiedUkGbpPrice: 0,
      convertedRegionalPrice: 0,
      sourcingCandidateIdr: 0,
      exactMatch: 0,
      nonMatchingPack: 0,
      comparableAlternative: 0,
      insufficientEvidence: 0,
      blockReasons: {},
      exactMatchWithGbpPrice: [],
    };
  }
  const perSku = [];
  for (const sku of skus) {
    const file = path.join(__dirname, `.cycle9-access-test-rev-${sku}.json`);
    let data;
    try {
      data = JSON.parse(await fs.readFile(file, "utf8"));
    } catch (err) {
      console.error(`SKIP ${sku}: ${err.message}`);
      continue;
    }
    for (const p of data.products || []) {
      const skuBlock = { sku: p.sku, name: p.name, targetSpec: p.targetSpec, marketplaces: {} };
      for (const m of MARKETS) {
        const bucket = perMkt[m];
        const rows = p.results[m] || [];
        const mBlock = {
          urlsAttempted: rows.length,
          pagesOpened: 0,
          titlesExtracted: 0,
          pricesExtracted: 0,
          verifiedUkGbpPrice: 0,
          exactMatch: 0,
          nonMatchingPack: 0,
          blocked: 0,
          blockReasons: {},
          exactWithGbp: [],
        };
        for (const r of rows) {
          bucket.urlsAttempted++;
          const blocked = r.accessStatus === "BLOCKED";
          if (blocked) {
            bucket.pagesBlocked++;
            mBlock.blocked++;
            const rz = r.blockReason || "unknown";
            bucket.blockReasons[rz] = (bucket.blockReasons[rz] || 0) + 1;
            mBlock.blockReasons[rz] = (mBlock.blockReasons[rz] || 0) + 1;
          } else {
            bucket.pagesOpened++;
            mBlock.pagesOpened++;
          }
          if (r["3_productTitle"] && r["3_productTitle"] !== "NOT_VISIBLE") {
            bucket.titlesExtracted++;
            mBlock.titlesExtracted++;
          }
          if (r["10c_originalAmount"] && typeof r["10c_originalAmount"] === "number") {
            bucket.pricesExtracted++;
            mBlock.pricesExtracted++;
          }
          if (r.priceClassification === "PRICE_PARSE_ERROR") bucket.priceParseErrors++;
          if (r.priceClassification === "VERIFIED_UK_GBP_PRICE" ||
              r.priceClassification === "VERIFIED_UK_GBP_PRICE_DELIVERY_UNKNOWN") {
            bucket.verifiedUkGbpPrice++;
            mBlock.verifiedUkGbpPrice++;
          }
          if (r.priceClassification === "CONVERTED_REGIONAL_PRICE") bucket.convertedRegionalPrice++;
          if (r.priceClassification === "SOURCING_CANDIDATE_IDR") bucket.sourcingCandidateIdr++;
          if (r["9c_matchClassification"] === "EXACT_MATCH") {
            bucket.exactMatch++;
            mBlock.exactMatch++;
            if (r["10d_convertedGbpPrice"] || r["10c_originalAmount"]) {
              const entry = {
                sku: p.sku,
                marketplace: m,
                url: r["2_directListingUrl"],
                title: r["3_productTitle"],
                origPrice: r["10_itemPrice_original"],
                origCurrency: r["10b_originalCurrency"],
                origAmount: r["10c_originalAmount"],
                gbpConverted: r["10d_convertedGbpPrice"],
                priceClassification: r.priceClassification,
              };
              bucket.exactMatchWithGbpPrice.push(entry);
              mBlock.exactWithGbp.push(entry);
            }
          }
          if (r["9c_matchClassification"] === "NON_MATCHING_PACK_QUANTITY") {
            bucket.nonMatchingPack++;
            mBlock.nonMatchingPack++;
          }
          if (r["9c_matchClassification"] === "COMPARABLE_ALTERNATIVE") bucket.comparableAlternative++;
          if (r["9c_matchClassification"] === "INSUFFICIENT_EVIDENCE") bucket.insufficientEvidence++;
        }
        skuBlock.marketplaces[m] = mBlock;
      }
      perSku.push(skuBlock);
    }
  }

  // Pretty report
  console.log("\n=== CYCLE 9 FINAL · per-marketplace success rate across " + perSku.length + " products ===\n");
  const header = [
    "marketplace",
    "urls",
    "opened",
    "blocked",
    "titles",
    "prices",
    "parseErr",
    "verifiedGBP",
    "convertedIDR",
    "exact",
    "nonMatchPack",
    "comparable",
    "insufficient",
  ];
  console.log(header.join(" · "));
  for (const m of MARKETS) {
    const b = perMkt[m];
    console.log(
      [
        m,
        b.urlsAttempted,
        b.pagesOpened,
        b.pagesBlocked,
        b.titlesExtracted,
        b.pricesExtracted,
        b.priceParseErrors,
        b.verifiedUkGbpPrice,
        b.convertedRegionalPrice + b.sourcingCandidateIdr,
        b.exactMatch,
        b.nonMatchingPack,
        b.comparableAlternative,
        b.insufficientEvidence,
      ].join(" · ")
    );
  }
  console.log("\n--- Block reasons per marketplace ---");
  for (const m of MARKETS) {
    const b = perMkt[m];
    const entries = Object.entries(b.blockReasons).sort((a, b2) => b2[1] - a[1]);
    if (entries.length === 0) continue;
    console.log(m + ": " + entries.map(([r, c]) => `${r}×${c}`).join(", "));
  }
  console.log("\n--- Verified EXACT_MATCH listings with price (ranked by GBP) ---");
  const allExact = MARKETS.flatMap((m) => perMkt[m].exactMatchWithGbpPrice);
  allExact.sort((a, b) => {
    const av = a.gbpConverted || 999999;
    const bv = b.gbpConverted || 999999;
    return av - bv;
  });
  for (const e of allExact) {
    console.log(
      `  ${e.sku} · ${e.marketplace} · £${e.gbpConverted ?? "?"} · ${e.priceClassification} · ${e.title?.slice(0, 80) || "?"}`
    );
    console.log(`    ${e.url}`);
    console.log(`    original: ${e.origPrice}  (${e.origCurrency})`);
  }

  // Write JSON too.
  const out = {
    cycle: 9,
    reportGeneratedAt: new Date().toISOString(),
    skus: skus,
    perMarketplace: perMkt,
    perSku,
  };
  const outPath = path.join(__dirname, ".cycle9-final-report.json");
  await fs.writeFile(outPath, JSON.stringify(out, null, 2), "utf8");
  console.log("\nWrote " + outPath);
}

main().catch((err) => {
  console.error("FATAL:", err);
  process.exit(1);
});
