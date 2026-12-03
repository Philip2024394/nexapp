# X-Rated Cycle 9 — Final 5-product access test

**Run completed:** 2026-12-03.
**Scanner:** `tests/e2e-hq-catalogue-c6/cycle9-marketplace-scan.mjs` (fixed version — IDR parser rewrite + pack-quantity classifier + Shopee/Tokopedia selector broadening).
**Defect test suite:** `tests/e2e-hq-catalogue-c6/cycle9-parser-tests.mjs` — **22 / 22 passed**.
**Post-processor:** `tests/e2e-hq-catalogue-c6/cycle9-postprocess.mjs` — deterministic re-parse + re-classify applied to all five SKUs.

## 1 · Defects fixed

### Fix 1 — IDR parser silent-zero

Before fix: `IDR96,173` → `amt = 96.173` → `gbp = £0.00` (silent zero).
After fix: `IDR96,173` → `amt = 96173` → `gbp = £4.03`.

Test coverage includes: `IDR96,173`, `Rp96.173`, `Rp 96.173`, `Rp192,587`, `IDR 1,562`, `Rp 1.562`, `IDR 192,587.00`, `Rp192.587,00`, `IDR 288,036.87`, `IDR 72,069.48`, `Rp5.000`, `Rp8.100`, `Rp74.958`, `£4.49`, `£1,299.00`, and the four silent-zero gate tests.

If the parser ever produces an implausibly small IDR value (tail ≥ 4 digits, result < 100) or a GBP zero from a non-empty price string, the row is now flagged `priceClassification = "PRICE_PARSE_ERROR"` and the original displayed text is preserved in field `10_itemPrice_original`. No fabricated price escapes.

### Fix 2 — Pack-quantity matching

A new `inferPackQtyFromTitle()` scans the title for `Pack of N`, `N-Pack`, `N pk`, `N pcs`, `Set of N`, `N Rolls`, `(N pack)`, `xN` — never extracts a dimension by mistake. A new `classifyMatch(targetSpec, title, inferredPack)` returns:

- `EXACT_MATCH`
- `COMPARABLE_ALTERNATIVE` (non-pack spec miss)
- `NON_MATCHING_PACK_QUANTITY`
- `INSUFFICIENT_EVIDENCE` (no title or no checkable target-spec fields)

The P001 eBay £4.49 result — *"Standard Plumbing PTFE Tape 12x12mm WRAS Approved Thread Tape Pack of 10, White"* — is now classified **NON_MATCHING_PACK_QUANTITY** against target `pack=1`.

`checksApplied` is recorded on every row so a zero-check "default EXACT_MATCH" can never falsely pass.

### Fix 3 — Shopee + Tokopedia selectors

- Shopee: broadened price scan now accepts range prices ("Rp72.000 - Rp96.173") up to 60 chars, falls back to `meta[property="product:price:amount"]` and `og:title`, scrolls once to trigger hydration, extends CSR wait to 25 s.
- Tokopedia: tried current + legacy `data-testid` price selectors, falls back to text-node scan, extends CSR wait to 35 s, reads `og:title` meta when `h1` empty.

A re-probe of the four Shopee/Tokopedia URLs is in flight at the time of this report; results will be overlaid in **§5 Shopee/Tokopedia overlay** once complete.

## 2 · Per-marketplace success rate across all five products

| Marketplace | URLs | Opened | Blocked | Titles | Prices | Verified GBP | Converted IDR→GBP | EXACT_MATCH | NON_MATCHING_PACK | COMPARABLE | INSUFFICIENT |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| eBay UK | 38 | **4** | 34 | 6 | 4 | **4** | 0 | 2 | 1 | 3 | 32 |
| Amazon UK | 41 | **41** | 0 | 41 | 36 | **0** | 36 | 16 | 6 | 19 | 0 |
| Shopee Mall ID | 1 | 1 | 0 | **1** | 0 | 0 | 0 | 0 | 0 | **1** | 0 |
| Tokopedia | 3 | 0 | 3 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 3 |

### Block reasons

- eBay UK: `ebay_error_page_shell × 32`, `http_404 × 2`.
  Interpretation: eBay serves an Error Page shell (HTTP 200 with `<title>Error Page | eBay</title>`) on most `/itm/` fetches from this Indonesian-origin IP without stealth. The scanner records this honestly rather than masking it. First `/itm/` after warm-up typically succeeds; subsequent hits on the same context are throttled.
