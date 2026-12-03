# Cycle-10 · X-Rated Complete Product Loading System · Completion Register

Owner-sealed scope 2026-12-03. One register for all ~43 X-Rated products and the system that loads them. Supersedes per-SKU planning cycles.

**Workflow target (owner-sealed):**
`RESEARCH → PREPARE → CALCULATE → LOAD INTO HQ → OWNER MEDIA → OWNER REVIEW → ACTIVATE LIVE`

**Owner's three jobs (and only three jobs) at steady state:**
1. Add/choose product photographs and videos.
2. Review the prepared product in HQ.
3. Press "Activate Live" when happy.

Everything else is Claude's job.

**Scope updates applied this cycle:**
- Landed cost is NO LONGER REQUIRED. Cost basis for the three multi-buy tiers is the approved supplier buy price (FX-converted where IDN-sourced). Duty / freight / VAT / fees are out of scope. Universal Multi-Buy doctrine math (Buy 1 ×1.50, Buy 3 ×1.40, Buy 10 ×1.30, `Math.ceil` rounding) is unchanged.
- If weight (kg/g) unavailable, store `0` in `spec.weight.value`. No fabrication, no derivation into the stored value. HQ card surfaces "WEIGHT: NOT FOUND" chip; public page suppresses the weight row.

---

## 1 · BUILT (already exists in repo, verified via audit)

### 1.1 HQ admin surface

| Component | Path | Evidence |
|---|---|---|
| Products listing page | `src/app/nex-native/hq/shops/[businessSlug]/products/page.tsx` (lines 1–250) | HQ-gated · loads all products with view counts |
| Products panel client | `src/app/nex-native/hq/shops/[businessSlug]/_products-panel-client.tsx` (lines 1–385) | Search · layout selector · product grid |
| Landscape product card | `src/components/nex-native/hq/landscape-product-card.tsx` (lines 1–900+) | Default layout · five-section top-fold · collapsible Admin Details |
| Edit product drawer | `src/app/nex-native/hq/shops/[businessSlug]/_edit-product-drawer.tsx` (lines 1–250) | Slide-out panel · loads EditProductFormClient |
| Edit action | `src/app/nex-native/manage/products/[productId]/edit/_actions.ts` (lines 100–379) | Status is pass-through · NO auto-activation · NO auto `price_pence` mutation |
| Image upload route | `src/app/api/nex-native/product/upload-image/route.ts` | Bucket `nex-business-assets` · 2 MiB cap · HQ-admin passthrough |
| Video upload route | `src/app/api/nex-native/product/upload-cover-video/route.ts` | Bucket `nex-business-assets` · 60 MB · 30 s · ffprobe-verified |
| Supplier Source button | `supplier-source-button.tsx` + `supplier-source-service.ts` | Admin-only · two-step confirm · never buyer-visible |
| Quality-gate ribbon | referenced from `landscape-product-card.tsx` | PASS / MISSING / REQUIRES_REVIEW · display-only |

### 1.2 Multi-buy pricing library

| Component | Path | Evidence |
|---|---|---|
| Types | `src/lib/nex-native/multi-buy/types.ts` | Tier constants 1/3/10 · markup bps 5000/4000/3000 · state enum READY / COST_PENDING / RELEVANCE_PENDING |
| Compute | `src/lib/nex-native/multi-buy/compute.ts` (line 58) | `Math.ceil(cost + cost × markupBps / 10000)` · qty→tier at lines 183–195 |
| Public scrub | `src/lib/nex-native/multi-buy/public.ts` (lines 44–56, 72–84) | Scrubs cost + gross-profit from buyer-facing quote |
| Verify | `src/lib/nex-native/multi-buy/verify.ts` (lines 96–119) | Server re-derives from stored cost · refuses mismatch |
| Tests | `compute.test.ts` (lines 88–96) | Ceiling preserves floor across 1–5000p cost sweep |

### 1.3 Customer product page + card

