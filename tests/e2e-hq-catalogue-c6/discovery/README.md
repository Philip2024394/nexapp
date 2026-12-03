# X-Rated discovery module · Option B build · sealed 2026-12-02

Owner-approved build scope per memory
`project_xrated_option_b_build_scope_2026_12_02.md`.

**Two objectives only:**

1. Cheapest suitable Indonesian supplier (Tokopedia PRIMARY · Shopee Mall SECONDARY).
2. UK competitor price (Amazon UK + eBay UK).

**Excluded this build:** landed cost · delivery · freight · duty · VAT ·
overhead · 45% markup · final sell price. (Doctrine preserved for later phase.)

## Files

| File                                    | Role                                                                                |
| :-------------------------------------- | :---------------------------------------------------------------------------------- |
| `queries.mjs`                           | Per-SKU query generator — Indonesian-language for Tokopedia/Shopee, English for UK. |
| `rank-and-emit.mjs`                     | Reads `raw-candidates/<SKU>.json`, matches targetSpec + pack qty, emits JSONB.      |
| `raw-candidates/<SKU>.json`             | Raw WebSearch output per SKU, 4 marketplaces, honest nulls where missing.           |
| `emitted/<SKU>.competitor-research.json` | Final `CompetitorResearch` JSONB keyed under `__competitor_research`.               |
| `run-build.mjs`                         | Orchestrator — reads every SKU's raw candidates, emits every output, prints totals. |

## Raw candidates shape

```jsonc
{
  "sku": "XRTB-P001",
  "name": "...",
  "targetSpec": { ... },                       // copied from cycle9-manifest.json
  "retrievedAt": "2026-12-02T...Z",
  "fx": { "ratePerGbp": 19800, "source": "google-indexed 2026-12-02", "recordedAt": "..." },
  "candidates": {
    "tokopedia":   [ { ... 14-field record ... }, ... ],
    "shopee_mall": [ { ... } ],
    "amazon_uk":   [ { ... } ],
    "ebay_uk":     [ { ... } ]
  }
}
```

Each candidate record carries the 14 fields from the sealed doctrine
(`feedback_xrated_indonesian_google_discovery_method_2026_12_02.md`):
`directListingUrl` · `originalTitle` · `englishDescription` · `sellerName` ·
`marketplace` · `priceIdr` · `retrievedAt` · `specs` · `packQuantity` ·
`stock` · `ratings` · `certificationClaim` + `certificationVerified` (SEPARATE) ·
`deliveryCopy` · `matchClassification`. Any field unknown = `null`.
Never invent · snippet = discovery evidence, not live-price confirmation.

## No delivery / markup / landed cost

This build does not touch:

- `src/lib/nex-native/landed-cost/`
- `PricingOpportunityPanel` markup math
- `nex_product.spec.__landed_cost`

Everything written here is **sandbox JSON only**. No DB writes. No commits.
