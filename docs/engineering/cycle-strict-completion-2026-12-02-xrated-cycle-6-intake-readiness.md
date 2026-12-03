# Cycle 6 strict-completion report · X-Rated intake + research readiness

- **Cycle:** 6 · Product intake + research readiness
- **Owner directive:** 2026-12-02 · "PROCEED WITH CYCLE 6 · APPROVE OPTION A FOR FIVE-PRODUCT ACCESS TEST"
- **Date:** 2026-12-02
- **Working directory:** `C:/Users/Victus/nexapp`
- **Sandbox DB:** `kdstoyyeygcopkogqsyv` (prod `ijvqdvsvwtwxzcqmoqit` SEALED · not touched)
- **Branch posture:** no commit, no push, no deploy per directive

## Scope recap

The directive authorised six items:

1. Playwright browser-interaction tests for Cycle 4 + Cycle 5 UI
2. Complete product intake flow test · candidate creation · category assignment · spec save · supplier evidence save · real DB id
3. Regression tests proving Amazon/eBay search helpers cannot masquerade as verified product listings
4. Save/retrieve isolation proof · competitor research · landed cost · quality evidence · actual selling price unmoved
5. Updated completion register with genuine per-pilot status
6. Option A five-product controlled-access test · biggo.id · shopee.co.id · tokopedia.com · alibaba.com

Explicit limits (unchanged): no publication · no supplier contact · no sample request · no price changes · no bulk purchases · no prod DB/migration/deploy · no commits or pushes · stop at any CAPTCHA/paywall/ToS. P003 and P005 remain unclassified.

## 1 · BUILT

- **`playwright.hq-catalogue-c6.config.ts`** · desktop Chrome 1440×900 config against running dev server on :3008, `testDir=./tests/e2e-hq-catalogue-c6`, workers=1, `forbidOnly=true`.
- **`tests/e2e-hq-catalogue-c6/hq-catalogue-layout-interactions.spec.ts`** · six browser interactions:
  1. Grid defaults to `grid-4`; layout selector flips `data-nex-hq-shop-grid-mode` through grid-3/grid-2/list and back; exactly one `data-nex-hq-shop-layout-selected="1"` at each step.
  2. Search filter updates row count and count-line text (XRTB-P → 10 of 42 → cleared to 42).
  3. §7 integrity · zero `data-nex-hq-competitor-view-listing` elements, exactly 168 `data-nex-hq-competitor-listing-pending` and 168 `data-nex-hq-competitor-search-helper` elements.
  4. §7 search helpers · first 20 sampled helpers all carry marketplace-search URLs (`amazon.co.uk/s?`, `ebay.co.uk/sch/`, `shopee.co.id/mall/search?keyword=`, `tokopedia.com/search?`), none match product-page shapes; all four `CompetitorChannel` values (`amazon`, `ebay`, `shopee_mall`, `tokopedia`) are present.
  5. First Edit-product button opens the edit drawer.
  6. Landed-cost toggle cycles label open → close without mutation.
- **`.tmp-c6-intake-flow.mjs`** · BEGIN/INSERT/SELECT/UPDATE/UPDATE/SELECT/ROLLBACK transaction harness mirroring the database-level contract of `createProductAction` + `setXratedCategory` + supplier evidence save.
- **`.tmp-c6-masquerade-regression.mjs`** · snapshot/inject-verified-amazon-URL/HTTP-probe/revert/verify-restore harness driving the actual server-rendered HQ shop page.
- **`.tmp-c6-save-retrieve-isolation.mjs`** · BEGIN/three competitor+landed+quality writes/SELECT after each/ROLLBACK/SELECT final harness.
- **`.tmp-c6-option-a-access-test.mjs`** *(Cycle 6 S6)* · five probes against biggo.id / shopee.co.id / tokopedia.com / alibaba.com (completed earlier in cycle).

## 2 · WIRED