| Component | Path | Evidence |
|---|---|---|
| Product page client | `src/app/nex-native/product/[productId]/_product-page-client.tsx` | MultiBuyTierPanel at line 2078 · three chips at lines 4254–4300 · hidden on non-READY (4203–4217) |
| Cover product card | `src/app/nex-native/cover/primitives.tsx` (lines 1814–1892) | Description paragraph only · 14px · 1.4 leading · no clamp · multi-buy best-tier chip |
| Add-to-cart | `src/app/nex-native/_add-to-cart-button.tsx` (lines 180–209) | Refuses non-READY · freezes tier snapshot on cart line |
| Checkout verify | `sendCartOrderAction` in `_actions.ts` (lines 3574–3751) | Calls `verifyMultiBuyLine` with server cost · stamps verified result |
| Price mutation refusal | `src/app/nex-native/hq/_actions/upsert-landed-cost.ts` (lines 162–168) | Updates `spec.__landed_cost` only · `price_pence` deliberately omitted |

### 1.4 Schema

| Column | Type | Status |
|---|---|---|
| `id` | uuid | BUILT |
| `business_id` | uuid | BUILT |
| `name`, `description`, `image_url`, `gallery_urls`, `tags` | text[s] | BUILT |
| `price_pence` | bigint | BUILT · never auto-mutated |
| `status` | text CHECK ('draft','live','archived') | BUILT · manual transition only |
| `sku`, `stock_status`, `dispatch_time`, `sample_request_time` | text | BUILT |
| `spec` | jsonb (GIN-indexed) | BUILT |
| `background_video_id`, `background_image_url`, `background_music_id` | uuid / text | BUILT (migration 280) |

Spec slots in use: `__competitor_research` · `__landed_cost` · `__industry_relevance` · `__xrated_category` · `__pilot` · `__wholesale` · `__bulk_pricing_intel` · `materials` · `dimensions` · `weight` · `certifications`.

### 1.5 Owner rule compliance (doctrine already enforced in code)

- ✅ `price_pence` is NEVER auto-mutated by research or cost updates.
- ✅ `status` is NEVER auto-promoted to `live` by research or cost approval.
- ✅ Multi-buy tier math matches sealed doctrine.
- ✅ Server re-verifies tier on checkout; client claims cannot override.
- ✅ Supplier evidence URL is admin-only and scrubbed at public boundary.
- ✅ Description vs Spec Chart doctrine (card shows description paragraph only).

---

## 2 · WIRED (connected to real dependencies, needs data to light up)

- Supplier evidence URLs per SKU (currently in external manifest `evidence/xrated-pilot-2026-12-02/supplier-sources.json`) — need manifest fill-in OR migration to `spec.__supplier.url`.
- `spec.__landed_cost.landedUnitCostPence` on 43 products (0 of 42 populated today per inventory 2026-12-03).
- `spec.__industry_relevance` on 43 products (0 of 42 populated today).
- `spec.__competitor_research` on 43 products — partial on P006 (2 Amazon/eBay pack offers already captured), zero elsewhere.
- Media columns `image_url` + `gallery_urls` — owner-driven once cards are review-ready.

---

## 3 · VERIFIED (behaviour confirmed by audit or test)

- Multi-buy library passes its own cost-sweep tests (compute.test.ts 1–5000p).
- No auto-activation path exists in `updateProductAction`. Status change requires explicit edit.
- No auto-mutation of `price_pence` by cost-update actions.
- Public spec scrubbers strip `__competitor_research`, `__landed_cost`, `__xrated_category`, `__industry_relevance`, `__pilot`, `__wholesale` at the buyer boundary.

---

## 4 · MISSING (must be built this cycle or next)

