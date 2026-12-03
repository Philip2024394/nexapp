// tests/e2e-hq-catalogue-c6/cycle9-postprocess.mjs
//
// Deterministic post-process pass. Reads a saved per-SKU batch JSON
// produced by the scanner, re-parses every row's original price with
// the fixed parsePriceAmount/isSilentZeroDefect pair, re-converts to
// GBP via the already-recorded FX rate, and runs the match classifier
// against the manifest's targetSpec. Writes an "-rev" sibling file.
//
// No browser. No network (except reading the cached FX rate already on
// each row). Idempotent.
//
// Usage:
//   node tests/e2e-hq-catalogue-c6/cycle9-postprocess.mjs <inputJson> <outputJson> [--manifest=...]

import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// --- Keep these in sync with scanner (and parser-tests) ---

function detectCurrency(priceText) {
  if (!priceText || typeof priceText !== "string") return "NOT_VISIBLE";
  if (/£/.test(priceText)) return "GBP";
  if (/IDR\s*[\d.,]/i.test(priceText) || /Rp\s*[\d.,]/i.test(priceText))
    return "IDR";
  if (/\$/.test(priceText)) return "USD";
  if (/€/.test(priceText)) return "EUR";
  return "UNKNOWN";
}

function parsePriceAmount(priceText, currency) {
  if (!priceText || typeof priceText !== "string") return null;
  const stripped = priceText.replace(/[£$€]|IDR|Rp|GBP|USD|EUR/gi, " ").trim();
  if (!/\d/.test(stripped)) return null;
  let normalised;
  if (currency === "IDR") {
    const lastComma = stripped.lastIndexOf(",");
    const lastDot = stripped.lastIndexOf(".");
    const lastSep = Math.max(lastComma, lastDot);
    if (lastSep < 0) {
      normalised = stripped.replace(/[^\d.-]/g, "");
    } else {
      const tailMatch = stripped.slice(lastSep + 1).match(/^\d+/);
      const tail = tailMatch ? tailMatch[0] : "";
      const otherSepPresent =
        (lastComma >= 0 && lastDot >= 0) ||
        /[.,].*[.,]/.test(stripped);
      if (tail.length === 3) {
        normalised = stripped.replace(/[.,]/g, "");
      } else if (tail.length === 2 && otherSepPresent) {
        const lastChar = stripped.charAt(lastSep);
        const otherChar = lastChar === "." ? "," : ".";
        normalised = stripped
          .split(otherChar).join("")
          .replace(lastChar, ".");
      } else {
        const asThousand = Number(stripped.replace(/[.,]/g, ""));
        if (Number.isFinite(asThousand) && asThousand >= 100) {
          normalised = stripped.replace(/[.,]/g, "");
        } else {
          const lastChar = stripped.charAt(lastSep);
          const otherChar = lastChar === "." ? "," : ".";
          normalised = stripped
            .split(otherChar).join("")
            .replace(lastChar, ".");
        }
      }
    }
  } else {
    normalised = stripped.replace(/,/g, "");
  }
  const m = normalised.match(/-?\d+(?:\.\d+)?/);
  if (!m) return null;
  const n = Number(m[0]);
  if (!Number.isFinite(n)) return null;
  return n;
}

function isSilentZeroDefect(priceText, currency, amount) {
  if (!priceText || typeof priceText !== "string") return false;
  if (amount === null || amount === undefined) return false;
  if (!/\d/.test(priceText)) return false;
  if (amount === 0) return true;
  if (currency === "IDR") {
    const digitRun = (priceText.match(/\d+/g) || []).reduce(
      (a, b) => a + b.length,
      0
    );
    if (digitRun >= 4 && amount < 100) return true;
    if (digitRun >= 5 && amount < 1000) return true;
  }
  return false;
}

function inferPackQtyFromTitle(title) {
  if (!title || typeof title !== "string") return null;
  const t = title.replace(/[,\n]/g, " ");
  const patterns = [
    /\bpack\s*of\s*(\d{1,3})\b/i,
    /\b(\d{1,3})\s*[- ]?\s*pack\b/i,
    /\bpack\s*(\d{1,3})\b/i,
    /\b(\d{1,3})\s*pk\b/i,
    /\b(\d{1,3})\s*pcs?\b/i,
    /\bset\s*of\s*(\d{1,3})\b/i,
    /\b(\d{1,3})\s*rolls?\b/i,
    /\(\s*(\d{1,3})\s*(?:pack|pcs?|rolls?)\s*\)/i,
    /\bx\s*(\d{1,3})\b/i,
  ];
  for (const re of patterns) {
    const m = t.match(re);
    if (m) {
      const n = parseInt(m[1], 10);
      if (Number.isFinite(n) && n >= 1 && n <= 500) {
        return { qty: n, source: re.source };
      }
    }
  }
  return null;
}