- Playwright config bound to the already-running dev server with `NEX_DEV_IMPERSONATE_HANDLE=nex-90001` providing HQ admin impersonation via `resolveSessionWithDevOverride`.
- All four Node harnesses load the sandbox Postgres URL from `.env.local` behind a `kdstoyyeygcopkogqsyv`-only guard; prod ref would exit with code 3.
- Masquerade harness drives the real HTTP route (`http://localhost:3008/nex-native/hq/shops/x-rated-tool-belts`) end-to-end, not a component stub.
- Intake harness uses the real `nex_product` schema (business_id · name · description · price_pence · currency · status · stock_status · sku · department_id · category_id · tags · spec JSONB) against the real `x-rated-tool-belts` business row (`22222222-2222-4222-8222-222222299902`).

## 3 · VERIFIED

### S2 · Cycle 4 + Cycle 5 browser interactions (PASS · 6/6 · 22.5 s)

```
6 passed (22.5s)
  ✓ grid defaults to 4-across and layout selector flips mode (6.6s)
  ✓ search filter updates visible rows and count line (3.8s)
  ✓ §7 integrity · no verified-listing CTA while nothing is saved (2.2s)
  ✓ §7 · search helpers link ONLY to each marketplace's SEARCH page (3.0s)
  ✓ Edit product button opens the edit drawer (2.5s)
  ✓ Landed cost toggle opens and closes without mutation (2.8s)
```

Run command: `./node_modules/.bin/playwright test --config=playwright.hq-catalogue-c6.config.ts`

### S3 · Intake flow (PASS · `.tmp-c6-intake-flow.json` ok:true)

Transaction result (SKU `XRTB-INTAKE-HARNESS-C6`, rolled back):
- INSERT returned UUID `cd31dea3-3c90-47b5-8ca0-5e8354dd89c3` (shape verified).
- SELECT-after-INSERT round-trips every declared field (business_id · name · description · price_pence · currency · status=draft · stock_status · sku · department_id · category_id · tags · spec).
- UPDATE #1 adds `spec.__xrated_category = { xrated_category: "A_hand_tools", … }`; preserved.
- UPDATE #2 adds `spec.__supplier_evidence` with `supplier_name` + `supplier_url` + evidence object; preserved.
- Final SELECT: specKeys = `[__supplier_evidence, __xrated_category, brand, material, size, weight_g]`; original spec keys untouched; price_pence = 1250 unchanged.
- ROLLBACK → `SELECT COUNT(*) FROM nex_product WHERE sku='XRTB-INTAKE-HARNESS-C6'` → 0. No leak.

### S4 · Marketplace-masquerade regression (PASS · `.tmp-c6-masquerade-regression.json` ok:true)

Against real HQ server-rendered HTML for `x-rated-tool-belts`:

| Probe | Before | After injection (amazon verified for XRTB-P001) |
|---|---:|---:|
| `data-nex-hq-competitor-view-listing` count | 0 | 1 (channel=amazon) |
| Marker `B000REGRESSION` in href | absent | present |
| Total `data-nex-hq-competitor-search-helper` count | 168 | 167 |
| Amazon search-helpers | 42 | 41 |
| Spec restored byte-identical after revert | — | true |

Proves the UI invariant: a search helper is rendered **only** when no `listing_url` is stored; writing a verified URL replaces the helper with a verified CTA for that exact product×channel, with zero collateral change.

### S5 · Save/retrieve isolation (PASS · `.tmp-c6-save-retrieve-isolation.json` ok:true)

Pilot XRTB-P001 (price_pence=95, status=draft, pre-spec keys including `__pilot`, `__xrated_category`, dimensions, included, materials):
- After competitor-research write: price_pence=95 unchanged, status=draft unchanged, every original spec subkey preserved.
- After landed-cost write: price_pence=95 unchanged, `recommended_price_pence=73 ≠ 95` (confirming the recommendation does not overwrite the actual sell price), all prior subkeys preserved.
- After quality-evidence write: price_pence=95 unchanged, status unchanged, `__xrated_category` still correct, every subkey preserved.
- ROLLBACK + post-SELECT: price unchanged, spec keys identical to pre-snapshot, competitor/landed/quality subkeys absent again.

