# Cycle 7 · X-Rated · Mandatory marketplace research + dedicated HQ products page

**Date**: 2026-12-02 (same calendar day as Cycle 6)
**Branch**: `release-audit-v1-2026-11-14` (uncommitted)
**Scope**: owner directive — (a) seal "mandatory marketplace research" policy
after Cycle 6 exposed the gap, (b) move the HQ product cards to a dedicated
page under a left-side nav section, (c) add small per-card count badges for
page views and add-to-cart events.
**Mode**: sandbox only, read-mostly. No supplier contact. No samples. No
price changes. No production DB / migration / deploy. No commits.

---

## 1 · BUILT

| Area | File | What was built |
| --- | --- | --- |
| Dedicated products route | `src/app/nex-native/hq/shops/[businessSlug]/products/page.tsx` (NEW) | Server component mirroring the existing HQ auth pattern (`resolveSessionWithDevOverride` + `requireHqAdmin` + `getBusinessBySlug` + `notFound()`). Parallel loads `fetchAllShopProductsForHq`, `getSupplierSourcesForSkus`, and the new `fetchAllProductViewCounts`. Reuses `ProductsPanelClient` so edit, competitor-research, landed-cost, supplier chip and View Listing continue to work from one source of truth. |
| View-count helper | `src/lib/nex-native/hq-shop/shop-page-queries.ts` (EDITED) | Added `fetchAllProductViewCounts(businessId, { days })` — read-only aggregate over `nex_page_view` (`page_type='product'` + `bot_likely=false`), bounded `.limit(50_000)`. Returns an empty `Map` when the migration is pre-303 or the shop has no activity. |
| Stat badges | `src/app/nex-native/hq/shops/[businessSlug]/_products-panel-client.tsx` (EDITED) | Added optional `viewCountEntries` and `cartAddEntries` props. Every card now overlays a bottom-right badge pair (`👁 N` + `🛒 N or —`). Honest: when the caller omits counts (legacy shop overview) the badges are not rendered; when cart counts are omitted, the badge shows `—` with a tooltip explaining the counter migration is not applied. |
| Left-side nav child | `src/app/nex-native/hq/_hq-nav.tsx` (EDITED) | Promoted the `X-Rated Belts` leaf to a `NavSection` with `Overview` + `Products` children. HQ sidebar chrome is inherited from `src/app/nex-native/hq/layout.tsx` (260 px sidebar + emerald workspace backdrop) — nothing was duplicated. |

Policy work:

| Area | Location | What was built |
| --- | --- | --- |
| Mandatory-research seal | memory `feedback_xrated_mandatory_marketplace_research_2026_12_02.md` | Owner-sealed rule: every X-Rated product × (Amazon UK, eBay UK) cell must carry either `verified` with a direct **listing URL** (never a search URL) or an honest `no_match` / `unknown` with reason. Promotion past RESEARCH LEAD requires VERIFIED or NO_MATCH on both marketplaces. Access-reliability must be tested FIRST (2026-12-02 WebFetch probe failed — Amazon 503 × 3 / eBay 403 × 3 — so a headless fetcher or manual admin research is now required). |

## 2 · WIRED

- The new route **uses the HQ layout chrome in place** (confirmed — the
  sidebar's `Products` sub-item lights the active-page indicator at
  `/nex-native/hq/shops/x-rated-tool-belts/products`).
- `fetchAllProductViewCounts` is wired end-to-end: server page → client
  island (via entries) → per-card badge via `ProductRow`.
- The legacy shop overview page (`[businessSlug]/page.tsx`) is unchanged;
  it continues to call `ProductsPanelClient` without the new props so its
  cards show no stat badges — additive, zero regression.

## 3 · VERIFIED

Live HTTP evidence against the running dev server at `:3008`:

- `GET /nex-native/hq/shops/x-rated-tool-belts/products` → `HTTP 200`,
  size ≈ 952 kB.
- Rendered markers counted in that response:
  - `data-nex-hq-shop-products-title` × 2 (title renders twice because
    Next streams RSC payload alongside the HTML shell; both resolve to
    "Product catalogue").
  - `data-nex-hq-shop-products-summary` × 2 (same reason).
  - `data-nex-hq-shop-all-product-row` × 42 — every row in the catalogue
    is present.
  - `data-nex-hq-product-stat-badges` × 42 — one badge pair per card.
  - `data-nex-hq-product-view-count-badge` × 42 — all currently `0`
    (nex_page_view has no non-bot rows for this shop in the last 30
    days; the table exists per mig 303 but has not been exercised).
  - `data-nex-hq-product-cart-add-badge` × 42 — all `pending` (counter
    migration not applied; honest `—` renders, no fabrication).
  - `href="/nex-native/hq/shops/x-rated-tool-belts/products"` × 1 — the
    sidebar `Products` sub-item.

Playwright evidence (desktop 1440×900, headless chromium-1248 against
the same dev server):