| # | Item | Why | Who/Where |
|---|---|---|---|
| M1 | HQ readiness register view (all 43 products with per-row checklist: Industry Relevance QUALIFIED · Supplier Evidence · Approved Cost · Images ≥ 1 · Publication-Ready) | Owner cannot see at a glance which of 43 products are ready to activate | New route under `src/app/nex-native/hq/shops/[businessSlug]/readiness/` |
| M2 | Research persistence writer | Convert verified research into `spec.__industry_relevance` + `spec.__competitor_research` + `__approved_cost` / `__landed_cost` writes, idempotent, per-SKU | New server action `src/app/nex-native/hq/_actions/write-xrated-research.ts` |
| M3 | Research→prepared batch runner | Drive 43 SKUs through M2 from a manifest | New script `scripts/_xrated-load-prepared-<date>.mjs` (sandbox-guarded) |
| M4 | Cost-basis generalisation | Rename `landedUnitCostPence` → `approvedUnitCostPence` (or add new slot `__approved_cost`) to match scope update. Back-compat read path for existing `__landed_cost`. | `src/lib/nex-native/multi-buy/*` + `src/lib/nex-native/landed-cost/*` |
| M5 | Weight=0 UX | HQ card chip "WEIGHT: NOT FOUND" when `spec.weight.value === 0`. Public page suppresses weight row. Shipping-quote defensive handling. | `landscape-product-card.tsx` + `ProductSpecificationSheet` + `delivery/*` |
| M6 | "Activate Live" explicit button on HQ card | Reduce owner cognitive load — one clearly-labelled primary-action button. Disabled with "Blocked by: X" chips when gates fail. | `landscape-product-card.tsx` + reuse existing `updateProductAction` |
| M7 | Readiness-score computation | One function `computeProductReadiness(product): { score, blockers[] }` used by M1 and M6 | New `src/lib/nex-native/hq-shop/readiness.ts` |
| M8 | Supplier URL storage decision | External manifest vs `spec.__supplier.url`. Owner call. | Decision + migration plan |
| M9 | Fetch-path repair for live-verification | Research persistence writes "INDICATIVE" today because WebFetch denies all four marketplaces. Needs Option-A grant OR local Playwright on public listings. | Owner decision |

---

## 5 · BLOCKED

| # | Item | Reason |
|---|---|---|
| B1 | Any DB write to the sandbox project `kdstoyyeygcopkogqsyv` | Credential rotation not yet confirmed. Doctrine: credential leak → STOP, wait. |
| B2 | Elevation of research from INDICATIVE to VERIFIED | All four approved marketplaces fail WebFetch (DENIED/TIMEOUT). Owner's rule: no bypass of auth/CAPTCHA/marketplace restrictions. Needs owner-authorised fetch path (Option A grant or local Playwright on public listings). |
| B3 | M8 (supplier URL location) | Owner decision needed. |
| B4 | Live activation of any product | Owner-only action by design. Will remain blocked until owner activates each product individually. |

---

## 6 · FAILED

None this cycle. Audits returned.

---

## 7 · SKIPPED

- Landed-cost research scope (removed per owner 2026-12-03 scope update).
- Shopee Mall ID / Lazada / Alibaba / biggo.id discovery (not in approved marketplaces).

---

## 8 · NOT EXECUTED

- Any migration (not authorised).
- Any commit / push (not authorised for this cycle; sealed standing policy covers branch `release-audit-v1-2026-11-14` but no engineering task is ready to commit yet).
- Any supplier contact.

---

## 9 · NEXT CONCRETE ENGINEERING ACTION

In precedence order:

1. **Owner: confirm credential rotation.** Unblocks B1.
2. **Owner: decide M8 (supplier_url location).** Unblocks M2.
3. **Owner: authorise fetch path (M9/B2).** Unblocks VERIFIED-grade research.
4. **Claude: build M7 (readiness computation).** Pure function, no DB, no network. Can start immediately.
5. **Claude: build M1 (readiness register view).** Reads existing product rows. No DB writes. Can start immediately after M7.
6. **Claude: build M4 (cost-basis generalisation).** Safe rename + new slot with back-compat read. No DB writes.
7. **Claude: build M5 (weight=0 UX).** Display-layer only. No DB writes.
8. **Claude: build M6 ("Activate Live" button).** Reuses existing updateProductAction. No new DB path.
9. **Claude: build M2 (research persistence writer).** Server action. Stays dormant until B1 clears.
10. **Claude: build M3 (batch runner).** Runs only after B1 clears.
11. **Claude: run M3 for 43 products in sandbox.** Produces prepared records.
12. **Owner: upload media + review + activate per product.** Original 3 owner jobs.

Steps 4–8 can proceed in the current cycle without owner unblocks and without touching the DB. They produce measurable progress: new files, new tests, new UX surfaces — all under `src/` and `tests/`, all reviewable and reversible.

---

## 10 · Per-SKU status (sealed 5 SKUs from Cycle-9 Option B, carried forward)

Unchanged from `CYCLE-9-REPORT-2026-12-03.md` pending B1/B2 clearing:

- **XRTB-P001** Industry Relevance QUALIFIED · indicative spread ~848% · all live-verification BLOCKED (B2).
- **XRTB-P003** Industry Relevance PENDING · owner directive: re-research industrial/workshop cleaning applications · gate strict.
- **XRTB-P005** Industry Relevance QUALIFIED · all live-verification BLOCKED (B2).
- **XRTB-P006** Industry Relevance QUALIFIED · **500 kg claim BLOCKED pending supplier cert** (per owner 2026-12-03 decision) · existing Amazon/eBay pack offers remain COMPARABLE_ALTERNATIVE, not EXACT_MATCH · title correction draft pending.
- **XRTB-P007** Industry Relevance QUALIFIED · trade-grade comparison research pending (OX Trade et al.) · existing SKU and £9.95 price UNCHANGED until owner approves replacement path.

Remaining ~38 X-Rated products: not yet entered the research pipeline. Will be addressed by M3 batch runner once M2 + fetch path + credentials are all green.

---

## 10.1 · Delivery log · M4+M7+M5+M6+M1 (code+docs cycle, 2026-12-03 evening)

Owner-approved cycle (M7+M1+M4+M5+M6). M1 remains pending; the other four landed as follows.

### M4 · Cost-basis generalisation — BUILT + VERIFIED

Files:
- `src/lib/nex-native/approved-cost/types.ts` — new `__approved_cost` slot (`ApprovedCostRecord`, `ApprovedCostBlob`, `EMPTY_APPROVED_COST`). Replaces freight/duty/VAT bloat with a single `approvedUnitCostPence` scalar.
- `src/lib/nex-native/approved-cost/get.ts` — `getApprovedUnitCostPence(spec)` back-compat reader: new slot → legacy `__landed_cost` → `null`. Companion predicates `hasApprovedUnitCost`, `approvedUnitCostSource`.
- `src/lib/nex-native/approved-cost/__tests__/get.test.ts` — 14 passing tests (new-slot read, legacy fallback, precedence, invalid-value rejection, defensive non-object handling, source indicator).

Multi-buy library (`src/lib/nex-native/multi-buy/{types,compute}.ts`) already used `approvedUnitCostPence` as the cost-basis parameter name — no rename required. The new accessor is the glue so callers can feed it uniformly.

### M7 · Readiness computation — BUILT + VERIFIED

Files:
- `src/lib/nex-native/hq-shop/readiness.ts` — pure `computeProductReadiness`, `classifyWeightState`, `isProductReady`. Seven checks: industry relevance QUALIFIED · approved cost resolves · supplier evidence VERIFIED · main image · description · SKU · weight resolved (positive OR explicit zero).
- `src/lib/nex-native/hq-shop/__tests__/readiness.test.ts` — 18 passing tests (happy path, each blocker individually, weight rule including explicit zero vs undefined vs non-finite, score math, multi-blocker).

Shared by M1, M6, and the future M2 writer.

### M5 · Weight=0 UX — BUILT (public-page suppression)

