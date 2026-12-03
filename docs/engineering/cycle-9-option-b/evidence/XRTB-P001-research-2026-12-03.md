# XRTB-P001 · PTFE Thread Seal Tape — Cycle-9 Option B research
Research-only · no DB writes · sealed scope 2026-12-03 (REV 2).
Research agent completed 2026-12-03. Evidence persisted by parent.

## 1 · Current DB record
- SKU: `XRTB-P001`
- Name: `PTFE Thread Seal Tape — 12mm × 10m White`
- `price_pence`: 95 (£0.95)
- `status`: `draft`
- Spec keys present: partial `__competitor_research` (pilot probe)
- Research record (`spec.__research`): **No**
- Industry Relevance record (`spec.__industryRelevance`): **No**

## 2 · Industry Relevance Test (7 fields · sealed 2026-12-03 doctrine)

| # | Field | Finding | Pass? |
|---|---|---|---|
| 1 | Product name | PTFE thread seal tape, 12mm × 10m white | ✓ |
| 2 | Professional user | Plumber · pipe fitter · HVAC engineer · gas engineer | ✓ |
| 3 | Trade / worksite application | Thread sealing on compression and screwed pipe joints | ✓ |
| 4 | Why useful | Prevents leaks on potable-water, heating and gas connections; replaces hemp/paste on modern fittings | ✓ |
| 5 | Construction / material / spec | Virgin PTFE 0.075mm×12mm×10m · WRAS-approved density tier · BS 7786:2006 referenced | ✓ |
| 6 | Direct listing URL for industrial variant | eBay UK `/itm/257012139658` | ✓ |
| 7 | Evidence confirming trade use | Industrial PTFE thread-seal stocked as trade plumbing consumable | ✓ |

### Decision
**`QUALIFIED`.** All 7 fields positive. PTFE thread seal tape is core plumbing trade kit — no household-use ambiguity.

## 3 · Shopee Indonesia — cheapest EXACT_MATCH

**`BLOCKED`.** WebSearch returned zero `shopee.co.id` results during the 2026-12-03 run; direct WebFetch to Shopee Mall ID denied. Route blocked at discovery level — no candidates to rank.

## 4 · Tokopedia Indonesia — cheapest EXACT_MATCH

Primary candidate (agent's cheapest defensible EXACT_MATCH after rejecting a promo outlier):

| Field | Value |
|---|---|
| Seller | T6 SUMBER CAHAYAKU |
| Price (IDR / unit) | Rp 3,000 / roll |
| Spec match | 12mm × 10m white PTFE thread seal tape |
| Quantity | 1 roll |
| Match classification | `EXACT_MATCH` (agent's reading — not live-verified due to WebFetch timeout) |
| Rejected outlier | TORA @ Rp 2,250 — promo, not defensible as baseline |

**Live verification**: `INSUFFICIENT_EVIDENCE — Tokopedia WebFetch timed out 60s × 3 attempts on 2026-12-03`. Price is agent's best read from snippet-level discovery, NOT a live-fetched price.

## 5 · Amazon UK — cheapest EXACT_MATCH delivered price

**`INSUFFICIENT_EVIDENCE`.** Snippet floor observed: **£2.97** — Newsome (ASIN B007L3HO8K). Direct `/dp/B007L3HO8K` fetch **DENIED** by the WebFetch permission layer on 2026-12-03. Not elevated to verified.

## 6 · eBay UK — cheapest EXACT_MATCH delivered price

**`INSUFFICIENT_EVIDENCE`.** Snippet floor observed: **£1.19** — Hot-Flow listing. Direct `/itm/<item>` fetch **DENIED** by the WebFetch permission layer on 2026-12-03. Not elevated to verified.

## 7 · Gross price spread (REV 2 · replaces landed-cost section)

| Line | Value | Source | Verified? |
|---|---|---|---|
| Cheapest IDN buy (IDR / unit) | Rp 3,000 | Tokopedia T6 SUMBER CAHAYAKU | Snippet only — fetch timed out |
| FX rate (GBP per IDR) | 0.00004184 | x-rates.com target (fetch DENIED), agent used value in-memory | Source cited but not live-verified |
| **Cheapest buy pence** | **12.55p** | computed: Rp 3,000 × 0.00004184 × 100 | Depends on both lines above |
| Cheapest UK sell pence (Amazon) | 297 (£2.97) | Newsome B007L3HO8K | Snippet only — fetch DENIED |
| Cheapest UK sell pence (eBay) | 119 (£1.19) | Hot-Flow | Snippet only — fetch DENIED |
| **Cheapest sell pence (either)** | **119 (£1.19)** | eBay floor | Snippet only |
| **Gross spread (pence)** | **106.45p** | 119 − 12.55 | Indicative only — no leg is live-verified |
| **Gross spread (%)** | **848 %** of cheapest buy | 106.45 / 12.55 × 100 | Indicative only |

**OUT-OF-SCOPE note (REV 2):** marketplace fees, freight (sea LCL / Royal Mail), import duty (HMRC 3919.10 family), VAT and returns are **explicitly OUT** of this cycle. Do NOT read the gross spread as profit.

## 8 · Comparison verdict

**`INSUFFICIENT_EVIDENCE — STRONG INDICATIVE SPREAD` conditional on verification.**

The snippet-level reading points to a potentially very strong resale opportunity (indicative spread ≥ 65% below cheapest UK snippet, indicative 8× markup headroom over IDN buy). However, **all four approved-marketplace direct fetches were DENIED or timed-out** on 2026-12-03, so **no leg of the comparison is live-verified**. Under sealed doctrine, snippet ≠ confirmed price.

Verdict: `INSUFFICIENT_EVIDENCE — STRONG INDICATIVE SPREAD pending live Tokopedia + eBay UK + Amazon UK direct-fetch re-run`.

## 9 · Status

- Rule 8 taxonomy: **BLOCKED** on live verification of every price leg, despite Industry Relevance passing QUALIFIED and the agent capturing snippet-level evidence on all four marketplaces.
- Fabrication: none.
- Honest failure: yes — every snippet-only datum is flagged as such.

### Cross-check vs current DB price
Current DB `price_pence = 95` (£0.95) is **below** both the cheapest indicative UK sell snippet (£1.19 eBay) AND the cheapest indicative UK sell snippet with Amazon factored (£2.97). This means the current live X-Rated price may be under-priced relative to the market — **flagged for owner review, no DB mutation**.

### Blockers remaining

1. **WebFetch permission layer denied** direct fetches to `amazon.co.uk`, `ebay.co.uk`, `trade-tariff.service.gov.uk`, `x-rates.com` on 2026-12-03.
2. **WebFetch timed-out** on `tokopedia.com` (60s × 3 attempts).
3. **Shopee Mall ID discovery** returned zero results — route blocked at discovery level.

### Owner decision required (when the other SKUs land)

**(a) RETRY** XRTB-P001 under an Option-A WebFetch grant covering the four approved domains. The research structure is ready; only live verification remains.
**(b) RETRY** under Option-B browser automation.
**(c) LOCK IN** the snippet-level indicative spread as PROVISIONAL and continue to sourcing-decision discussion knowing the data is not verified. **Not recommended per sealed doctrine.**

---

**Status line (sealed format):**
`XRTB-P001 · Industry Relevance: Q · Landed cost: N/A (OUT OF SCOPE · REV 2) · Buy/Sell spread: INDICATIVE ONLY — no leg live-verified · Overall: RESEARCH INCOMPLETE — Tokopedia + Amazon UK + eBay UK direct-fetch denied/timed-out 2026-12-03; strong indicative spread (~848% over cheapest IDN buy) awaiting live verification`
