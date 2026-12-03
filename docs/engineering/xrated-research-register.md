# X-Rated Belts · Master Product Discovery & Research Register

**Owner-sealed 2026-12-02 rulebook Part 6** · Permanent engineering
register tracking every candidate product through the nine-status
approval ladder. Append-only by convention · never delete a row,
mark it `REJECTED` or `BLOCKED` with the reason and keep the
history visible.

HQ-admin only. This file documents state captured in
`nex_product.spec.__competitor_research` and
`nex_product.spec.__landed_cost` for each candidate, plus any
supplementary intelligence not represented in JSONB (e.g. supplier
reference, compliance posture, decision rationale).

## Status ladder (rulebook Part 3)

1. **RESEARCH LEAD** — identified in the four-marketplace sweep.
2. **SUPPLIER VERIFIED** — supplier exists, contactable, has track
   record (Mall badge / Power Merchant / equivalent).
3. **SAMPLE REQUESTED** — supplier agreed to provide a sample for
   assessment.
4. **SAMPLE TESTED** — sample received + tested against the
   category-specific quality gate.
5. **QUALITY APPROVED** — passes the quality gate · sample test
   evidence recorded.
6. **COMMERCIALLY APPROVED** — landed-cost + 45 % markup confirms
   margin; supplier terms acceptable.
7. **LISTING APPROVED** — owner-authorised to publish on the
   X-Rated storefront.
8. **PUBLISHED** — live customer-facing product; status=`live` in
   `nex_product`.
9. **REJECTED** / **BLOCKED** — terminal states. Reason recorded.

## Record shape

Each candidate is one row:

| Field | Shape | Source |
| --- | --- | --- |
| `sku` | `XRTB-P###` canonical SKU | `nex_product.sku` |
| `product_id` | UUID | `nex_product.id` |
| `name` | human-readable | `nex_product.name` |
| `department / category` | taxonomy identifiers | `nex_product.department_id`, `nex_product.category_id` |
| `status_ladder` | one of the nine states above | tracked here |
| `discovered_from` | source marketplace / referrer | this file |
| `supplier_candidate` | shop name + storefront URL | this file |
| `supplier_evidence_ref` | internal research record id | `spec.__pilot.supplier_evidence_ref` |
| `competitor_research` | 4-marketplace structured data | `spec.__competitor_research` |
| `landed_cost` | GBP breakdown + 45 % markup recommendation | `spec.__landed_cost` |
| `compliance_posture` | EN388, CE, TM search outcome | this file |
| `sample_decision` | approved / rejected + reason | this file |
| `owner_decision` | SIGN-OFF phrase + date | this file |
| `notes` | free-form, append-only | this file |

## Pilot cohort · XRTB-P001 … XRTB-P010

Owner-authorised 10-product pilot (memory
`project_xrated_10_product_pilot_2026_12_02`). All ten rows live in
sandbox `kdstoyyeygcopkogqsyv` as `status=draft`. Full research is
blocked on the Option-A controlled-access test passing — see
`project_xrated_option_a_controlled_research_access_test_2026_12_02`.

| SKU | Name (working) | Status | Research gate |
| --- | --- | --- | --- |
| XRTB-P001 | _tbd_ | RESEARCH LEAD | Option A access test |
| XRTB-P002 | _tbd_ | RESEARCH LEAD | Option A access test |
| XRTB-P003 | _tbd_ | RESEARCH LEAD | Option A access test |
| XRTB-P004 | _tbd_ | RESEARCH LEAD | Option A access test |
| XRTB-P005 | Rechargeable LED Head Torch — USB Charging | RESEARCH LEAD | Option A access test |
| XRTB-P006 | _tbd_ | RESEARCH LEAD | Option A access test |
| XRTB-P007 | _tbd_ | RESEARCH LEAD | Option A access test |
| XRTB-P008 | _tbd_ | RESEARCH LEAD | Option A access test |
| XRTB-P009 | _tbd_ | RESEARCH LEAD | Option A access test |
| XRTB-P010 | _tbd_ | RESEARCH LEAD | Option A access test |

> **Row-filling procedure.** Pull `name`, `department_id`,
> `category_id` and any existing competitor / landed-cost blobs
> straight from `nex_product` — do not duplicate the record here.
> This register is the narrative companion, not a second source
> of truth.

## Rules (rulebook summary)

- Four-marketplace research per candidate (Amazon UK, eBay UK,
  Shopee Mall, Tokopedia). Partial progress is acceptable; every
  channel records its own `match_quality` so missing channels show
  as `RESEARCH PENDING`.