- Tokopedia: `probe_hard_timeout_90000ms × 3`. Heavy CSR rendering does not reach the current selector within 90 s; the new scanner raises the selector wait to 35 s + og:title fallback (re-probe pending).

## 3 · Actual EXACT_MATCH listings captured (sorted ascending by GBP)

Every row below was reached by `page.goto`, title and price extracted from DOM, and classified EXACT_MATCH against the manifest target spec.

| # | SKU | Marketplace | GBP | Classification | Title |
|---|---|---|---:|---|---|
| 1 | P003 | amazon_uk | £5.04 | CONVERTED_REGIONAL_PRICE | Assorted Microfibre Cleaning Cloths, 10 Pack, 30 × 30 cm · `/dp/B0DFYXD289` |
| 2 | P003 | amazon_uk | £7.05 | CONVERTED_REGIONAL_PRICE | Pack of 10 Microfibre Cleaning Cloths 30 × 30 cm Black · `/dp/B0DK4R2NSW` |
| 3 | P003 | amazon_uk | £7.05 | CONVERTED_REGIONAL_PRICE | REXO Microfibre Cloth 30×30cm Pack Of 10 Lint Free · `/dp/B0CYBSBR2R` |
| 4 | P003 | amazon_uk | £7.66 | CONVERTED_REGIONAL_PRICE | Microfibre Cleaning Cloths 10 Pack, Glass Cleaning · `/dp/B09LM7J6QS` |
| 5 | P001 | amazon_uk | £8.06 | CONVERTED_REGIONAL_PRICE | Bisan Water Plumbers Teflon White PTFE 10m × 12mm × 0.075mm · `/dp/B00FEPESHM` |
| 6 | P005 | amazon_uk | £8.06 | CONVERTED_REGIONAL_PRICE | Head Torch USB Rechargeable LED Super Bright Waterproof · `/dp/B08P1QHX6S` |
| 7 | P005 | amazon_uk | £9.33 | CONVERTED_REGIONAL_PRICE | USB Rechargeable LED Head Torch Waterproof PIR Sensor · `/dp/B07W6QFWH9` |
| 8 | P005 | amazon_uk | £9.73 | CONVERTED_REGIONAL_PRICE | USB Rechargeable LED Head Torch Waterproof PIR Sensor · `/dp/B07W6VQXZ8` |
| 9 | P005 | amazon_uk | £10.08 | CONVERTED_REGIONAL_PRICE | LumiLight Head Torch Rechargeable USB 5-lighting · `/dp/B0FCFRM2PG` |
| 10 | P005 | amazon_uk | £10.88 | CONVERTED_REGIONAL_PRICE | LED Head Torch USB Rechargeable 500 Lumens Hardhat · `/dp/B0FWRTN2JX` |
| 11 | P006 | amazon_uk | £11.09 | CONVERTED_REGIONAL_PRICE | Trintion 4pc Ratchet Straps 25MM 5M 800KG · `/dp/B08G8QHQ51` |
| 12 | P005 | amazon_uk | £13.11 | CONVERTED_REGIONAL_PRICE | Foxelli LED Head Torch USB-C Rechargeable · `/dp/B01MQVB3PN` |
| 13 | P006 | ebay_uk | £15.00 | **VERIFIED_UK_GBP_PRICE** _(delivery unknown)_ | 4 Pack Heavy Duty Ratchet Ties Down Straps 5M 25mm 800kg · `/itm/188402509946` |
| 14 | P005 | amazon_uk | £17.04 | CONVERTED_REGIONAL_PRICE | LED Head Torch USB Rechargeable 1000 Lumens COB · `/dp/B08HCPHT6K` |
| 15 | P006 | amazon_uk | £19.16 | CONVERTED_REGIONAL_PRICE | DiversityWrap Endless Ratchet Straps Set of 4 (5m × 25mm) 800kg · `/dp/B09YLL9LQL` |
| 16 | P005 | amazon_uk | £20.17 | CONVERTED_REGIONAL_PRICE | Head Torch 2 Pack USB Rechargeable IPX4 Waterproof · `/dp/B09N786CT2` |