function classifyMatch(targetSpec, title, inferredPack) {
  if (!title || title === "NOT_VISIBLE") {
    return { classification: "INSUFFICIENT_EVIDENCE", reasons: ["no_title"], checksApplied: 0 };
  }
  const reasons = [];
  const t = String(title).toLowerCase();
  let checksApplied = 0;
  const targetPack = Number(targetSpec && targetSpec.pack);
  if (Number.isFinite(targetPack) && inferredPack && inferredPack.qty) {
    checksApplied++;
    if (inferredPack.qty !== targetPack) {
      reasons.push(`pack_mismatch(target=${targetPack},listing=${inferredPack.qty})`);
      return {
        classification: "NON_MATCHING_PACK_QUANTITY",
        reasons,
        inferredPackQty: inferredPack.qty,
        checksApplied,
      };
    }
  }
  if (targetSpec && Number.isFinite(Number(targetSpec.width_mm))) {
    checksApplied++;
    const w = Number(targetSpec.width_mm);
    if (!new RegExp(`\\b${w}\\s*mm\\b|\\b${w}mm\\b`, "i").test(title)) {
      reasons.push(`width_mm_${w}_not_found`);
    }
  }
  if (targetSpec && Number.isFinite(Number(targetSpec.length_m))) {
    checksApplied++;
    const L = Number(targetSpec.length_m);
    if (!new RegExp(`\\b${L}\\s*m\\b|\\b${L}m\\b|\\b${L}\\s*meter|\\b${L}\\s*metre`, "i").test(title)) {
      reasons.push(`length_m_${L}_not_found`);
    }
  }
  if (targetSpec && targetSpec.colour) {
    checksApplied++;
    if (!t.includes(String(targetSpec.colour).toLowerCase())) {
      reasons.push(`colour_${targetSpec.colour}_not_found`);
    }
  }
  if (targetSpec && targetSpec.material) {
    checksApplied++;
    const mat = String(targetSpec.material).toLowerCase();
    const matAlias = mat === "ptfe" ? ["ptfe", "teflon", "thread seal"] : [mat];
    if (!matAlias.some((m) => t.includes(m))) {
      reasons.push(`material_${targetSpec.material}_not_found`);
    }
  }
  if (targetSpec && targetSpec.size_cm) {
    checksApplied++;
    const sz = String(targetSpec.size_cm).toLowerCase().replace(/\s+/g, "");
    const parts = sz.split(/x/);
    if (parts.length === 2) {
      const [a, b] = parts.map((p) => p.replace(/[^\d]/g, ""));
      if (!new RegExp(`${a}\\s*(cm|x)?\\s*x?\\s*${b}`, "i").test(title)) {
        reasons.push(`size_${targetSpec.size_cm}_not_found`);
      }
    }
  }
  if (targetSpec && Number.isFinite(Number(targetSpec.weight_oz))) {
    checksApplied++;
    if (!new RegExp(`\\b${Number(targetSpec.weight_oz)}\\s*oz\\b`, "i").test(title)) {
      reasons.push(`weight_oz_${targetSpec.weight_oz}_not_found`);
    }
  }
  const softFields = [
    { key: "charging", aliases: (v) => [String(v).toLowerCase(), "usb", "rechargeable"] },
    { key: "type", aliases: (v) => [String(v).toLowerCase(), "headlamp", "head torch", "headlight", "head light", "led"] },
    { key: "waterproof", aliases: (v) => [String(v).toLowerCase(), "ipx", "waterproof", "water resistant"] },
    { key: "break_load_kg", aliases: (v) => [`${v}kg`, `${v} kg`] },
    { key: "handle", aliases: (v) => [String(v).toLowerCase(), "wood", "hickory", "wooden"] },
  ];
  for (const sf of softFields) {
    if (targetSpec && targetSpec[sf.key] !== undefined && targetSpec[sf.key] !== null) {
      checksApplied++;
      const aliases = sf.aliases(targetSpec[sf.key]);
      if (!aliases.some((a) => t.includes(String(a).toLowerCase()))) {
        reasons.push(`${sf.key}_${targetSpec[sf.key]}_not_found`);
      }
    }
  }
  if (checksApplied === 0) {
    return {
      classification: "INSUFFICIENT_EVIDENCE",
      reasons: ["no_checkable_target_spec_fields"],
      checksApplied,
    };
  }
  if (reasons.length === 0) {
    return { classification: "EXACT_MATCH", reasons: [], checksApplied };
  }
  return { classification: "COMPARABLE_ALTERNATIVE", reasons, checksApplied };
}

