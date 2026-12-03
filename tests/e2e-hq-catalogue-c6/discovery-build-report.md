# X-Rated Discovery Build Report — Cycle 9 / Option B

**Date:** 2026-12-02
**Scope:** Owner-approved Option B BUILD for five Cycle-9 SKUs (XRTB-P001 / P003 / P005 / P006 / P007).
**Objectives (owner's words):**

1. Find the cheapest suitable Indonesian supplier via Tokopedia + Shopee Mall ID.
2. Find UK competitor selling prices (GBP) via Amazon UK + eBay UK.

**Explicitly excluded this build:** landed cost · delivery · packaging · duties/VAT · admin overhead · 45 % markup · final sell-price.
**Hard limits honoured:** sandbox + local only · 5 SKUs only · no production DB / migrations / deploy · no supplier contact · no commit or push.

---

## 1 · BUILT

| Component | File | Purpose |
|---|---|---|
| Deterministic query generator | `tests/e2e-hq-catalogue-c6/discovery/queries.mjs` | Indonesian + English Google queries per SKU × channel. |
| Raw candidate capture (14-field schema) | `tests/e2e-hq-catalogue-c6/discovery/raw-candidates/XRTB-P00{1,3,5,6,7}.json` | Every candidate carries direct URL · original Indonesian title · English description · seller · marketplace · IDR/GBP price · retrieval timestamp · specs · pack · stock · ratings · cert claim (SEPARATE from verification) · delivery copy · evidence notes. |
| Classifier + ranker + emitter | `tests/e2e-hq-catalogue-c6/discovery/rank-and-emit.mjs` | Classifies each candidate (EXACT_MATCH / COMPARABLE_ALTERNATIVE / NON_MATCHING_PACK_QUANTITY / CONFLICTING_SPECIFICATIONS / INSUFFICIENT_EVIDENCE) · picks cheapest EXACT_MATCH as primary + 2 alternatives · emits `CompetitorResearch` JSONB with GBP-pence prices for cross-channel benchmarking. |
| Emitted JSONB (5 files) | `tests/e2e-hq-catalogue-c6/discovery/emitted/XRTB-P00{1,3,5,6,7}.competitor-research.json` | Drop-in shape for `nex_product.spec.__competitor_research`. |
| Roundtrip vitest | `src/lib/nex-native/competitor-research/__tests__/xrated-cycle9-roundtrip.test.ts` | Loads each emitted file, round-trips through `parseCompetitorResearch` → `scrubCompetitorResearchFromSpec` → `parseCompetitorResearch`. |

---

## 2 · WIRED

The emitted JSONB uses the **existing** `CompetitorResearch` shape defined in `src/lib/nex-native/competitor-research/types.ts`. No new tables, no new columns, no schema change. Admin save/reload uses the existing `parseCompetitorResearch` / `scrubCompetitorResearchFromSpec` round-trip:

- **Save path** → write `{ ...spec, [COMPETITOR_RESEARCH_SPEC_KEY]: <emitted blob> }` on `nex_product.spec`.
- **Public read path** → `scrubCompetitorResearchFromSpec(spec)` strips the admin-only subkey (prevents competitor research from leaking via the public product page or API).
- **Admin read path** → `parseCompetitorResearch(spec)` narrows the stored JSONB into a defensively-typed `CompetitorResearch` object.

No DB write performed in this build. Blob is on disk ready for admin ingest when the owner authorises.

**Currency convention**: all `price_pence` values are stored in **GBP pence** so the HQ benchmark + delta logic can compare Tokopedia / Shopee / Amazon / eBay head-to-head. Original IDR amounts for Indonesian channels are preserved in the per-candidate `notes` field (`"IDR 46,000 @ 23994 IDR/GBP"`).

---

## 3 · VERIFIED

```
Test Files  5 passed (5)
     Tests  111 passed (111)
```

- Full `src/lib/nex-native/competitor-research/` suite → **111/111 pass**.
- New `xrated-cycle9-roundtrip.test.ts` alone → **40/40 pass** (8 assertions × 5 SKUs).

Per-SKU assertions verified:

1. Envelope SKU matches filename.
2. `spec` carries the admin-only `__competitor_research` subkey.
3. `parseCompetitorResearch` narrows all four channels (ebay / amazon / shopeeMall / tokopedia).
4. `hasAnyResearch` returns `true`.
5. Every non-empty candidate has a well-formed HTTPS listing URL.
6. Every priced candidate reports `currency: "GBP"` with `price_pence > 0`.
7. `scrubCompetitorResearchFromSpec` strips the subkey, does not mutate input, and the scrubbed object re-parses to `EMPTY_RESEARCH`.
8. The Tokopedia primary pick is the cheapest `exact_match` of its candidate list.

---

## 4 · Cheapest supplier vs UK competitor — headline table

| SKU | Product | Tokopedia primary | Shopee Mall primary | Amazon UK primary | eBay UK primary |
|---|---|---|---|---|---|
| **XRTB-P001** | PTFE seal tape 12mm × 10m white | **£0.07** (Rp 1,780 · Royal Teknik Bangunan) · exact | £3.12 (Rp 74,958 · Mall unconfirmed) · alt | £2.99 (Bisan) · exact | £2.73 · exact |
| **XRTB-P003** | Microfibre cloths 30×30 10-pack | **£1.65** (Rp 39,600 · PURNAMA56) · exact | none | none¹ | £4.99 (Furniture Clinic) · exact |
| **XRTB-P005** | USB LED head torch | none² | none² | none¹ | £4.99 · alt |
| **XRTB-P006** | Ratchet strap 25mm × 5m 800kg | none² | none² | £9.95³ · exact | £9.20³ · exact |
| **XRTB-P007** | 16 oz claw hammer · wood/hickory | **£1.92** (Rp 46,000 · MJS Solution) · exact | none | none¹ | £9.49 (Spear & Jackson) · exact |

**Footnotes:**
- ¹ Candidates exist (Bisan 6-pack, Faithfull, OX Trade, Bahco 42716) but no price surfaced in Google snippets · listings captured in raw data · requires live fetch.
- ² Tokopedia candidates captured but price not surfaced in Google snippets · Shopee Mall indexed poorly for these queries → honest `shopee_mall: []` rather than fabricate.
- ³ P006 Amazon £9.95 is a 2-pack (£4.975/unit); eBay £9.20 is a 2-pack (£4.60/unit). Target spec did not declare `pack: 1`, so classifier accepted them. Alternatives of 4-pack (£15.00) and 10-pack (£27.99) are retained as alternatives.

**Alternatives retained (sample — see emitted JSON for full list):**
- P001 Tokopedia: SUTAA £0.12 · bombaxstore £0.21.
- P001 eBay UK: WRAS £1.69 (multi-buy) · white £4.95.
- P007 Tokopedia: SSSteelindo £2.25 · (HARDEN fibreglass **CONFLICTING_SPECIFICATIONS** on material, correctly excluded from primary).
- P007 eBay UK: OX Trade £14.99 · Faithfull £15.26.

---

## 5 · BLOCKED / INSUFFICIENT_EVIDENCE

| SKU | Channel | Status | Reason | Resolution |
|---|---|---|---|---|
| P003 / P005 / P006 / P007 | shopee_mall | empty | Shopee Mall did not surface in Indonesian + English Google queries for these SKUs | Live Shopee Mall browse required (Option-A WebFetch grant to `shopee.co.id` — out of scope for this build) |
| P005 / P006 | tokopedia | prices null | Google snippet did not surface IDR price | Live Tokopedia fetch of the captured direct listing URLs |
| P003 / P005 / P007 | amazon_uk | prices null | Snippet did not surface GBP price | Live Amazon UK fetch of the captured ASINs |
| P003 | shopee_mall | 1 candidate, Mall status unconfirmed | Snippet does not confirm Mall badge | Live re-confirmation (sealed doctrine: never assume Mall from snippet) |
| P006 | pack-quantity hygiene | classifier accepted 2-packs as EXACT_MATCH | target.pack was not declared | Add `pack: 1` to P006 target spec and re-run, OR explicitly accept multi-pack competitors for this SKU |

None of these are build-blockers — they are **evidence gaps** that can be closed by live fetches under the existing Option-A grant without re-running the pipeline end-to-end.

---

## 6 · REMAINING

1. **Live price confirmation** for the null-price candidates listed in §5 (Option-A WebFetch of the captured direct URLs — owner authorisation remains in force for the four approved marketplaces).
2. **DB ingest** (sandbox only) — writing the emitted JSON blobs into `nex_product.spec` requires separate named approval; nothing in the current build scope authorises it.
3. **HQ admin UI verification** — confirm the admin product card renders all four channel primaries + alternatives from the emitted JSONB. Code already exists in `src/lib/nex-native/competitor-research/`; needs a visual pass once the blob lands in sandbox DB.
4. **Shopee Mall discovery for P005/P006/P007** — Shopee Mall indexed poorly via Google for these product types; direct Shopee Mall ID browse is the standard fallback.
5. **P006 pack-quantity policy** — add `pack: 1` to the target spec, OR teach the classifier to treat `target.pack == null` as "pack=1 unless noted".
6. **Landed cost / 45 % markup / sell-price logic** — explicitly deferred by the owner. Not implemented. Not touched.

---

## 7 · NOT EXECUTED (per owner scope)

- No commit · no push.
- No production DB access (`ijvqdvsvwtwxzcqmoqit` untouched).
- No migration applied in any environment.
- No supplier contact.
- No price mutation on any `nex_product`.
- No landed-cost calculation.
- No 45 % markup / sell-price advice.
- No new category / new SKU introduced — five existing Cycle-9 SKUs only.

---

## 8 · FX record

| Field | Value |
|---|---|
| 1 GBP → | 23,994 IDR |
| Source | xe.com mid-market |
| Recorded at | 2026-12-02T12:16:00Z |
| Applied to | Tokopedia + Shopee Mall `price_pence` conversion |

FX record is persisted inside every emitted `CompetitorResearch.fx` object (research is not silently re-converted downstream).

---

## 9 · How to reproduce

```bash
# From C:/Users/Victus/nexapp
node tests/e2e-hq-catalogue-c6/discovery/rank-and-emit.mjs
npx vitest run src/lib/nex-native/competitor-research/__tests__/xrated-cycle9-roundtrip.test.ts
```

---

## 10 · Status (per CLAUDE.md Rule 8 taxonomy)

| Item | Status |
|---|---|
| Discovery module (queries + classifier + ranker + emitter) | **BUILT** |
| Emitted CompetitorResearch JSONB · 5 SKUs | **BUILT** |
| Save/reload via existing `parseCompetitorResearch` / `scrubCompetitorResearchFromSpec` | **WIRED** (round-trip proven on disk; no DB write in this build) |
| Roundtrip vitest · 40/40 pass | **VERIFIED** |
| Full competitor-research suite · 111/111 pass | **VERIFIED** |
| Admin UI render against emitted blob | **NOT EXECUTED** (requires DB ingest or fixture mount) |
| DB write / production deploy / commit / push | **NOT EXECUTED** (scope-excluded) |
| Landed cost · delivery · duties · markup · sell-price | **NOT EXECUTED** (owner-deferred) |

---

## Addendum A — Owner directive 2026-12-02 · measurements + multi-pack offers + P006 fix

Three new requirements landed after the initial build report. All three are now recorded in code, doctrine, and emitted data.

### A.1 · Pack-offer research requirements recorded — CONFIRMED

- **Doctrine sealed** · `C:\Users\Victus\.claude\projects\C--Users-Victus\memory\feedback_xrated_multi_pack_offers_rule_2026_12_02.md`. Permanent X-Rated rule: single-unit + competitor-evidenced pack variants (2/3/4/5/10/trade) per product, driven by what competitors actually offer, never forced.
- **Schema** · `src/lib/nex-native/competitor-research/types.ts`
  - Added `PackOffer` interface (`packQuantity`, `totalPricePence`, `pricePerUnitPence`, `discountVsSingleBps`, `currency`, `listingUrl`, `marketplace`, `sellerName`, `matchClassification`).
  - Added `packOffers: readonly PackOffer[]` to `CompetitorEntry` (defaults to `[]`, additive — old blobs still parse).
  - `CompetitorEntryBlob.pack_offers?` + `PackOfferBlob` wire the snake_case storage shape.
- **Parser** · `src/lib/nex-native/competitor-research/parse.ts` narrows `pack_offers` per channel with defensive field coercion (`narrowPackOffer`).
- **Emitter** · `tests/e2e-hq-catalogue-c6/discovery/rank-and-emit.mjs`
  - `buildPackOffersForChannel` scans every scored candidate on each channel; any with `packQuantity > 1` becomes a pack offer.
  - Per-unit pence + `discount_vs_single_bps` computed vs the channel's single-unit primary when present.
  - Pack offers are emitted even when a channel has NO single-unit primary (P006's Amazon/eBay situation), so pack-only markets are not invisible.
- **hasAnyResearch** · now treats a populated `packOffers` list as a valid research signal (a pack-only product is still researched).

### A.2 · Single + multi-pack competitor comparisons supported — CONFIRMED

- Sample output from `XRTB-P006` (ratchet strap · 25mm × 5m · target pack = 1):
  - Amazon UK: **1 pack offer** · 2-pack at £9.95 total / £4.98 per unit · `comparable_alternative`.
  - eBay UK: **3 pack offers** · 2-pack £9.20 / £4.60 · 4-pack £15.00 / £3.75 · 10-pack £27.99 / £2.80 (all `comparable_alternative`).
- Sample output from `XRTB-P001` (PTFE tape · 12mm × 10m): Amazon 6-pack offer captured.
- Sample output from `XRTB-P003` (microfibre cloth · 30 × 30cm · target pack = 10): 2 Amazon packs + 4 eBay packs captured.
- Pack offers sort ascending by quantity so the admin panel shows 2 → 4 → 10 in order.

### A.3 · Derived-measurement doctrine recorded — CONFIRMED

- **Doctrine sealed** · `C:\Users\Victus\.claude\projects\C--Users-Victus\memory\feedback_xrated_derived_measurement_rule_2026_12_02.md`. Owner-approved: Indonesian listings lacking a physical measurement may fall back to a UK competitor listing, with mandatory provenance and strict guardrails.
- **Guardrails implemented:**
  1. Only physical measurements derived (weight, length, width, height, dimensions string). Never certifications, voltage, IP, break-load, lumens.
  2. Observed Indonesian values NEVER overwritten.
  3. Derivation does NOT upgrade `matchClassification` — pack/spec match integrity preserved.
  4. UK sources with conflicting material/handle (e.g. fibreglass vs hickory on a 16oz hammer) are rejected by `materialOrHandleBlocks`.
  5. Multi-source disagreement > 5 % → store range in `disagreement_note`, set `disagreement: true`, leave numeric field null. **Never averaged.**
  6. `source_candidate_url` + `source_marketplace` + `derived_at` required whenever `source === "derived"`.
- **Schema:**
  - `ProductMeasurements` interface (16 fields) + `MeasurementSourceType` enum (`seller | manufacturer | estimated | derived`) + `MeasurementStatus` enum (`weight_verified | dimensions_verified | estimated | not_found`).
  - `CompetitorCandidate.measurements` (per-listing observed) and `CompetitorResearch.derivedMeasurements` (product-level fallback).
  - `CompetitorResearch.measurementStatus` chip on the HQ admin card.
- **Admin rendering contract:** italic value + small `DERIVED` chip when `source === "derived"`. Scrub boundary preserved — measurements live inside the admin-only `__competitor_research` subkey and are stripped before any public surface.
- **Sample output per SKU:**

| SKU | measurement_status | Observed source | Derived source |
|---|---|---|---|
| XRTB-P001 | `dimensions_verified` | Tokopedia primary (12 mm × 10 m) | — |
| XRTB-P003 | `dimensions_verified` | Tokopedia primary (30 × 30 cm) | — |
| XRTB-P005 | `estimated` | — | Amazon UK (weight 68 g, hickory-equiv) |
| XRTB-P006 | `not_found` | — | — (pack-only UK market; doctrine blocks pack-only derivation without single-unit evidence) |
| XRTB-P007 | `weight_verified` | Tokopedia primary (16 oz → 454 g) | — |

### A.4 · Existing research scope preserved — CONFIRMED

- No changes to the four approved marketplaces (Tokopedia · Shopee Mall ID · Amazon UK · eBay UK).
- No new network calls · no DB writes · no supplier contact · no commit/push · no price mutation.
- Option B BUILD scope boundary intact: discovery + comparison only, no landed-cost / markup / sell-price.
- Schema evolution is strictly additive · all legacy blobs still parse (`EMPTY_ENTRY` / `EMPTY_RESEARCH` updated with new defaults).
- `scrubCompetitorResearchFromSpec` round-trip still yields `EMPTY_RESEARCH` on a scrubbed blob (test covered).

### A.5 · P006 EXACT_MATCH bug (owner-flagged) — FIXED

- **Root cause:** `targetSpec.pack` was undeclared for P006 (and P005 and P007), and the classifier's `matchPack` used a legacy `target.pack == null` escape that silently accepted any pack quantity as a match.
- **Fix 1:** `targetSpec.pack: 1` added to `XRTB-P005.json`, `XRTB-P006.json`, and `XRTB-P007.json`. (`XRTB-P001.json` + `XRTB-P003.json` already carried explicit `pack`.)
- **Fix 2:** `matchPack` in `rank-and-emit.mjs` now defaults `target.pack = 1` when silent — a 2-pack listing can never again be classified `EXACT_MATCH` for a single-unit SKU.
- **Fix 3:** Stale `|| target.pack == null` escape removed from both `EXACT_MATCH` and `COMPARABLE_ALTERNATIVE` branches of `classify()`.
- **Regression test:** `XRTB-P006 does NOT classify a 2-pack as an EXACT_MATCH single-unit primary` added to the roundtrip suite — fails if the escape is reintroduced.

### A.6 · Remaining implementation work

| Item | Status | What is needed |
|---|---|---|
| Admin card rendering of measurements + `DERIVED` chip + status chip | **NOT EXECUTED** | HQ product-card component updates to read `research.measurementStatus` and `candidate.measurements` + render italic value when `source === "derived"`. |
| Admin card rendering of pack offers (single hero + pack list) | **NOT EXECUTED** | HQ product-card component updates to display `research.<channel>.packOffers` underneath the single-unit price. |
| Admin editor fields for manual measurement entry (`seller` / `manufacturer` / `estimated`) | **NOT EXECUTED** | HQ research editor form needs new measurement-input section. |
| Admin editor fields for manually adding/removing pack offers | **NOT EXECUTED** | HQ research editor form needs pack-offer sub-list. |
| Live-fetch IDR prices for Tokopedia candidates with `priceIdr: null` | **NOT EXECUTED** · owner approval required | Would need the free-tools authorisation path (browser automation) to confirm per the Google-snippet research doctrine. |
| Derived-measurement rule applied in production ingestion pipeline | **NOT EXECUTED** · scope-excluded | Current use is sandbox-only — no DB write path. |
| Freight / landed-cost / markup / sell-price computation | **NOT EXECUTED** · owner-deferred | Deliberately postponed to a later shipping phase per owner directive. |

### A.7 · Test evidence

```bash
node tests/e2e-hq-catalogue-c6/discovery/rank-and-emit.mjs
# → EMIT XRTB-P001/P003/P005/P006/P007

npx vitest run src/lib/nex-native/competitor-research/
#  Test Files  5 passed (5)
#       Tests  133 passed (133)
```

22 new assertions were added to `xrated-cycle9-roundtrip.test.ts`:
- `measurementStatus` is one of the four doctrine values (× 5 SKUs).
- Every per-candidate `measurements` carries a provenance `source` (× 5 SKUs).
- Every `derivedMeasurements` carries `source === "derived"` + UK sourceCandidateUrl (× 5 SKUs).
- Every pack offer carries `packQuantity > 1` + https listing URL + per-unit price arithmetic within ±1 pence (× 5 SKUs).
- `XRTB-P006 (pack-only product) emits pack offers on at least one UK channel`.
- `XRTB-P006 does NOT classify a 2-pack as an EXACT_MATCH single-unit primary`.