### S6 · Option A controlled-access test (PARTIAL · completed earlier in cycle)

| Host | Result | Notes |
|---|---|---|
| biggo.id | PARTIAL · 1 / 5 exact matches | XRTB-P001 PTFE tape returned an exact match. P002, P006, P007, P010 returned auto-corrected unrelated results. |
| shopee.co.id | PARTIAL · SPA shell only | HTTP 200 but JS-rendered body; WebFetch can see configuration only, not listing content. Not a CAPTCHA · technical limitation. |
| tokopedia.com | FAIL · 60 s timeout | No retry per rules. |
| alibaba.com | FAIL · Baxia CAPTCHA | Stopped immediately per "stop at CAPTCHA" rule. |

## 4 · FAILED

- **Test 4 of S2 initial run** · channel-enum mismatch (`amazon_uk` vs actual `amazon`) and Shopee host regex missing `.co.id`. Root-caused via reading `src/lib/nex-native/competitor-research/types.ts` (`CompetitorChannel = "ebay" | "amazon" | "shopee_mall" | "tokopedia"`) and `src/lib/nex-native/competitor-research/search-urls.ts` (`https://shopee.co.id/mall/search?keyword=…`). Spec updated; re-run shows 6/6 pass. Classification · test defect, not application defect.
- **Option A for 3/4 hosts** · not fixable by test code (Tokopedia timeout, Alibaba CAPTCHA, Shopee JS-rendering). Classification · environment/provider limitation. A headless-browser fetcher (Browser Use / Skyvern · Option B) would be the next remediation step but is not in Cycle 6 scope.

## 5 · SKIPPED

- Driving the full `createProductAction` server action over HTTP · requires a logged-in HTTP session cookie, which the sandboxed dev-impersonation gate does not emit to arbitrary Node clients. S3 exercises the equivalent DB-level contract instead; the gaps (ownership gate, tier gate, Zod spec validation, market/delivery substrate validation) are inspected but not driven. Called out explicitly, not claimed as VERIFIED.
- Agents B–F discovery runs · not authorised in Cycle 6; waiting on owner go/no-go based on Option A access-test results.

## 6 · NOT EXECUTED

- Full nexapp typecheck (`npm run typecheck`) · out of scope for Cycle 6; no non-test source files were edited.
- Full vitest suite · not relevant to Cycle 6 deliverables.
- Any production verification · prod DB sealed.

## 7 · CUSTOMER JOURNEYS COMPLETED

Not applicable to this cycle. Cycle 6 is an internal HQ-admin / research-readiness cycle · no customer-facing surfaces were changed. The HQ shop grid + layout selector + competitor-research cell + Edit drawer + landed-cost toggle · all **verified** by browser tests but all HQ-admin-gated.

## 8 · LAUNCH BLOCKERS REMOVED

None (Cycle 6 is readiness proof, not launch work).

## 9 · REMAINING BLOCKERS

- Shopee/Tokopedia/Alibaba research access · pending owner decision between Option B (headless browser fetcher) and Option C (snippet depth only).
- P003 and P005 unclassified in the 9-status ladder · awaiting classification.
- No pilot has advanced past RESEARCH LEAD. No competitor/landed/quality/supplier subkeys are stored on any XRTB-P pilot (snapshot below).
- Agents B–F discovery runs still gated on owner go/no-go.

## 10 · Per-pilot status column (register update)

Source: direct SELECT against sandbox `nex_product` where `sku LIKE 'XRTB-P%'`, 2026-12-02.