- Shopee Mall is the **priority** source (rulebook Part 1), and
  Mall-badge sellers are preferred but **Mall badge ≠ quality
  certification**.
- 45 % markup on landed cost, not on supplier cost, and **never**
  on margin. `recommended_price_pence` is advisory; `price_pence`
  is only changed by an explicit edit from the admin.
- Preserve existing IDs, SKUs, eBay / Amazon research. Do not
  create duplicate records.
- Supplier / competitor research is admin-only; it must never
  leak to a customer-facing surface. `scrubLandedCostFromSpec`
  and `scrubCompetitorResearchFromSpec` enforce this at the
  public page boundary.
- Ten-product pilot: do not begin full research on all ten until
  the Option-A controlled-access test passes (five-product
  dry-run).

## History

- **2026-12-02** · Register sealed. Pilot cohort pre-created in
  sandbox. HQ admin UI delivers: four-marketplace cell + editor,
  landed-cost editor (`spec.__landed_cost`), `price_pence`
  invariant at the server-action boundary, public-page scrub
  chain updated.

- **2026-12-02 · Cycle 2 · hardening + owner correction.**
  Changes this cycle:
  1. **Primary button corrected.** Owner directive: the marketplace
     brand-coloured button must open the *exact same product's*
     listing page, never a search-results page. Implementation:
     `src/components/nex-native/hq/competitor-research-cell.tsx`
     primary action is now `entry.listingUrl` (admin-verified HTTPS
     URL only); when no verified URL has been stored yet the tile
     shows a muted `Research pending` chip plus a small dashed
     `Find on <Channel> →` helper link (labelled explicitly as a
     search page, NOT the product's listing). The research helper
     is secondary styling only — the brand-coloured primary CTA
     is reserved for the verified listing.
  2. **Machine-readable category quality gates.** Added
     `src/lib/nex-native/xrated-quality-gates/{types,rules,assess}.ts`
     with seven per-category rule tables — tool belts/holders,
     gloves/PPE, hand tools/blades, workwear/clothing, tool
     storage/accessories, electrical/plumbing, construction/
     workshop. Rule kinds: `mandatory_spec`, `numeric_range`,
     `one_of`, `compliance_marker`, `physical_check`,
     `brand_tm_check`. Human-verification rules (physical, TM)
     return `requires_review` by default and only pass when the
     admin explicitly flips a boolean at
     `spec.__quality_evidence.<field>` — the mechanical gate
     cannot quietly mark a physical hardness test as PASS.
     Compliance markers accept either an explicit reference
     string or the literal `"not_applicable"` — never a bare
     boolean, never invented certifications.
  3. **Adversarial invariant tests.** Added
     `src/lib/nex-native/landed-cost/__tests__/price-invariant.test.ts`
     (exactly-one `.update()` call · spec only · no `price_pence` ·
     session check precedes DB access · UUID validation precedes
     DB access · `requireHqAdmin` wrapped with not-authorised
     return · GBP/IDR separation at the `sumLandedCostPence`
     signature level · IDR impostor fields ignored).
  4. **Public-boundary adversarial tests.** Added
     `src/lib/nex-native/landed-cost/__tests__/public-boundary.test.ts`
     asserting the public product page imports both scrub helpers,
     composes them, never writes the admin-only subkeys back,
     never mutates its inputs, and returns the same reference
     when neither subkey is present.
  5. **Register updated** with cycle evidence (this entry).

  Totals after Cycle 2: 8 test files, 109 tests, 0 failures,
  duration 434ms. Typecheck filtered to touched files: 0 errors
  (baseline noise in `tests/e2e/*` and `src/lib/nex/*` pre-existed).

  **Not executed in Cycle 2** (honest gaps):
  - Live browser round-trip against a running dev server · dev
    server was not started in this cycle · HQ admin session not
    exercised through a real browser. BROWSER-TESTED status for
    the save/reload/partial-update flows is deferred.
  - Live Supabase sandbox DB roundtrip proving `price_pence`
    unchanged after a real landed-cost write · DB-TESTED status
    deferred. Code-level invariant is asserted statically by the
    adversarial tests above.
  - Unauthorised-actor server-action probe against a real session
    boundary · code-level fail-closed pattern asserted statically;
    end-to-end negative test deferred.
  - Option A controlled-access five-product dry-run · XRTB-P001
    through XRTB-P010 remain `RESEARCH LEAD` until Option A
    passes, per memory
    `project_xrated_option_a_controlled_research_access_test_2026_12_02`.