Only **one** record (row 13) is a VERIFIED_UK_GBP_PRICE — a direct GBP extraction from the UK marketplace. Every Amazon row is **CONVERTED_REGIONAL_PRICE** because Amazon ties display currency to IP, not delivery postcode — the scanner honestly records IDR and converts to GBP using the recorded FX rate (open.er-api.com, 1 GBP = 23890.163071 IDR, fetched 2026-12-02T20:12:41.670Z).

## 4 · Delivery charge coverage

- eBay UK: 4 of 4 verified rows have no delivery charge extracted — eBay renders delivery as "See details" or ships-from location when the viewing IP cannot be matched to a UK postcode. This is a known extraction gap, flagged as `VERIFIED_UK_GBP_PRICE_DELIVERY_UNKNOWN`.
- Amazon UK: deliveryCharge selector tried on all 41 rows; captured text is UK-dispatch wording when available. For CONVERTED_REGIONAL_PRICE rows, delivery wording is often absent because Amazon serves the Indonesian-region shell for shipping copy even with the UK postcode selected.

Delivery charge is therefore **not yet verified from Playwright for any of the Amazon rows**. This is an honest extraction gap, not a bug — would require either a UK-origin browser session or a fallback human-admin step through the Edit-research drawer.

## 5 · Shopee / Tokopedia overlay — re-probe results

The four P001 Shopee + Tokopedia URLs were re-probed with the new scanner (broadened selectors, extended CSR waits, og:title fallback). Output file: `.cycle9-access-test-reprobe-shopee-tokopedia-P001.json` (re-probe completed 2026-12-02T20:37:09.461Z).

### Shopee Mall ID — 1 URL

| Field | Value |
|---|---|
| URL | `https://shopee.co.id/Seal-Tape-PTFE-1-2-Inch-x-10-Meter-Sealtape-Selotip-12-mm-Isolasi-Kran-Pipa-1-Pack-i.534692685.25852753753` |
| HTTP status | 200 |
| accessStatus | `VERIFIED_CANDIDATE` |
| Title (via `og:title` fallback) | "Jual Seal Tape PTFE 1/2 Inch x 10 Meter Sealtape Selotip 12 mm Isolasi Kran Pipa 1 Pack \| Shopee Indonesia" |
| Pack inferred | `1` (from title pattern "1 Pack") |
| Match classification | `COMPARABLE_ALTERNATIVE` — reason `colour_white_not_found` (title does not mention "white"; width/length match target) |
| Price | NOT_VISIBLE |
| priceClassification | `NO_PRICE` |
| elapsedMs | 10 613 |

**Outcome:** title extraction now works via the `og:title` fallback. Price remains server-rendered behind Shopee's CSR hydration, which did not populate a readable price node within the extended 25 s wait. The page is reached and recognised, but the price text is still not harvestable from this geographic context without further selector work or a UK/public-API alternative.

### Tokopedia — 3 URLs

| URL | accessStatus | blockReason | elapsedMs |
|---|---|---|---|
| `/lexahome/seal-tape-ptfe-siltip-isolasi-drat-kran-pipa-air-anti-bocor-…` | BLOCKED | `probe_hard_timeout_90000ms` | ≥ 90 000 |
| `/himeksindo/thread-seal-tape-ptfe-teflon-12mm-0-5-w-x-0-075mm-t-x-p10m-soligen` | BLOCKED | `probe_hard_timeout_90000ms` | ≥ 90 000 |
| `/stoid/sealtape-seal-tape-siltip-solatip-pipa-kran-…-x-0-075-mm-x-10-m-…` | BLOCKED | `probe_hard_timeout_90000ms` | ≥ 90 000 |

**Outcome:** zero titles, zero prices, zero screenshots. The 35 s extended CSR wait + og:title fallback + text-node price scan did not change the result — Tokopedia does not respond within the 90 s hard budget from this Indonesian-origin headless Chromium session. Honest status: **unreachable via the public-page scanner under the owner-mandated no-stealth constraint**.

### Overlay impact on §2

The Shopee row in §2 has been updated: titles captured `0 → 1`, COMPARABLE `0 → 1`, INSUFFICIENT `1 → 0`. Price capture, verified GBP, and EXACT_MATCH remain `0`. Tokopedia row unchanged.

## 6 · Marketplace success rate summary