| SKU | Name | DB status | price_pence | pilot_status | xrated_category | competitor | landed | quality | supplier | 9-status rung |
|---|---|---|---:|---|---|:---:|:---:|:---:|:---:|---|
| XRTB-P001 | PTFE Thread Seal Tape — 12mm × 10m White | draft | 95 | — | — | — | — | — | — | RESEARCH LEAD |
| XRTB-P002 | 12-inch Combination Square — Hardened Steel Blade, Cast Body | draft | 1495 | — | — | — | — | — | — | RESEARCH LEAD |
| XRTB-P003 | Microfibre Cleaning Cloths — 5 Pack, 30×30cm | draft | 495 | — | — | — | — | — | — | RESEARCH LEAD · UNCLASSIFIED |
| XRTB-P004 | 8-inch Combination Pliers — Insulated Grips | draft | 795 | — | — | — | — | — | — | RESEARCH LEAD |
| XRTB-P005 | Rechargeable LED Head Torch — USB Charging | draft | 1295 | — | — | — | — | — | — | RESEARCH LEAD · UNCLASSIFIED |
| XRTB-P006 | Ratchet Strap — 25mm × 5m, 500kg Working Load | draft | 695 | — | — | — | — | — | — | RESEARCH LEAD |
| XRTB-P007 | 16oz Claw Hammer — Fibreglass Handle | draft | 995 | — | — | — | — | — | — | RESEARCH LEAD |
| XRTB-P008 | HSS Twist Drill Bit Set — 19 Pieces, 1-10mm | draft | 1195 | — | — | — | — | — | — | RESEARCH LEAD |
| XRTB-P009 | 32-inch Aluminium Spirit Level — Three Vials | draft | 1695 | — | — | — | — | — | — | RESEARCH LEAD |
| XRTB-P010 | Masonry Brush Set — 3 Pieces, Mixed Bristle | draft | 595 | — | — | — | — | — | — | RESEARCH LEAD |

All 10 remain at **RESEARCH LEAD**. Prices unchanged since Cycle 2 seed. Per the pilot rulebook, no promotion is possible without owner-approved supplier-verified evidence. The infrastructure to capture that evidence is now BUILT + WIRED + VERIFIED (S3 + S4 + S5).

## 11 · NEXT CONCRETE ENGINEERING ACTION

The next owner-gated decision is whether to:

1. **Switch Option A to Option B (headless browser fetcher)** for the three JS-rendered / CAPTCHA'd hosts, then run the real five-product access test to a usable completion. If approved, Cycle 7 scope would be: install a vetted headless fetcher behind a per-run allowlist (same four hosts), re-run the five-product probe, score PASS/FAIL per host, record evidence.
2. **Accept BigGo-only access + begin pilot-by-pilot supplier research via internal channels** (manual admin uses the Edit-research drawer that Cycle 6 just VERIFIED), with supplier contact gated per the pilot rulebook.

Either path requires a named decision. No research writes to any XRTB-P pilot were performed in Cycle 6.

## Boundaries honoured

- Prod Supabase `ijvqdvsvwtwxzcqmoqit` · not touched.
- No commit, no push, no deploy.
- Zero mutations persisted to any pilot row: every write-path was wrapped in a Postgres `BEGIN`/`ROLLBACK`, and the masquerade harness snapshot-injects-reverts with a post-SELECT byte-identity check.
- No supplier contact, no sample request, no publication, no price change.
- No CAPTCHA evasion. Alibaba stopped at Baxia on first probe.
- `.tmp-c6-*.{mjs,json}` scratch outputs retained in working tree per standing nexapp policy (not staged, not deleted, not .gitignored).

## Files added in Cycle 6

- `playwright.hq-catalogue-c6.config.ts`
- `tests/e2e-hq-catalogue-c6/hq-catalogue-layout-interactions.spec.ts`
- `.tmp-c6-intake-flow.mjs` + `.tmp-c6-intake-flow.json`
- `.tmp-c6-masquerade-regression.mjs` + `.tmp-c6-masquerade-regression.json`
- `.tmp-c6-save-retrieve-isolation.mjs` + `.tmp-c6-save-retrieve-isolation.json`
- `.tmp-c6-pick-5.mjs`, `.tmp-c6-discover-shop.mjs`, `.tmp-c6-discover-section.mjs`, `.tmp-c6-pilot-status.mjs` (ad-hoc discovery / snapshot scripts)
- `docs/engineering/cycle-strict-completion-2026-12-02-xrated-cycle-6-intake-readiness.md` (this report)
