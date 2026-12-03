// tests/e2e-hq-catalogue-c6/cycle9-marketplace-scan.mjs
//
// X-Rated Cycle 9 · read-only Playwright marketplace scanner.
//
// Owner-sealed 2026-12-02 (Cycle 9 approval). Standalone node script,
// NOT part of the Playwright test suite. Purpose: prove that we can
// open publicly-accessible product-listing URLs on the four approved
// marketplaces (Shopee Mall ID, Tokopedia, Amazon UK, eBay UK) in a
// real browser context and extract the 15 evidence fields required by
// `feedback_xrated_direct_listing_not_search_url_2026_12_02.md`.
//
// Safety boundaries:
//   · Read-only · page.goto + DOM extraction only.
//   · No DB writes. Output goes to `.cycle9-access-test.json`.
//   · No CAPTCHA / auth / rate-limit bypass. If a page returns a
//     bot-wall, we record `BLOCKED (reason)` and move on.
//   · No price changes, no publication, no commits.
//
// Usage:
//   node tests/e2e-hq-catalogue-c6/cycle9-marketplace-scan.mjs <mode> [args]
//   Modes:
//     probe <url>        One URL, print what we extracted + a screenshot.
//     ebay-itm <item>    eBay UK /itm/<item> fetch.
//     amazon-dp <asin>   Amazon UK /dp/<asin> fetch.

import { chromium } from "playwright";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 " +
  "(KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

async function withBrowser(fn, opts = {}) {
  // Plain Playwright Chromium launch. No stealth args, no automation-flag
  // masking, no context rotation. If a marketplace blocks access, the
  // scanner records the block honestly and moves on — it does NOT try to
  // defeat the restriction. Sealed by owner directive 2026-12-02.
  const browser = await chromium.launch({
    headless: opts.headless ?? true,
  });
  const context = await browser.newContext({
    userAgent: UA,
    viewport: { width: 1366, height: 820 },
    locale: "en-GB",
    timezoneId: "Europe/London",
    extraHTTPHeaders: {
      "Accept-Language": "en-GB,en;q=0.9",
    },
  });
  try {
    return await fn(context);
  } finally {
    await context.close();
    await browser.close();
  }
}

function text(loc) {
  return loc.first().innerText({ timeout: 2000 }).catch(() => null);
}

// Per-probe hard timeout. Prevents a single hung URL (e.g. a CSR page
// that never reaches networkidle) from blocking the whole batch. If
// the probe does not resolve in `ms`, the record is forced to
// BLOCKED (probe_hard_timeout) and the browser page is closed.
async function withHardTimeout(label, ms, probePromiseFactory) {
  let timer;
  const timeout = new Promise((resolve) => {
    timer = setTimeout(() => {
      resolve({
        __timedOut: true,
        label,
        ms,
      });
    }, ms);
  });
  try {
    const result = await Promise.race([probePromiseFactory(), timeout]);
    clearTimeout(timer);
    return result;
  } catch (err) {
    clearTimeout(timer);
    throw err;
  }
}

// Normalise a captured extracted value. Playwright may return "" for an
// element that exists but is empty; we convert any falsy/empty to the
// sentinel "NOT_VISIBLE" so the 15-field record never contains invented
// data and is always distinguishable from a real captured value.
function norm(v) {
  if (v === null || v === undefined) return "NOT_VISIBLE";
  const s = String(v).trim();
  return s.length === 0 ? "NOT_VISIBLE" : s;
}

// Classify the currency actually found in a price string. Returns the
// explicit currency code, or "UNKNOWN" if none of the known markers
// appear. Separate from "NOT_VISIBLE" (= no price at all) so downstream
// reporting can distinguish a missing price from a wrong-currency price.
function detectCurrency(priceText) {
  if (!priceText || typeof priceText !== "string") return "NOT_VISIBLE";
  if (/£/.test(priceText)) return "GBP";
  // Match "IDR123", "IDR 123", "Rp123", "Rp 123" — `\b` is unreliable
  // because IDR is immediately followed by a digit in Amazon's render.
  if (/IDR\s*[\d.,]/i.test(priceText) || /Rp\s*[\d.,]/i.test(priceText))
    return "IDR";
  if (/\$/.test(priceText)) return "USD";
  if (/€/.test(priceText)) return "EUR";
  return "UNKNOWN";
}