Files:
- `src/app/nex-native/product/[productId]/_product-page-client.tsx:3996-4010` (`formatWeight`) — explicit zero (owner's "figure unavailable" sentinel per 2026-12-03 rule) is suppressed from the customer-facing spec sheet. Comment points to `classifyWeightState` so the distinction (zero resolved · undefined undecided) remains visible on HQ while never rendering "0 g" as a falsifiable claim to buyers.

The HQ admin edit form at `src/app/nex-native/manage/products/[productId]/page.tsx:519` already persists `0` correctly (`spec.weight?.value ?? ""`). Shipping-quote maths read `__delivery.package.weight_kg` (a separate path), unaffected.

### M6 · Activate Live button — BUILT + WIRED, server-side gated

Files:
- `src/app/nex-native/hq/shops/[businessSlug]/_activate-product-action.ts` — server action: HQ-gated · re-runs readiness server-side · refuses with authoritative blockers if NOT READY · gated additionally behind env `XRATED_LIVE_ACTIVATION_AUTHORISED === "1"` so the button cannot activate any product this cycle. Flag open → delegates to the already-audited `updateProductAction` with `status: "live"` (no new DB write surface).
- `src/components/nex-native/hq/activate-live-button.tsx` — client UI. Four states: already-live (chip), archived (dim), ready (CTA + two-step confirm), blocked (disabled + blocker chips listing exactly which of the seven checks failed). Server result (gate-closed / activation-failed) renders as a diagnostic chip beneath.
- `src/components/nex-native/hq/landscape-product-card.tsx:81-91, 262-283, 739-745` — card now computes a client-side `readinessSnapshot` (so admin sees blockers without a round-trip) and renders `ActivateLiveButton` at the top of COL 5. The snapshot uses `supplier?.evidenceStatus`; the server re-reads authoritatively.
- `src/lib/nex-native/hq-shop/shop-page-queries.ts` — `ShopProductRow` gains `description`; select widened; parser threads it through.

Safety gates (as required by owner's M6 approval conditions):
- Button never flips `status` client-side; always calls server action.
- Server action re-runs readiness as the authoritative gate.
- Server action refuses activation until `XRATED_LIVE_ACTIVATION_AUTHORISED=1` is set — owner's separate authorisation lever.
- No new DB write path introduced; delegates to the existing edit action.
- Environment flag is unset this cycle, so clicking "Confirm" reports "Gate closed · owner approval pending" and no product is activated.

### M1 · HQ readiness register view — BUILT + WIRED

Files:
- `src/app/nex-native/hq/shops/[businessSlug]/readiness/page.tsx` — new HQ-gated server route (`resolveSessionWithDevOverride` + `requireHqAdmin`, `notFound()` on deny). Loads the full shop catalogue via `fetchAllShopProductsForHq(shop.id, { limit: 500 })` plus the supplier manifest via `getSupplierSourcesForSkus`. For each product it calls the authoritative `computeProductReadiness` and renders:
  - summary strip (total · ready · blocked counts, with `data-nex-hq-readiness-summary-*` attributes for test hooks);
  - blocker breakdown card (per-rule count across all seven keys, with `data-nex-hq-readiness-blocker-count` attributes);
  - sortable register table — one row per product · READY/BLOCKED chip · seven pass/fail check chips (`IR · £ · SUP · IMG · DESC · SKU · KG`) · score % · top-blocker column · "Open ↗" link into the products page where the edit drawer handles mutations.
- Rows are sorted blocked-first by descending score so admin triages the "almost there" cases before the hard ones; ready rows fall to the bottom.
- The view is **read-only**: it never mutates `nex_product`, never calls any server action, never touches the supplier manifest. The authoritative seven rules continue to live inside `computeProductReadiness` — the register renders what the pure function says.
- Reuses the HQ sidebar chrome via `src/app/nex-native/hq/layout.tsx` (no nav duplication). Back-links to shop overview, catalogue, and `/nex-native/hq`.

Safety:
- HQ-gated at the top of the file; deny → `notFound()`.
- Service-role reads (via existing helpers) bypass RLS; auth gate runs first.
- `name` is coerced to `""` when null so the readiness input type-checks against `NexProductRow["name"]` (same pattern the Activate Live server action already uses).
- No new DB queries added — reads reuse the already-audited `fetchAllShopProductsForHq` + `getSupplierSourcesForSkus` helpers used by the products page.

### Type + test status

- Approved-cost + readiness suites: **32/32 green**.
- Full-project typecheck: no new errors introduced by Cycle-10 code (M1 page, M6 action, M6 button, landscape card wiring, readiness.ts) — only pre-existing failures in unrelated files (e2e tests, generated calculators, theme packages, nex/brains/_readiness).

### What this cycle did NOT do

- M2 / M3 / supplier-URL decision — remain blocked on owner credential clearance + storage-location call.
- No DB access, no migrations, no commit / push, no live activation, no supplier contact.
- No `activateProductAction` execution against a live row (would fail at the env-flag gate even if attempted).

---

## 11 · Rule compliance checklist

- No DB writes this cycle: ✅ CONFIRMED (audit-only).
- No live-listing changes: ✅ CONFIRMED.
- No supplier contact: ✅ CONFIRMED.
- No commit / push this cycle: ✅ CONFIRMED.
- No credentials printed by this cycle's bash: ✅ CONFIRMED (no DB script run).
- Canonical repo verified: `C:/Users/Victus/nexapp`, GitHub remote `Philip2024394/nexapp.git` per global CLAUDE.md.
- Sandbox vs production boundary: NOT CROSSED this cycle (no DB touched).
- 4-marketplace scope preserved.
- Sealed doctrines honoured: Universal Multi-Buy · Description vs Spec Chart · Credential Handling · Industry Relevance Gate · Approved Marketplaces · Direct-Listing-Not-Search-URL · Multi-Pack Offers · Derived Measurement.