function reclassifyRecord(rec, targetSpec) {
  const originalPrice = rec["10_itemPrice_original"];
  const detected = detectCurrency(originalPrice);
  const amountRaw = parsePriceAmount(originalPrice, detected);
  const parseErr = isSilentZeroDefect(originalPrice, detected, amountRaw);
  const amount = parseErr ? null : amountRaw;
  const title = rec["3_productTitle"];
  const inferredPack = inferPackQtyFromTitle(title);
  const matchResult = targetSpec
    ? classifyMatch(targetSpec, title, inferredPack)
    : { classification: "INSUFFICIENT_EVIDENCE", reasons: ["no_target_spec"] };
  // Preserve FX rate already recorded on the row; just recompute GBP.
  const rate =
    rec.fx && rec.fx.rateAppliedPerGbp
      ? rec.fx.rateAppliedPerGbp
      : detected === "IDR" && rec.fx && rec.fx.source === "open.er-api.com"
        ? 23890.163071 // the rate recorded for 2026-12-02 runs, hard-coded fallback
        : null;
  const convertedGbp =
    detected === "GBP"
      ? amount
      : amount && rate && rate > 0
        ? Math.round((amount / rate) * 100) / 100
        : null;
  const isUk =
    rec["1_marketplace"] === "ebay_uk" || rec["1_marketplace"] === "amazon_uk";
  const isId =
    rec["1_marketplace"] === "shopee_mall_id" ||
    rec["1_marketplace"] === "tokopedia";
  let priceClassification;
  if (rec.accessStatus === "BLOCKED") {
    priceClassification = "BLOCKED";
  } else if (parseErr) {
    priceClassification = "PRICE_PARSE_ERROR";
  } else if (!amount) {
    priceClassification = "NO_PRICE";
  } else if (isUk && detected === "GBP") {
    priceClassification = rec["11b_originalDeliveryAmount"]
      ? "VERIFIED_UK_GBP_PRICE"
      : "VERIFIED_UK_GBP_PRICE_DELIVERY_UNKNOWN";
  } else if (isId && detected === "IDR") {
    priceClassification = "SOURCING_CANDIDATE_IDR";
  } else {
    priceClassification = "CONVERTED_REGIONAL_PRICE";
  }
  return {
    ...rec,
    "9_packQty":
      rec["9_packQty"] === "NOT_VISIBLE" && inferredPack
        ? String(inferredPack.qty)
        : rec["9_packQty"],
    "9b_packQtyInferredFrom": inferredPack ? "title_pattern" : "not_inferred",
    "9c_matchClassification": matchResult.classification,
    "9d_matchReasons": matchResult.reasons,
    "10b_originalCurrency": detected,
    "10c_originalAmount": amount,
    "10d_convertedGbpPrice": convertedGbp,
    priceClassification,
    postprocess: {
      revisedAt: new Date().toISOString(),
      originalPriceClassification: rec.priceClassification,
      originalAmount: rec["10c_originalAmount"],
      originalConvertedGbp: rec["10d_convertedGbpPrice"],
      priceParseError: parseErr,
    },
  };
}

async function main() {
  const [inputPath, outputPath, ...rest] = process.argv.slice(2);
  if (!inputPath || !outputPath) {
    console.error(
      "Usage: node cycle9-postprocess.mjs <inputJson> <outputJson> [--manifest=...]"
    );
    process.exit(2);
  }
  const manifestPath =
    (rest.find((a) => a.startsWith("--manifest=")) || "").replace(
      "--manifest=",
      ""
    ) || path.join(__dirname, "cycle9-manifest.json");
  const manifest = JSON.parse(await fs.readFile(manifestPath, "utf8"));
  const specBySku = Object.fromEntries(
    manifest.products.map((p) => [p.sku, p.targetSpec])
  );
  const data = JSON.parse(await fs.readFile(inputPath, "utf8"));
  const products = (data.products || []).map((p) => {
    const ts = specBySku[p.sku] || null;
    const revise = (rec) => reclassifyRecord(rec, ts);
    return {
      ...p,
      targetSpec: ts,
      results: {
        ebay_uk: (p.results.ebay_uk || []).map(revise),
        amazon_uk: (p.results.amazon_uk || []).map(revise),
        shopee_mall_id: (p.results.shopee_mall_id || []).map(revise),
        tokopedia: (p.results.tokopedia || []).map(revise),
      },
    };
  });
  const out = { ...data, postprocessed: true, revisedAt: new Date().toISOString(), products };
  await fs.writeFile(outputPath, JSON.stringify(out, null, 2), "utf8");
  // Quick summary
  let fixed = 0;
  let parseErrs = 0;
  let exactMatches = 0;
  let comparable = 0;
  let nonMatchingPack = 0;
  for (const p of products) {
    for (const mk of ["ebay_uk", "amazon_uk", "shopee_mall_id", "tokopedia"]) {
      for (const rec of p.results[mk]) {
        if (rec.postprocess.priceParseError) parseErrs++;
        if (
          rec.postprocess.originalAmount !== rec["10c_originalAmount"] &&
          rec["10c_originalAmount"] !== null
        )
          fixed++;
        if (rec["9c_matchClassification"] === "EXACT_MATCH") exactMatches++;
        if (rec["9c_matchClassification"] === "COMPARABLE_ALTERNATIVE") comparable++;
        if (rec["9c_matchClassification"] === "NON_MATCHING_PACK_QUANTITY")
          nonMatchingPack++;
      }
    }
  }
  console.error(
    `Wrote ${outputPath}. prices_fixed=${fixed} parse_errors=${parseErrs} exact=${exactMatches} comparable=${comparable} nonMatchingPack=${nonMatchingPack}`
  );
}

main().catch((err) => {
  console.error("FATAL:", err);
  process.exit(1);
});