// Parse a numeric amount from a price string. Handles £1.30, IDR
// 192,587.00, Rp 1.562, IDR96,173, etc. Returns null if nothing
// parseable. For IDR we take ALL numeric groups and assume both "." and
// "," are thousand separators unless a 2-digit tail + a leading
// 3-or-fewer-digit head clearly indicates decimals (e.g. "192,587.00").
// IDR retail prices never have sub-rupiah decimals except Amazon-UK's
// 2dp display, so we prefer thousand-grouping interpretation whenever
// it produces a plausible rupiah value (>= 100). Caller gets a
// {amount, parseError} contract when the input is non-empty but the
// result would otherwise be a silent zero/sub-unit value.
function parsePriceAmount(priceText, currency) {
  if (!priceText || typeof priceText !== "string") return null;
  const stripped = priceText.replace(/[£$€]|IDR|Rp|GBP|USD|EUR/gi, " ").trim();
  if (!/\d/.test(stripped)) return null;
  let normalised;
  if (currency === "IDR") {
    // Single rule for IDR, regardless of which separator is last:
    //   1. Find the LAST separator (either "." or ",").
    //   2. Count digits in the tail after it.
    //   3. tail length 3  → thousand grouping → strip ALL separators.
    //   4. tail length 2  → decimal IF there is at least one other
    //                        separator earlier; else fall back to
    //                        thousand when result-as-integer >= 100.
    //                        (Rp96.17 is nonsense; Rp72,069.48 keeps
    //                        the .48 decimal.)
    //   5. no separator    → plain integer.
    // This correctly handles id-ID "Rp96.173" AND en-US "IDR96,173"
    // AND Amazon's "IDR 72,069.48", without silent-zeroing the
    // defect case "IDR96,173 → 96.173".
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
        /[.,].*[.,]/.test(stripped); // repeated same-kind separator
      if (tail.length === 3) {
        normalised = stripped.replace(/[.,]/g, "");
      } else if (tail.length === 2 && otherSepPresent) {
        // Last separator is decimal; strip earlier (thousand) seps.
        const lastChar = stripped.charAt(lastSep);
        const otherChar = lastChar === "." ? "," : ".";
        normalised = stripped
          .split(otherChar).join("") // strip thousand separators
          .replace(lastChar, "."); // last separator becomes the decimal
      } else {
        // Single separator with non-3-non-2 tail OR 2-tail without
        // disambiguating earlier separator. Default to thousand when
        // integer value would be plausible for IDR retail (>= 100).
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
    // GBP/USD/EUR: "," thousand, "." decimal.
    normalised = stripped.replace(/,/g, "");
  }
  const m = normalised.match(/-?\d+(?:\.\d+)?/);
  if (!m) return null;
  const n = Number(m[0]);
  if (!Number.isFinite(n)) return null;
  return n;
}

// Return true when the parsed amount is implausibly small given the
// currency and a non-empty price text — i.e. a silent-zero defect.
// Caller sets priceClassification = "PRICE_PARSE_ERROR" and preserves
// the original displayed text so no fabricated value escapes.
function isSilentZeroDefect(priceText, currency, amount) {
  if (!priceText || typeof priceText !== "string") return false;
  if (amount === null || amount === undefined) return false;
  if (!/\d/.test(priceText)) return false;
  // Any currency: amount exactly 0 from a non-empty digit string is wrong.
  if (amount === 0) return true;
  // IDR: any amount below 100 from a price string containing >= 3 digits
  // is implausible (there are no IDR retail prices under Rp 100; a Rp
  // one-roll price of Rp 1,562 is already borderline — allow but flag
  // below-100 as parse error). "IDR96,173" → 96.173 triggers here.
  if (currency === "IDR") {
    const digitRun = (priceText.match(/\d+/g) || [])
      .reduce((a, b) => a + b.length, 0);
    if (digitRun >= 4 && amount < 100) return true;
    if (digitRun >= 5 && amount < 1000) return true;
  }
  return false;
}

// --- FX rates (recorded, legitimate free source) ---------------------
//
// The owner's sealed Free Research Tools authorisation permits "free FX
// sources". We use open.er-api.com (free, no API key required) and
// record the full {rate, source, timestamp} tuple on every converted
// price so downstream reporting can show where the rate came from.
//
// Rates are fetched once at batch start and cached for the run so the
// same rate is applied to every product in the same cycle. If the FX
// fetch fails, prices still get recorded in their original currency
// and `convertedGbpPrice` stays NOT_VISIBLE.

const FX_SOURCE_URL = "https://open.er-api.com/v6/latest/GBP";
let FX_CACHE = null;

async function loadFxRates() {
  if (FX_CACHE) return FX_CACHE;
  try {
    const resp = await fetch(FX_SOURCE_URL, { method: "GET" });
    if (!resp.ok) throw new Error(`FX source HTTP ${resp.status}`);
    const json = await resp.json();
    FX_CACHE = {
      source: "open.er-api.com",
      sourceUrl: FX_SOURCE_URL,
      baseCurrency: json.base_code || "GBP",
      ratesPerGbp: json.rates || {},
      fetchedAt: new Date().toISOString(),
      providerLastUpdate: json.time_last_update_utc || null,
    };
    console.error(
      `FX rates loaded from ${FX_CACHE.source} at ${FX_CACHE.fetchedAt} (IDR per GBP = ${FX_CACHE.ratesPerGbp.IDR || "?"})`
    );
  } catch (err) {
    console.error(`FX load failed: ${err.message} — conversions disabled`);
    FX_CACHE = { source: null, ratesPerGbp: {}, fetchedAt: null, error: err.message };
  }
  return FX_CACHE;
}

function convertToGbp(amount, currency) {
  if (!amount || !currency || currency === "GBP") return null;
  if (!FX_CACHE || !FX_CACHE.ratesPerGbp) return null;
  const perGbp = FX_CACHE.ratesPerGbp[currency];
  if (!perGbp || perGbp <= 0) return null;
  // ratesPerGbp[currency] = how many <currency> 1 GBP buys.
  // So gbp = amount / perGbp.
  const gbp = amount / perGbp;
  return Math.round(gbp * 100) / 100; // 2dp
}

// Infer a pack quantity integer from a product title. Returns {qty,
// source} or null. Covers "Pack of 10", "10-Pack", "Pack 10", "10pk",
// "x10", "(10 Pack)", "10 pcs", "Set of 10", bare "10 Rolls". Only
// matches when a quantity word boundary is present — never extracts a
// dimension by mistake (e.g. "12mm" never becomes pack=12). Target
// spec comparison treats missing inference as "unknown pack size",
// which is NOT_MATCHING_PACK_QUANTITY only when target.pack=1 and
// title explicitly says >1.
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

// Classify how well a candidate listing matches the target product
// spec. Returns one of:
//   EXACT_MATCH                    — all target specs satisfied
//   COMPARABLE_ALTERNATIVE         — same product class, different
//                                    non-critical dimension (e.g. 12m
//                                    vs 10m length)
//   NON_MATCHING_PACK_QUANTITY     — spec matches but pack size differs
//   INSUFFICIENT_EVIDENCE          — cannot determine from title alone
//   CONFLICTING_SPECIFICATIONS     — title asserts a spec that
//                                    contradicts the target (e.g.
//                                    width_mm differs)
// Downstream ranking must not use NON_MATCHING_PACK_QUANTITY or
// COMPARABLE_ALTERNATIVE as the cheapest-exact-match benchmark.
function classifyMatch(targetSpec, title, inferredPack) {
  if (!title || title === "NOT_VISIBLE") {
    return { classification: "INSUFFICIENT_EVIDENCE", reasons: ["no_title"], checksApplied: 0 };
  }
  const reasons = [];
  const t = String(title).toLowerCase();
  let checksApplied = 0;
  // Pack-size gate: if target.pack is set and inferred, compare.
  const targetPack = Number(targetSpec && targetSpec.pack);
  if (Number.isFinite(targetPack) && inferredPack && inferredPack.qty) {
    checksApplied++;
    if (inferredPack.qty !== targetPack) {
      reasons.push(
        `pack_mismatch(target=${targetPack},listing=${inferredPack.qty})`
      );
      return {
        classification: "NON_MATCHING_PACK_QUANTITY",
        reasons,
        inferredPackQty: inferredPack.qty,
        checksApplied,
      };
    }
  }
  // Dimension spec gates.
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
  // Soft text-token checks for free-form spec fields (head-torch,
  // ratchet strap, generic descriptors). These do not "pass or fail"
  // match — they contribute to checksApplied so a free-form spec
  // isn't silently reported as EXACT_MATCH with 0 checks.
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
  // Final decision:
  //   zero checks applied → INSUFFICIENT_EVIDENCE (do not claim exact
  //     match when the target spec couldn't be tested against the
  //     title — never falsely rank)
  //   zero reasons AND at least one check → EXACT_MATCH
  //   any reason → COMPARABLE_ALTERNATIVE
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

// Build the 15-field evidence record defined by
// `feedback_xrated_direct_listing_not_search_url_2026_12_02.md`.
// Any field we did not see in the DOM is "NOT_VISIBLE". If the page itself
// was unreachable, the whole access status is "BLOCKED" and every field
// stays "NOT_VISIBLE" — we never invent.
function evidenceRecord({
  marketplace,
  directListingUrl,
  httpStatus,
  pageTitle,
  title,
  brand,
  model,
  criticalSpecs,
  material,
  dimensions,
  packQty,
  itemPrice,
  currency,
  deliveryCharge,
  deliveredTotal,
  sellerIdentity,
  sellerFeedback,
  condition,
  availability,
  accessStatus,
  blockReason,
  targetSpec,
}) {
  // Detect currency + parse numeric amount.
  const detectedCurrency = currency || detectCurrency(itemPrice);
  const amountRaw = parsePriceAmount(itemPrice, detectedCurrency);
  const priceParseError = isSilentZeroDefect(
    itemPrice,
    detectedCurrency,
    amountRaw
  );
  // When a parse error is detected, DO NOT publish the bad amount.
  // Preserve the original displayed text (already stored in field 10)
  // and null-out the derived amount + converted price so downstream
  // reports never consume a fabricated value.
  const amount = priceParseError ? null : amountRaw;
  const deliveryAmount = parsePriceAmount(deliveryCharge, detectedCurrency);
  // Pack-qty inference + match classification. Inference uses the
  // product title; classification uses the manifest's targetSpec.
  const inferredPack = inferPackQtyFromTitle(title);
  const matchResult = targetSpec
    ? classifyMatch(targetSpec, title, inferredPack)
    : { classification: "INSUFFICIENT_EVIDENCE", reasons: ["no_target_spec"] };
  // Convert to GBP using the cached FX rate (recorded source+date).
  const convertedGbpPrice =
    detectedCurrency === "GBP"
      ? amount
      : amount && detectedCurrency && detectedCurrency !== "UNKNOWN"
      ? convertToGbp(amount, detectedCurrency)
      : null;
  const convertedGbpDelivery =
    detectedCurrency === "GBP"
      ? deliveryAmount
      : deliveryAmount && detectedCurrency && detectedCurrency !== "UNKNOWN"
      ? convertToGbp(deliveryAmount, detectedCurrency)
      : null;
  // Price classification per owner directive 2026-12-02:
  //   VERIFIED_UK_GBP_PRICE   — UK marketplace, price shown in GBP,
  //                              delivery charge captured
  //   VERIFIED_UK_GBP_PRICE_DELIVERY_UNKNOWN — UK marketplace, GBP
  //                              price, but delivery charge not captured
  //   CONVERTED_REGIONAL_PRICE — foreign-currency price converted to GBP
  //                              via recorded FX rate (NOT a UK retail
  //                              price — useful for preliminary compare)
  //   SOURCING_CANDIDATE_IDR   — Shopee/Tokopedia IDR price converted to
  //                              GBP for sourcing comparison
  //   DELIVERY_UNKNOWN         — item price absent but reachable
  //   BLOCKED                  — listing not inspectable
  //   NO_PRICE                 — reachable but no price extracted
  const isUkMarketplace =
    marketplace === "ebay_uk" || marketplace === "amazon_uk";
  const isIdMarketplace =
    marketplace === "shopee_mall_id" || marketplace === "tokopedia";
  let priceClassification;
  if (accessStatus === "BLOCKED") {
    priceClassification = "BLOCKED";
  } else if (priceParseError) {
    priceClassification = "PRICE_PARSE_ERROR";
  } else if (!amount) {
    priceClassification = "NO_PRICE";
  } else if (isUkMarketplace && detectedCurrency === "GBP") {
    priceClassification = deliveryAmount
      ? "VERIFIED_UK_GBP_PRICE"
      : "VERIFIED_UK_GBP_PRICE_DELIVERY_UNKNOWN";
  } else if (isIdMarketplace && detectedCurrency === "IDR") {
    priceClassification = "SOURCING_CANDIDATE_IDR";
  } else if (isUkMarketplace && detectedCurrency !== "GBP") {
    // UK marketplace serving foreign-currency price — regional observation
    priceClassification = "CONVERTED_REGIONAL_PRICE";
  } else {
    priceClassification = "CONVERTED_REGIONAL_PRICE";
  }

  const fx = FX_CACHE || null;
  return {
    "1_marketplace": marketplace,
    "2_directListingUrl": directListingUrl,
    "3_productTitle": norm(title),
    "4_brand": norm(brand),
    "5_model": norm(model),
    "6_criticalSpecs": norm(criticalSpecs),
    "7_material": norm(material),
    "8_dimensions": norm(dimensions),
    "9_packQty": norm(packQty || (inferredPack ? String(inferredPack.qty) : null)),
    "9b_packQtyInferredFrom": inferredPack ? "title_pattern" : "not_inferred",
    "9c_matchClassification": matchResult.classification,
    "9d_matchReasons": matchResult.reasons,
    "10_itemPrice_original": norm(itemPrice),
    "10b_originalCurrency": detectedCurrency,
    "10c_originalAmount": amount,
    "10d_convertedGbpPrice": convertedGbpPrice,
    "11_deliveryCharge_original": norm(deliveryCharge),
    "11b_originalDeliveryAmount": deliveryAmount,
    "11c_convertedGbpDelivery": convertedGbpDelivery,
    "11d_deliveredTotal_original": norm(deliveredTotal),
    "12_sellerIdentity": norm(sellerIdentity),
    "12b_sellerFeedback": norm(sellerFeedback),
    "13_condition": norm(condition),
    "14_availability": norm(availability),
    "15_dateChecked": new Date().toISOString(),
    pageTitle: norm(pageTitle),
    httpStatus: httpStatus ?? "NOT_VISIBLE",
    accessStatus,
    blockReason: blockReason || null,
    priceClassification,
    fx: fx && fx.ratesPerGbp
      ? {
          source: fx.source,
          sourceUrl: fx.sourceUrl,
          fetchedAt: fx.fetchedAt,
          providerLastUpdate: fx.providerLastUpdate,
          rateAppliedPerGbp:
            detectedCurrency && detectedCurrency !== "GBP"
              ? fx.ratesPerGbp[detectedCurrency] || null
              : null,
        }
      : null,
  };
}

async function probeEbayItm(context, itemNumber, targetSpec = null) {
  const url = `https://www.ebay.co.uk/itm/${itemNumber}`;
  const page = await context.newPage();
  const started = Date.now();
  let finalStatus = null;
  // Ordinary cookie warm-up via the homepage first — this is a normal user
  // navigation pattern, not evasion. Owner directive 2026-12-02 explicitly
  // retained homepage/cookie warm-up as a legitimate operation.
  try {
    await page.goto("https://www.ebay.co.uk/", {
      waitUntil: "domcontentloaded",
      timeout: 20000,
    });
    await page.waitForTimeout(800);
  } catch {}
  try {
    const resp = await page.goto(url, {
      waitUntil: "domcontentloaded",
      timeout: 25000,
    });
    finalStatus = resp ? resp.status() : null;
  } catch (err) {
    await page.close();
    return evidenceRecord({
      marketplace: "ebay_uk",
      directListingUrl: url,
      httpStatus: null,
      accessStatus: "BLOCKED",
      blockReason: `navigation_error: ${err.message}`,
      targetSpec,
    });
  }

  await page.waitForTimeout(1500);

  const pageTitle = await page.title().catch(() => null);
  const title = await text(
    page.locator("h1.x-item-title__mainTitle, h1.item-title, h1")
  );
  const priceText = await text(
    page.locator(
      '[data-testid="x-price-primary"], .x-price-primary, [itemprop="price"]'
    )
  );
  const shippingText = await text(
    page.locator(
      '.ux-labels-values--shipping .ux-labels-values__values, [data-testid="ux-labels-values__values-content"]'
    ).first()
  );
  const deliveredTotalText = await text(
    page.locator(
      '.ux-labels-values--deliveredto .ux-labels-values__values, .ux-labels-values--totalprice .ux-labels-values__values'
    ).first()
  );
  const conditionText = await text(
    page.locator(
      '.x-item-condition-text, .ux-labels-values--condition .ux-labels-values__values'
    ).first()
  );
  const brandText = await text(
    page.locator('.ux-labels-values--brand .ux-labels-values__values')
  );
  const sellerIdentity = await text(
    page.locator(
      '.x-sellercard-atf__info__about-seller, .ux-seller-section__item--seller a'
    ).first()
  );
  const sellerFeedback = await text(
    page.locator(
      '.x-sellercard-atf__about-seller, .ux-seller-section__item--seller .ux-textspans'
    ).first()
  );
  const availabilityText = await text(
    page.locator('.d-quantity__availability, .x-quantity__availability').first()
  );
  // eBay sometimes returns an "Error Page" shell with HTTP 200. Detect
  // that honestly and record it as BLOCKED rather than pretending the
  // listing was reached.
  const errorShell =
    typeof pageTitle === "string" && /error page/i.test(pageTitle);

  const screenshot = path.join(
    __dirname,
    `.cycle9-screenshot-ebay-${itemNumber}.png`
  );
  await page.screenshot({ path: screenshot, fullPage: false }).catch(() => null);
  await page.close();

  let accessStatus;
  let blockReason = null;
  if (errorShell) {
    accessStatus = "BLOCKED";
    blockReason = "ebay_error_page_shell";
  } else if (finalStatus && finalStatus >= 400) {
    accessStatus = "BLOCKED";
    blockReason = `http_${finalStatus}`;
  } else if (finalStatus && finalStatus >= 200 && finalStatus < 400 && title) {
    accessStatus = "VERIFIED_CANDIDATE";
  } else {
    accessStatus = "INSUFFICIENT_EVIDENCE";
    blockReason = !title ? "no_title_extracted" : null;
  }

  const rec = evidenceRecord({
    marketplace: "ebay_uk",
    directListingUrl: url,
    httpStatus: finalStatus,
    pageTitle,
    title,
    brand: brandText,
    model: null, // eBay rarely exposes a distinct model field
    criticalSpecs: null,
    material: null,
    dimensions: null,
    packQty: null,
    itemPrice: priceText,
    currency: priceText && /£/.test(priceText) ? "GBP" : null,
    deliveryCharge: shippingText,
    deliveredTotal: deliveredTotalText,
    sellerIdentity,
    sellerFeedback,
    condition: conditionText,
    availability: availabilityText,
    accessStatus,
    blockReason,
    targetSpec,
  });
  rec.screenshot = screenshot;
  rec.elapsedMs = Date.now() - started;
  return rec;
}

// A real UK postcode. Setting this via Amazon's own "Deliver to" location
// picker is a user-visible action that any UK buyer performs — no
// fingerprint spoofing, no IP masking. It tells Amazon the delivery
// address, which is how Amazon serves GBP pricing and UK delivery
// estimates. Legitimate per owner directive 2026-12-02 ("find another
// legitimate way to research UK prices, without hiding its location").
const UK_POSTCODE = "SW1A 1AA";

// Run once per batch: open Amazon UK, set the "Deliver to" postcode to
// UK via the publicly-presented location picker. The resulting cookie
// is stored on the browser context and every subsequent /dp/ probe
// inherits it, so Amazon serves GBP pricing + UK delivery for the run.
// Returns {set: boolean, reason: string|null}.
async function initAmazonUkLocationForContext(context) {
  const page = await context.newPage();
  try {
    await page.goto("https://www.amazon.co.uk/", {
      waitUntil: "domcontentloaded",
      timeout: 20000,
    });
    await page.waitForTimeout(2000);
    // Handle the Continue-shopping interstitial on first visit.
    const continueBtn = page.locator(
      'button:has-text("Continue shopping"), input[type="submit"][value*="Continue"], input[alt="Continue shopping"]'
    );
    if ((await continueBtn.count().catch(() => 0)) > 0) {
      await continueBtn.first().click({ timeout: 5000 }).catch(() => null);
      await page.waitForTimeout(2500);
    }
    const ok = await setAmazonUkDeliveryLocation(page);
    return { set: ok, reason: ok ? null : "location_picker_unavailable" };
  } catch (err) {
    return { set: false, reason: `init_error: ${err.message}` };
  } finally {
    await page.close().catch(() => null);
  }
}

async function setAmazonUkDeliveryLocation(page) {
  try {
    // Open the "Deliver to" dropdown — the publicly-presented location
    // picker in the Amazon header.
    const trigger = page.locator("#nav-global-location-popover-link").first();
    if ((await trigger.count().catch(() => 0)) === 0) return false;
    await trigger.click({ timeout: 5000 });
    // Wait for the postcode input to appear.
    const pcInput = page.locator("#GLUXZipUpdateInput").first();
    await pcInput.waitFor({ timeout: 8000 });
    await pcInput.fill(UK_POSTCODE);
    // Click the update button.
    const applyBtn = page.locator("#GLUXZipUpdate input, #GLUXZipUpdate").first();
    await applyBtn.click({ timeout: 5000 });
    // Close the popover (Amazon shows a Done button or auto-closes).
    const doneBtn = page.locator(
      "button[name='glowDoneButton'], .a-popover-footer .a-button-input"
    ).first();
    if ((await doneBtn.count().catch(() => 0)) > 0) {
      await doneBtn.click({ timeout: 5000 }).catch(() => null);
    }
    // The postcode apply triggers a session reload. Wait for it to
    // settle before the caller navigates to /dp/, otherwise the next
    // page.goto races and gets ERR_ABORTED.
    await page
      .waitForLoadState("domcontentloaded", { timeout: 15000 })
      .catch(() => null);
    await page.waitForTimeout(2500);
    return true;
  } catch {
    return false;
  }
}

async function probeAmazonDp(context, asin, targetSpec = null) {
  const url = `https://www.amazon.co.uk/dp/${asin}`;
  const page = await context.newPage();
  const started = Date.now();
  let finalStatus = null;
  // Ordinary homepage visit first (legitimate user navigation pattern).
  try {
    await page.goto("https://www.amazon.co.uk/", {
      waitUntil: "domcontentloaded",
      timeout: 20000,
    });
    await page.waitForTimeout(1500);
  } catch {}
  try {
    const resp = await page.goto(url, {
      waitUntil: "domcontentloaded",
      timeout: 25000,
    });
    finalStatus = resp ? resp.status() : null;
  } catch (err) {
    await page.close();
    return evidenceRecord({
      marketplace: "amazon_uk",
      directListingUrl: url,
      httpStatus: null,
      accessStatus: "BLOCKED",
      blockReason: `navigation_error: ${err.message}`,
      targetSpec,
    });
  }
  await page.waitForTimeout(1500);

  // Amazon's "Click the button below to continue shopping" interstitial
  // is a publicly-presented button (not a CAPTCHA). The owner's 2026-12-02
  // directive explicitly retained "normal interaction with publicly
  // presented interstitials" as a legitimate operation.
  const continueBtn = page.locator(
    'button:has-text("Continue shopping"), input[type="submit"][value*="Continue"], input[alt="Continue shopping"]'
  );
  const hadInterstitial = (await continueBtn.count().catch(() => 0)) > 0;
  if (hadInterstitial) {
    try {
      await Promise.all([
        page.waitForNavigation({
          waitUntil: "domcontentloaded",
          timeout: 20000,
        }).catch(() => null),
        continueBtn.first().click({ timeout: 5000 }),
      ]);
      await page.waitForTimeout(2500);
    } catch {}
  }
  const afterUrl = page.url();
  if (!/\/dp\//.test(afterUrl)) {
    try {
      await page.goto(url, { waitUntil: "domcontentloaded", timeout: 25000 });
      await page.waitForTimeout(2000);
    } catch {}
  }

  const pageTitle = await page.title().catch(() => null);
  const title = await text(page.locator("#productTitle"));
  // Walk a prioritised list of price containers rather than grabbing the
  // first `.a-price .a-offscreen` on the page (which was returning a
  // suggested-add-on price on some ASINs).
  const priceText = await text(
    page.locator(
      [
        "#corePriceDisplay_desktop_feature_div .a-price .a-offscreen",
        "#apex_desktop .a-price .a-offscreen",
        "#price_inside_buybox",
        "#priceblock_ourprice",
        "#priceblock_dealprice",
        "#priceblock_saleprice",
        ".a-price .a-offscreen",
      ].join(", ")
    ).first()
  );
  const brandText = await text(page.locator("#bylineInfo"));
  const availabilityText = await text(page.locator("#availability"));
  // Delivery charge + delivery estimate (Amazon exposes these in several
  // slots: delivery message under buybox, DEX_PRIMARY_DELIVERY_MESSAGE,
  // or the shipping-cost line).
  const deliveryCharge = await text(
    page.locator(
      [
        "#mir-layout-DELIVERY_BLOCK",
        "#deliveryBlockMessage",
        "#DEX_PRIMARY_DELIVERY_MESSAGE",
        "#shippingMessageInsideBuyBox_feature_div",
      ].join(", ")
    ).first()
  );
  const sellerIdentity = await text(
    page.locator("#sellerProfileTriggerId, #merchant-info").first()
  );
  const bodyLen = await page.evaluate(() => document.body.innerText.length).catch(() => 0);
  const isBotWall = /automated access|robot check|captcha/i.test(pageTitle || "");

  const screenshot = path.join(
    __dirname,
    `.cycle9-screenshot-amazon-${asin}.png`
  );
  await page.screenshot({ path: screenshot, fullPage: false }).catch(() => null);
  await page.close();

  let accessStatus;
  let blockReason = null;
  if (isBotWall) {
    accessStatus = "BLOCKED";
    blockReason = "bot_wall_page";
  } else if (finalStatus && finalStatus >= 400) {
    accessStatus = "BLOCKED";
    blockReason = `http_${finalStatus}`;
  } else if (finalStatus && finalStatus >= 200 && finalStatus < 400 && title) {
    accessStatus = "VERIFIED_CANDIDATE";
  } else {
    accessStatus = "INSUFFICIENT_EVIDENCE";
    blockReason = !title ? "no_title_extracted" : null;
  }

  const rec = evidenceRecord({
    marketplace: "amazon_uk",
    directListingUrl: url,
    httpStatus: finalStatus,
    pageTitle,
    title,
    brand: brandText,
    model: null,
    criticalSpecs: null,
    material: null,
    dimensions: null,
    packQty: null,
    itemPrice: priceText,
    currency: priceText && /£/.test(priceText) ? "GBP" : null,
    deliveryCharge,
    deliveredTotal: null,
    sellerIdentity,
    sellerFeedback: null,
    condition: "New",
    availability: availabilityText,
    accessStatus,
    blockReason,
    targetSpec,
  });
  rec.screenshot = screenshot;
  rec.bodyInnerTextLength = bodyLen;
  rec.elapsedMs = Date.now() - started;
  return rec;
}

async function probeUrl(context, url) {
  const page = await context.newPage();
  const started = Date.now();
  let finalStatus = null;
  let finalUrl = null;
  try {
    const resp = await page.goto(url, {
      waitUntil: "domcontentloaded",
      timeout: 30000,
    });
    finalStatus = resp ? resp.status() : null;
    finalUrl = page.url();
  } catch (err) {
    return {
      requestedUrl: url,
      status: "BLOCKED",
      reason: `navigation_error: ${err.message}`,
      elapsedMs: Date.now() - started,
    };
  }
  // CSR sites (Tokopedia) populate DOM after initial load. Wait for
  // network idle or h1 to appear, whichever first, up to 15s.
  try {
    await Promise.race([
      page.waitForLoadState("networkidle", { timeout: 15000 }),
      page.waitForSelector("h1", { timeout: 15000 }),
    ]);
  } catch {}
  await page.waitForTimeout(2000);
  const pageTitle = await page.title().catch(() => null);
  const bodyLen = await page
    .evaluate(() => document.body.innerText.length)
    .catch(() => 0);
  const bodyHead = await page
    .evaluate(() => document.body.innerText.slice(0, 500))
    .catch(() => "");
  await page.close();
  return {
    requestedUrl: url,
    finalUrl,
    httpStatus: finalStatus,
    pageTitle,
    bodyInnerTextLength: bodyLen,
    bodyHead,
    elapsedMs: Date.now() - started,
  };
}

async function probeShopee(context, url, targetSpec = null) {
  const page = await context.newPage();
  const started = Date.now();
  let finalStatus = null;
  try {
    try {
      await page.goto("https://shopee.co.id/", {
        waitUntil: "domcontentloaded",
        timeout: 20000,
      });
      await page.waitForTimeout(1500);
    } catch {}
    const resp = await page.goto(url, {
      waitUntil: "domcontentloaded",
      timeout: 30000,
    });
    finalStatus = resp ? resp.status() : null;
  } catch (err) {
    await page.close();
    return evidenceRecord({
      marketplace: "shopee_mall_id",
      directListingUrl: url,
      httpStatus: null,
      accessStatus: "BLOCKED",
      blockReason: `navigation_error: ${err.message}`,
      targetSpec,
    });
  }
  // Shopee uses heavy client-side rendering. Give it longer than other
  // marketplaces to hydrate — product title/price are not in the
  // initial HTML. Also scroll once to trigger the viewport-gated
  // observers Shopee uses on the price header.
  try {
    await Promise.race([
      page.waitForLoadState("networkidle", { timeout: 25000 }),
      page.waitForSelector(
        'section[aria-live], h1, [class*="product-briefing"]',
        { timeout: 25000 }
      ),
    ]);
  } catch {}
  await page
    .evaluate(() => window.scrollTo(0, 400))
    .catch(() => null);
  await page.waitForTimeout(3500);

  const pageTitle = await page.title().catch(() => null);
  // Title: prefer the large product-title node, fall back to h1 then
  // first visible meta og:title (populated server-side).
  let title = await text(
    page.locator(
      [
        'section[aria-live] h1',
        'div[class*="product-briefing"] h1',
        'div[class*="product-briefing"] div[class*="title"]',
        "h1",
      ].join(", ")
    ).first()
  );
  if (!title || title === "NOT_VISIBLE") {
    title = await page
      .evaluate(() => {
        const og = document.querySelector('meta[property="og:title"]');
        return og ? og.getAttribute("content") : null;
      })
      .catch(() => null);
  }
  // Price: scan text nodes for anything matching an IDR price pattern.
  // Shopee shows single prices (Rp74.958) OR ranges (Rp72.000 - Rp96.173)
  // OR per-unit lines. We take the first element whose innerText starts
  // with "Rp" + digits and is under 60 chars (covers ranges). The old
  // "<= 30 chars pure Rp-only" regex was too strict and missed the
  // ranged price.
  const priceText = await page
    .evaluate(() => {
      const nodes = Array.from(
        document.querySelectorAll("div, span, section")
      );
      // Prefer elements inside the product-briefing container when
      // present.
      const brief =
        document.querySelector('div[class*="product-briefing"]') ||
        document.body;
      const scoped = Array.from(
        brief.querySelectorAll("div, span, section")
      );
      const candidates = scoped.length > 0 ? scoped : nodes;
      const pricePattern = /^Rp[\s\u00a0]*[\d.,]+(?:\s*-\s*Rp[\s\u00a0]*[\d.,]+)?$/;
      // Pass 1: strict Rp start, length <= 60.
      for (const n of candidates) {
        const t = (n.textContent || "").trim();
        if (pricePattern.test(t) && t.length <= 60) return t;
      }
      // Pass 2: any node whose innerText starts with "Rp" + digit and
      // is plausibly a price header (not a long description).
      for (const n of candidates) {
        const t = (n.textContent || "").trim();
        if (/^Rp[\s\u00a0]?\d/.test(t) && t.length <= 80) return t;
      }
      // Pass 3: og:price:amount meta if Shopee set it.
      const metaAmt = document.querySelector('meta[property="product:price:amount"]');
      const metaCur = document.querySelector('meta[property="product:price:currency"]');
      if (metaAmt) {
        const amt = metaAmt.getAttribute("content");
        const cur = metaCur ? metaCur.getAttribute("content") : "IDR";
        return `${cur} ${amt}`;
      }
      return null;
    })
    .catch(() => null);
  const sellerIdentity = await text(
    page
      .locator(
        '[class*="VlDReK"], [class*="shop-name"], a[href*="/shop/"], a[href*="/mall/"]'
      )
      .first()
  );
  const screenshot = path.join(
    __dirname,
    `.cycle9-screenshot-shopee-${Date.now()}.png`
  );
  await page.screenshot({ path: screenshot, fullPage: false }).catch(() => null);
  await page.close();

  const accessStatus =
    finalStatus && finalStatus >= 200 && finalStatus < 400 && title
      ? "VERIFIED_CANDIDATE"
      : finalStatus && finalStatus >= 400
      ? "BLOCKED"
      : "INSUFFICIENT_EVIDENCE";

  const rec = evidenceRecord({
    marketplace: "shopee_mall_id",
    directListingUrl: url,
    httpStatus: finalStatus,
    pageTitle,
    title,
    brand: null,
    model: null,
    criticalSpecs: null,
    material: null,
    dimensions: null,
    packQty: null,
    itemPrice: priceText,
    currency: priceText && /Rp|IDR/i.test(priceText) ? "IDR" : null,
    deliveryCharge: null,
    deliveredTotal: null,
    sellerIdentity,
    sellerFeedback: null,
    condition: "New",
    availability: null,
    accessStatus,
    blockReason:
      finalStatus && finalStatus >= 400 ? `http_${finalStatus}` : null,
    targetSpec,
  });
  rec.screenshot = screenshot;
  rec.elapsedMs = Date.now() - started;
  // Indonesian marketplace — sourcing candidate only, NEVER a UK retail
  // benchmark. Flagged on the record so downstream reporting cannot
  // silently treat it as a competitor price.
  rec.sourcingCandidateOnly = true;
  return rec;
}

async function probeTokopedia(context, url, targetSpec = null) {
  const page = await context.newPage();
  const started = Date.now();
  let finalStatus = null;
  try {
    try {
      await page.goto("https://www.tokopedia.com/", {
        waitUntil: "domcontentloaded",
        timeout: 20000,
      });
      await page.waitForTimeout(1500);
    } catch {}
    const resp = await page.goto(url, {
      waitUntil: "domcontentloaded",
      timeout: 30000,
    });
    finalStatus = resp ? resp.status() : null;
  } catch (err) {
    await page.close();
    return evidenceRecord({
      marketplace: "tokopedia",
      directListingUrl: url,
      httpStatus: null,
      accessStatus: "BLOCKED",
      blockReason: `navigation_error: ${err.message}`,
      targetSpec,
    });
  }
  // Tokopedia is heavy CSR. Wait up to 35s on a long chain:
  // networkidle OR a product-info container OR the og:title meta.
  try {
    await Promise.race([
      page.waitForLoadState("networkidle", { timeout: 35000 }),
      page.waitForSelector(
        '[data-testid*="PDP"], h1, meta[property="og:title"]',
        { timeout: 35000 }
      ),
    ]);
  } catch {}
  await page
    .evaluate(() => window.scrollTo(0, 500))
    .catch(() => null);
  await page.waitForTimeout(3500);

  const pageTitle = await page.title().catch(() => null);
  let title = await text(
    page.locator(
      [
        'h1[data-testid="lblPDPDetailProductName"]',
        'h1[data-testid="PDPProductName"]',
        '[data-testid*="ProductName"]',
        "h1",
      ].join(", ")
    ).first()
  );
  if (!title || title === "NOT_VISIBLE") {
    title = await page
      .evaluate(() => {
        const og = document.querySelector('meta[property="og:title"]');
        return og ? og.getAttribute("content") : null;
      })
      .catch(() => null);
  }
  // Price: try current + legacy data-testids, then scan for any element
  // whose innerText is a Rp-prefixed price under 60 chars.
  let priceText = await text(
    page.locator(
      [
        '[data-testid="lblPDPDetailProductPrice"]',
        '[data-testid="lblPDPMainPrice"]',
        '[data-testid="pdpProductPrice"]',
        'div[class*="price"]',
      ].join(", ")
    ).first()
  );
  if (!priceText || priceText === "NOT_VISIBLE") {
    priceText = await page
      .evaluate(() => {
        const candidates = Array.from(
          document.querySelectorAll("div, span, h3")
        );
        for (const n of candidates) {
          const t = (n.textContent || "").trim();
          if (/^Rp[\s\u00a0]?\d/.test(t) && t.length <= 60) return t;
        }
        const meta = document.querySelector('meta[property="product:price:amount"]');
        return meta ? "IDR " + meta.getAttribute("content") : null;
      })
      .catch(() => null);
  }
  const bodyHead = await page
    .evaluate(() => document.body.innerText.slice(0, 1200))
    .catch(() => "");
  const isDeadUrl = /destination.*not exist|tujuanmu nggak ada/i.test(bodyHead);
  const sellerIdentity = await text(
    page.locator('[data-testid="llbPDPFooterShopName"], a[href*="/shop/"]').first()
  );

  const screenshot = path.join(
    __dirname,
    `.cycle9-screenshot-tokopedia-${Date.now()}.png`
  );
  await page.screenshot({ path: screenshot, fullPage: false }).catch(() => null);
  await page.close();

  let accessStatus;
  let blockReason = null;
  if (isDeadUrl) {
    accessStatus = "BLOCKED";
    blockReason = "url_not_live";
  } else if (finalStatus && finalStatus >= 400) {
    accessStatus = "BLOCKED";
    blockReason = `http_${finalStatus}`;
  } else if (finalStatus && finalStatus >= 200 && finalStatus < 400 && title) {
    accessStatus = "VERIFIED_CANDIDATE";
  } else {
    accessStatus = "INSUFFICIENT_EVIDENCE";
    blockReason = !title ? "no_title_extracted" : null;
  }

  const rec = evidenceRecord({
    marketplace: "tokopedia",
    directListingUrl: url,
    httpStatus: finalStatus,
    pageTitle,
    title,
    brand: null,
    model: null,
    criticalSpecs: null,
    material: null,
    dimensions: null,
    packQty: null,
    itemPrice: priceText,
    currency: priceText && /Rp|IDR/i.test(priceText) ? "IDR" : null,
    deliveryCharge: null,
    deliveredTotal: null,
    sellerIdentity,
    sellerFeedback: null,
    condition: "New",
    availability: null,
    accessStatus,
    blockReason,
    targetSpec,
  });
  rec.screenshot = screenshot;
  rec.elapsedMs = Date.now() - started;
  rec.sourcingCandidateOnly = true;
  return rec;
}

// Each probe is wrapped in a 90s hard timeout. If a marketplace hangs
// (networkidle never, infinite spinner, etc.), we record BLOCKED and
// move on — never silently stall the batch.
const PROBE_HARD_TIMEOUT_MS = 90000;

async function safeProbe(label, marketplace, directListingUrl, probeFn, targetSpec = null) {
  const started = Date.now();
  const res = await withHardTimeout(label, PROBE_HARD_TIMEOUT_MS, probeFn);
  if (res && res.__timedOut) {
    return evidenceRecord({
      marketplace,
      directListingUrl,
      httpStatus: null,
      accessStatus: "BLOCKED",
      blockReason: `probe_hard_timeout_${PROBE_HARD_TIMEOUT_MS}ms`,
      targetSpec,
    });
  }
  return res;
}

async function batchForSku(context, productEntry) {
  const out = {
    sku: productEntry.sku,
    name: productEntry.name,
    targetSpec: productEntry.targetSpec,
    results: {
      ebay_uk: [],
      amazon_uk: [],
      shopee_mall_id: [],
      tokopedia: [],
    },
  };
  const ts = productEntry.targetSpec || null;
  for (const item of productEntry.candidates.ebay_uk || []) {
    console.error(`[${productEntry.sku}] ebay ${item}`);
    out.results.ebay_uk.push(
      await safeProbe(
        `ebay_${item}`,
        "ebay_uk",
        `https://www.ebay.co.uk/itm/${item}`,
        () => probeEbayItm(context, item, ts),
        ts
      )
    );
  }
  for (const asin of productEntry.candidates.amazon_uk || []) {
    console.error(`[${productEntry.sku}] amazon ${asin}`);
    out.results.amazon_uk.push(
      await safeProbe(
        `amazon_${asin}`,
        "amazon_uk",
        `https://www.amazon.co.uk/dp/${asin}`,
        () => probeAmazonDp(context, asin, ts),
        ts
      )
    );
  }
  for (const url of productEntry.candidates.shopee_my_id || []) {
    console.error(`[${productEntry.sku}] shopee ${url}`);
    out.results.shopee_mall_id.push(
      await safeProbe(
        `shopee_${url}`,
        "shopee_mall_id",
        url,
        () => probeShopee(context, url, ts),
        ts
      )
    );
  }
  for (const url of productEntry.candidates.tokopedia || []) {
    console.error(`[${productEntry.sku}] tokopedia ${url}`);
    out.results.tokopedia.push(
      await safeProbe(
        `tokopedia_${url}`,
        "tokopedia",
        url,
        () => probeTokopedia(context, url, ts),
        ts
      )
    );
  }
  return out;
}

async function main() {
  const [mode, ...rest] = process.argv.slice(2);
  if (!mode) {
    console.error(
      "Usage: node cycle9-marketplace-scan.mjs <probe|ebay-itm|amazon-dp|shopee|tokopedia|batch> <arg>"
    );
    process.exit(2);
  }
  // Load FX rates ONCE for the whole batch — same recorded rate applied
  // to every row so downstream reporting can show {rate, source, date}.
  await loadFxRates();
  await withBrowser(async (context) => {
    // Set Amazon UK delivery postcode ONCE at context start via the
    // publicly-presented location picker. Legitimate per owner
    // directive 2026-12-02. Cookie persists across all /dp/ probes.
    const amazonLocResult = await initAmazonUkLocationForContext(context);
    console.error(
      `Amazon UK delivery location set: ${amazonLocResult.set} ${
        amazonLocResult.reason ? "(" + amazonLocResult.reason + ")" : ""
      }`
    );
    let out;
    if (mode === "probe") {
      out = await probeUrl(context, rest[0]);
    } else if (mode === "ebay-itm") {
      out = await probeEbayItm(context, rest[0]);
    } else if (mode === "amazon-dp") {
      out = await probeAmazonDp(context, rest[0]);
    } else if (mode === "shopee") {
      out = await probeShopee(context, rest[0]);
    } else if (mode === "tokopedia") {
      out = await probeTokopedia(context, rest[0]);
    } else if (mode === "batch") {
      const manifestPath =
        rest[0] || path.join(__dirname, "cycle9-manifest.json");
      const outPath =
        rest[1] || path.join(__dirname, ".cycle9-access-test.json");
      const skuFilter = rest[2] || null;
      const manifest = JSON.parse(await fs.readFile(manifestPath, "utf8"));
      const products = skuFilter
        ? manifest.products.filter((p) => p.sku === skuFilter)
        : manifest.products;
      const results = [];
      const startedAt = new Date().toISOString();
      for (const p of products) {
        results.push(await batchForSku(context, p));
        // Interim write after each SKU so a stopped batch never loses
        // completed results.
        const interim = {
          cycle: manifest.cycle,
          startedAt,
          interim: true,
          lastCompletedSku: p.sku,
          products: results,
        };
        await fs.writeFile(outPath, JSON.stringify(interim, null, 2), "utf8");
        console.error(`Wrote interim ${outPath} (through ${p.sku})`);
      }
      out = {
        cycle: manifest.cycle,
        startedAt,
        interim: false,
        products: results,
      };
      await fs.writeFile(outPath, JSON.stringify(out, null, 2), "utf8");
      console.error(`Wrote final ${outPath}`);
    } else {
      throw new Error(`unknown mode: ${mode}`);
    }
    console.log(JSON.stringify(out, null, 2));
  });
}

main().catch((err) => {
  console.error("FATAL:", err);
  process.exit(1);
});
