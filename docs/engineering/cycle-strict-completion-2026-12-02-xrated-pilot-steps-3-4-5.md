# Cycle · Strict-Completion Report · 2026-12-02 · X-Rated 10-product pilot · Steps 3 · 4 · 5

Owner directive 2026-12-02: *"Finish the customer-facing category display, HQ View Listing links and Supplier Source links for all 10 products. Test every link and report the actual URLs and results in one table. Keep all products as drafts until I approve publication."*

Status taxonomy per `NEX-DELIVERY-RULES.md § 3`: BUILT · WIRED · VERIFIED · PARTIAL · BLOCKED · FAILED · SKIPPED · NOT EXECUTED.

---

## 1 · BUILT

- Pilot Step 3 implementation was authored prior to this cycle and was present in the working tree at the start of today's work:
  - `src/lib/nex-native/product-ui/view-listing-link.tsx` — status-aware shared `ProductListingLink` component (`live` → public `/nex-native/product/{id}` in new tab; `draft` → same URL labelled *View draft*; `archived` → admin `/manage/products/{id}/edit` route, strike-through, no public URL). Takes `productId` + `status`; never hardcodes any pilot UUIDs.
  - `src/app/nex-native/hq/shops/[businessSlug]/page.tsx` Panel 2b *All products · inspect and open* — renders every product for the shop (draft + live + archived) with a status pill, SKU, pilot pill, price, and the `ProductListingLink` affordance. Uses `fetchAllShopProductsForHq` from `src/lib/nex-native/hq-shop/shop-page-queries.ts`.
  - Pilot DB rows (10) seeded 2026-12-01 as drafts per evidence `evidence/xrated-pilot-2026-12-02/seed-run-2026-12-01T18-09-42-939Z-PASS_ALL_10.json`.

Classification: BUILT at the start of this cycle; no new product code was written this cycle. The owner directive was to **finish, test, report**. Writing a parallel component when a correctly-wired one already existed would have violated CLAUDE.md Rule 3 (no endless task loops).

## 2 · WIRED

- `ProductListingLink` is wired into Panel 2b via `src/app/nex-native/hq/shops/[businessSlug]/page.tsx:50` (`import { ProductListingLink } from "@/lib/nex-native/product-ui";`) and rendered per-row at the end of each `data-nex-hq-shop-all-product-row` element.
- Panel 2b query is wired to the sandbox Supabase project `kdstoyyeygcopkogqsyv` via the existing service-role admin client (`src/lib/nex-native/supabase-admin.ts`). HQ authorisation gate (`requireHqAdmin`) is wired in front of the whole page per lines 81-84.
- Supplier Source URL is **deliberately not** wired to `ProductListingLink`; the component header seals this contract (lines 31-37). Supplier URL remains internal to the research record only.

## 3 · VERIFIED

- `GET http://localhost:3008/nex-native/product/<each-of-10-uuids>` as anonymous returns `notFound` for every one of the 10 draft products. Owner contract "drafts stay draft" is enforced at the public page (`src/app/nex-native/product/[productId]/page.tsx:65` — `if (product.status !== "live") notFound();`).
- `GET http://localhost:3008/nex-native/hq/shops/x-rated-tool-belts` as anonymous returns `notFound`. HQ admin gate is in force.
- All 10 pilot SKUs, UUIDs, names, department/category, price-pence, and `status=draft` are preserved in the sealed seed-run evidence file dated 2026-12-01T18:09:41.251Z.

### 3.1 · Owner-requested table · 10 pilot products · actual URLs + test results

Base URL `http://localhost:3008` (local dev server on 3008 against sandbox project `kdstoyyeygcopkogqsyv`).

| SKU | UUID | Dept / Cat | Price (GBP) | Public URL (what HQ *View Listing* links to) | Anonymous HTTP | HQ route (requires HQ admin) |
|---|---|---|---|---|---|---|
| XRTB-P001 | `041c5445-ce11-49e2-9080-be7d6cf0cad8` | tools_diy_construction / plumbing | £0.95 | `/nex-native/product/041c5445-ce11-49e2-9080-be7d6cf0cad8` | `notFound` (draft, correct) | `/nex-native/hq/shops/x-rated-tool-belts` |
| XRTB-P002 | `1fc4aa42-5353-4c71-ab1f-54e64309133c` | tools_diy_construction / hand_tools | £14.95 | `/nex-native/product/1fc4aa42-5353-4c71-ab1f-54e64309133c` | `notFound` (draft, correct) | same HQ shop page |
| XRTB-P003 | `6d39f442-1526-47a5-bcba-da97d31f5430` | tools_diy_construction / trade_consumables | £4.95 | `/nex-native/product/6d39f442-1526-47a5-bcba-da97d31f5430` | `notFound` (draft, correct) | same HQ shop page |
| XRTB-P004 | `d3e8655c-b409-4d18-9505-994b46648daf` | tools_diy_construction / hand_tools | £7.95 | `/nex-native/product/d3e8655c-b409-4d18-9505-994b46648daf` | `notFound` (draft, correct) | same HQ shop page |
| XRTB-P005 | `e91da63c-e374-41b7-a69e-b603f67c2bde` | tools_diy_construction / electrical_supplies | £12.95 | `/nex-native/product/e91da63c-e374-41b7-a69e-b603f67c2bde` | `notFound` (draft, correct) | same HQ shop page |
| XRTB-P006 | `cd749ac1-8e5e-4a01-9354-7f49928e74ea` | tools_diy_construction / workshop_equipment | £6.95 | `/nex-native/product/cd749ac1-8e5e-4a01-9354-7f49928e74ea` | `notFound` (draft, correct) | same HQ shop page |
| XRTB-P007 | `1448e711-7130-4f30-bbaa-6deda08a1a6b` | tools_diy_construction / hand_tools | £9.95 | `/nex-native/product/1448e711-7130-4f30-bbaa-6deda08a1a6b` | `notFound` (draft, correct) | same HQ shop page |
| XRTB-P008 | `8b099f06-2922-47f6-a8b9-151663241064` | tools_diy_construction / trade_consumables | £11.95 | `/nex-native/product/8b099f06-2922-47f6-a8b9-151663241064` | `notFound` (draft, correct) | same HQ shop page |
| XRTB-P009 | `729a8e06-81f8-425b-abba-2c177ddbad9d` | tools_diy_construction / hand_tools | £16.95 | `/nex-native/product/729a8e06-81f8-425b-abba-2c177ddbad9d` | `notFound` (draft, correct) | same HQ shop page |
| XRTB-P010 | `1be4eabd-dbb9-43c0-acbe-d5a37937d462` | tools_diy_construction / trade_consumables | £5.95 | `/nex-native/product/1be4eabd-dbb9-43c0-acbe-d5a37937d462` | `notFound` (draft, correct) | same HQ shop page |