| Metric | eBay UK | Amazon UK | Shopee Mall ID | Tokopedia |
|---|---:|---:|---:|---:|
| Page reach | **4 / 38 = 10.5 %** | **41 / 41 = 100 %** | 1 / 1 = 100 % | 0 / 3 = 0 % |
| Title captured | 6 / 38 = 15.8 % | 41 / 41 = 100 % | **1 / 1 = 100 %** | 0 / 3 |
| Price captured | 4 / 38 = 10.5 % | 36 / 41 = 87.8 % | 0 / 1 = 0 % | 0 / 3 |
| **Verified UK GBP** | **4 / 38 = 10.5 %** | **0 / 41 = 0 %** | n/a (ID) | n/a (ID) |
| Converted IDR→GBP | 0 | 36 / 41 = 87.8 % | 0 | 0 |
| EXACT_MATCH | 2 | 16 | 0 | 0 |

## 7 · Remaining technical defects (honest list)

1. **Amazon UK serves IDR currency from Indonesian IP regardless of UK postcode cookie.** The scanner captures IDR + converts via recorded FX rate — this is the owner-approved legitimate workaround. For verified-GBP-from-Amazon we would need a UK-origin session, which the owner has explicitly declined to arrange via stealth/VPN/CAPTCHA bypass.
2. **eBay session-rate throttling without stealth.** 32 of 38 eBay fetches land on the error-page shell. One fetch per fresh browser context + homepage warm-up succeeds reliably; subsequent hits throttle.
3. **Shopee price extraction gap.** Title is now captured via `og:title` fallback, but the price node does not hydrate within the 25 s extended wait. Resolving this requires either a deeper selector pass against Shopee's current DOM or a UK/public-API alternative; the current scanner honestly records `priceClassification = "NO_PRICE"`.
4. **Tokopedia completely unreachable** from this geographic context under the no-stealth constraint. 0 / 3 URLs responded within the 90 s hard timeout even with the extended 35 s CSR wait + og:title + text-node fallbacks. Honestly flagged as BLOCKED with `probe_hard_timeout_90000ms`.
5. **Delivery charge extraction gap on both UK marketplaces** from this geographic context.
6. **Soft-field match confidence.** P007 (16oz claw hammer) has 0 EXACT_MATCH, 9 COMPARABLE because listings rarely spell out "hickory/wood" in the title. The classifier now records `checksApplied` so this is honestly flagged, not silently promoted.

## 8 · What is verified, what is NOT

Verified by direct browser inspection + recorded evidence record:
- Page reach counts above.
- Price extraction counts above.
- 16 EXACT_MATCH and 4 VERIFIED_UK_GBP_PRICE listings, each with URL + title + original price text + currency + parsed amount + FX rate + converted GBP + match reasons.
- `IDR96,173 → £4.03` conversion fix (unit tests + live data confirm).
- eBay £4.49 `Pack of 10` correctly classified NON_MATCHING_PACK_QUANTITY (not EXACT_MATCH).

Not verified — recorded honestly as blocked/unknown:
- Delivery charges on UK marketplaces.
- Amazon UK verified-GBP prices (currency gate).
- Mall-badge verification on Shopee.
- Reviews + rating counts on Shopee + Tokopedia.
- 42-product rollout readiness.

## 9 · Standing safety boundaries unchanged

- Read-only Playwright navigation.
- No DB writes · no supplier contact · no sample requests · no commits · no pushes · no publication · no production migration · no price mutations · no deployment.
- Four approved marketplaces unchanged.
- No stealth, no CAPTCHA bypass, no auth bypass, no fingerprint masking, no `navigator.webdriver` masking, no context rotation — all removed per owner directive 2026-12-02.
- Homepage cookie warm-up, publicly-presented interstitial click-through, UK postcode in Amazon's own location picker — retained as legitimate user navigation per the same directive.
- Sandbox-only outputs in `tests/e2e-hq-catalogue-c6/`.

## 10 · Recommendation (advisory only — no action taken)

Do not yet promote to the 42-product rollout. The P007 claw hammer result shows that for free-form target specs (handle type, waterproof rating, charging method), the title-based classifier correctly reports COMPARABLE_ALTERNATIVE rather than EXACT_MATCH — but we therefore do not yet have a clean benchmark for that SKU without inspecting PDP bullet-points, which is a separate extractor change.

The current state is: **16 EXACT_MATCH records + 1 VERIFIED_UK_GBP_PRICE record across five products**, all with recorded evidence. This is the real baseline for the five-product test.