```
tests/e2e-hq-catalogue-c6/hq-shop-products-dedicated-page.spec.ts
  ✓ new /products route renders title + summary + nav child         2.4s
  ✓ every card renders view-count and cart-add stat badges          2.2s
  ✓ shop overview page still renders (no stat badges)               2.7s
  3 passed (8.6s)
```

Pre-existing Cycle 6 suite re-run after these changes — no regression:

```
tests/e2e-hq-catalogue-c6/hq-catalogue-layout-interactions.spec.ts
  ✓ grid defaults to 4-across and layout selector flips mode        5.1s
  ✓ search filter updates visible rows and count line               2.6s
  ✓ §7 integrity · no verified-listing CTA while nothing is saved   2.9s
  ✓ §7 · search helpers link ONLY to each marketplace's SEARCH page 2.8s
  ✓ Edit product button opens the edit drawer                       2.6s
  ✓ Landed cost toggle opens and closes without mutation            2.5s
  6 passed (20.8s)
```

TypeScript: `npx tsc --noEmit` — zero new errors introduced by any of
the four changed files. Pre-existing baseline errors (PayPal webhook
test fixtures, `_actions.ts:7699` NexSiteSpec mismatch, calculator
tests) are unchanged.

## 4 · FAILED

None in this cycle's deliverables.

Carried forward from Cycle 7 S1 (still FAILED, not retried here):

- Amazon UK WebFetch — 503 × 3.
- eBay UK WebFetch — 403 × 3.

These mean the mandatory-research data-collection step cannot proceed
through WebFetch. The policy memory records this and names the two
paths forward (Option B headless fetcher, or manual admin research via
the Edit-research drawer that already ships).

## 5 · SKIPPED

- **Server-side add-to-cart counter migration.** Rule 7 forbids applying
  a new migration without a named approval phrase. The cards therefore
  render a clearly-labelled pending `—` with a tooltip explaining why,
  rather than fabricating a number. Recorded as a pending engineering
  decision for the owner, not silently omitted.

## 6 · NOT EXECUTED

- Actual Amazon UK + eBay UK research for the 10-product pilot. Cannot
  proceed until the access path is chosen (Option B headless fetcher
  authorisation, or manual admin research session). Policy now requires
  VERIFIED or NO_MATCH on both marketplaces before any product can be
  promoted past RESEARCH LEAD; infrastructure holds; data does not yet.

## 7 · CUSTOMER JOURNEYS COMPLETED

None (HQ is admin-only, not a customer journey). The admin journey
covered here:

1. Admin opens `/nex-native/hq` (any HQ page).
2. Left sidebar shows `X-Rated Belts` as a section with `Overview` +
   `Products` children.
3. Admin clicks `Products` → lands on the dedicated catalogue page.
4. Each card shows clear information (name · SKU · price · category ·
   status pill · pilot pill · supplier chip · competitor-research cell ·
   landed-cost summary) **plus** the new stat badges (`👁 0` / `🛒 —`).
5. Admin can still use grid-4/3/2/list layout selector, search, edit
   drawer, competitor-research editor, landed-cost editor — all reused
   via `ProductsPanelClient`, no second product-card design.

## 8 · LAUNCH BLOCKERS REMOVED

- Cycle 6 completion-gate exposure (research infrastructure built but
  research itself incomplete) is now sealed as a mandatory policy, not
  an aspiration. Any future cycle report missing the per-pilot ×
  per-marketplace register is a policy violation.
- The owner's `clear product cards for admin to see. and clear
  information on each product card in hq` requirement is BUILT, WIRED
  and VERIFIED on a dedicated route.

## 9 · REMAINING BLOCKERS

- Owner decision needed to unblock Amazon UK + eBay UK research:
  1. **Option B**: authorise a headless-browser fetcher
     (Browser Use / Skyvern) with named scope, OR
  2. **Manual admin research**: owner or trusted operator runs the
     Edit-research drawer manually against each pilot × channel cell.
- Owner decision needed for the add-to-cart counter:
  1. Authorise a sandbox migration adding a server-side counter table,
     OR
  2. Keep the honest `—` placeholder until a different metrics
     substrate is chosen.

## 10 · NEXT CONCRETE ENGINEERING ACTION

Depends on which blocker the owner picks first. In rank order:

1. If "Option B" is authorised — scaffold a minimal headless-browser
   fetcher restricted to amazon.co.uk and ebay.co.uk product URLs
   under an owner-named access test (5 products first, mirroring the
   earlier Option A test design).
2. If "manual admin research" is authorised — produce a per-pilot CSV
   intake worksheet so the operator can fill `price_pence · currency
   · delivery_mode · listing_url · match_quality` for each of the 10
   pilots × (Amazon UK, eBay UK) and we feed them through the sealed
   competitor-research save path (no new write surface needed —
   `/api/nex-native/hq/competitor-research/save` already enforces
   HTTPS and listing-URL shape).
3. If neither is chosen yet — hold. Do NOT fabricate prices or URLs.

Pre-existing Cycle 6 commitments remain in force: no supplier contact,
no sample requests, no price mutation on existing pilots, no
publication, no production DB / migration / deploy, no commits outside
the Rule 7.1 standing policy.