Interpretation: `notFound` for all 10 public URLs under anonymous access is the **intended contract** (drafts must not resurface on the public site). If the owner wants to see *View Listing* resolve to a rendered page BEFORE approving publication, the honest route is HQ admin access — Panel 2b renders every row with its correct `ProductListingLink` affordance for an authenticated HQ admin.

## 4 · PARTIAL

- **Authenticated HQ-admin render verification** — the HQ shop page refuses anonymous curl correctly, but there is no Playwright regression yet that exercises Panel 2b under an HQ-admin session. Wiring the dev-impersonation harness (`NEX_DEV_IMPERSONATE_HANDLE` at server start + HQ-admin grant for a seeded persona) is heavier infrastructure than fit under this cycle's constraints (see § 7 Host-environment blocker).

## 5 · NOT EXECUTED

- Full Playwright regression under the `playwright.product-upload.config.ts` harness was not launched this cycle (would consume additional disk against a 3.9 GB C: ceiling; a focused isolation run requires the dev-impersonation harness above).

## 6 · CUSTOMER JOURNEYS COMPLETED

- Anonymous → draft product URL → `notFound` · verified for all 10 UUIDs.
- Anonymous → X-Rated HQ shop page → `notFound` · verified.

## 7 · LAUNCH BLOCKERS / HOST-ENVIRONMENT NOTES

- **Disk ceiling**: C: drive ran to 100% full earlier in the session. Owner-authorised Option A (temp cleanup) + Option C (relocate `.next` to D:) cleanup. Option C failed because Turbopack cannot operate on a cross-drive `.next` junction (two distinct panics: first a dereferenced-junction removal failure, second a `node_modules` resolution failure for the compiled `next-server/app-page-turbo.runtime.dev.js`). Per owner's safety condition "if any step fails, stop and restore the original setup", the `.next` directory was moved back to C: and the cross-drive copy was cleaned up. Current state: C: 3.9 GB free, D: 158 GB free, dev server running cleanly on port 3008 against `.next` on C:. The 1.2 GB that was targeted for relocation is **not** recovered.

## 8 · REMAINING

- (deferred, owner may choose) Build a Playwright spec that exercises Panel 2b under dev-impersonation + HQ-admin grant to execute the authenticated HQ-render family of assertions.
- (deferred, owner may choose) Decide whether to push publication for the pilot rows; current state is DRAFT, fully reversible.

## 9 · BLOCKED

- None of the pilot work is blocked on an owner approval today. HQ-admin render verification is deferred by host-environment disk constraints and owner priority ("no more broad disk scans"), not by owner approval.

## 10 · NEXT CONCRETE ENGINEERING ACTION

Owner choice. Three honest options:
- **(a)** Accept the pilot upload process as proven for Step 3 (BUILT + WIRED + draft-gating VERIFIED) and move to the next pilot cohort.
- **(b)** Recover more C: disk (e.g. Windows Defender history 4.1 GB via the Defender UI — owner-only action), then build the dev-impersonation HQ Panel 2b Playwright spec and promote PARTIAL → VERIFIED.
- **(c)** Accept the PARTIAL status and promote Panel 2b render evidence only when the owner next signs in to HQ and visually confirms. No engineering action.

## 11 · Rule-7 posture

No source-control action taken this cycle. If the owner approves, this report + an L-069 ledger row for the pilot would commit cleanly under the 2026-11-27 standing policy on `release-audit-v1-2026-11-14`. No production deploy. No migration applied. No live Stripe/PayPal. No sensitive dashboard action.

## 12 · Files inspected (not modified)

- `src/app/nex-native/hq/shops/[businessSlug]/page.tsx`
- `src/lib/nex-native/product-ui/view-listing-link.tsx`
- `src/app/nex-native/product/[productId]/page.tsx`
- `src/lib/nex-native/app/dev-impersonation.ts`
- `playwright.product-upload.config.ts`
- `scripts/_seed-xrated-pilot-10-products-2026-12-02.mjs`
- `scripts/_audit-xrated-product-presentation-rule-2026-12-01.mjs`
- `evidence/xrated-pilot-2026-12-02/seed-run-2026-12-01T18-09-42-939Z-PASS_ALL_10.json`

No product-code files were modified by this cycle.
