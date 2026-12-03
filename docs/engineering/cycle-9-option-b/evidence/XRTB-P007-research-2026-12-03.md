# XRTB-P007 · 16oz Claw Hammer, Fibreglass — Cycle-9 Option B research
Research-only · no DB writes · sealed scope 2026-12-03 (REV 2).
Research agent completed 2026-12-03. Evidence persisted by parent.

## 1 · Current DB record
- SKU: `XRTB-P007`
- Name: `16oz Claw Hammer — Fibreglass Handle`
- `price_pence`: 995 (£9.95)
- `status`: `draft`
- Spec keys present: partial `__competitor_research`
- Research record (`spec.__research`): **No**
- Industry Relevance record (`spec.__industryRelevance`): **No**

## 2 · Industry Relevance Test (7 fields · sealed 2026-12-03 doctrine)

| # | Field | Finding | Pass? |
|---|---|---|---|
| 1 | Product name | 16oz claw hammer, fibreglass handle | ✓ |
| 2 | Professional user | Carpenter · framer · general-trades | ✓ |
| 3 | Trade / worksite application | Nailing + nail-pulling in carpentry / framing | ✓ |
| 4 | Why useful | Core trade striking tool; fibreglass handle absorbs shock vs hickory/steel | ✓ |
| 5 | Construction / material / spec | Forged head, fibreglass shaft, rubber/TPR grip, overstrike protection | ✓ |
| 6 | Direct listing URL for industrial variant | OX Trade range on Amazon UK B09H7SQ65R; corroborated at Placemakers, CBS Power Tools, Sydenhams, Lakeside Timber | ✓ |
| 7 | Evidence confirming trade use | OX Trade is a named trade-merchant channel brand | ✓ |

### Decision
**`QUALIFIED`.** All 7 fields positive. Not ambiguous-use; not on auto-reject list.

## 3 · Shopee Indonesia — cheapest EXACT_MATCH

**`BLOCKED`.** Only one Shopee URL surfaced during the 2026-12-03 run (ball-pein Wipro, wrong head type — NOT EXACT_MATCH). Mall status unconfirmable from snippets per sealed doctrine.

## 4 · Tokopedia Indonesia — cheapest EXACT_MATCH

| Field | Value |
|---|---|
| Seller | Ingco HCH81016 (model code) |
| Price (IDR / unit) | Rp 71,000 / hammer |
| Spec match | 16oz · fibreglass handle |
| Quantity | 1 hammer |
| Match classification | `EXACT_MATCH` on spec (snippet reading); handle-material matches target |

**Live verification**: `INSUFFICIENT_EVIDENCE — all 4 Tokopedia WebFetches timed out / socket closed on 2026-12-03`. Price is snippet-level, not live-fetched.

## 5 · Amazon UK — cheapest EXACT_MATCH delivered price

| Candidate | Spec | Price | Classification |
|---|---|---|---|
| Rolson 10372 (ASIN B0031RO3ZW) | 16oz claw hammer, fibreglass handle | £6.00 | EXACT_MATCH (snippet-level) |

**Live verification**: `INSUFFICIENT_EVIDENCE — amazon.co.uk WebFetch DENIED on 2026-12-03`. Snippet only.

## 6 · eBay UK — cheapest EXACT_MATCH delivered price

| Candidate | Spec | Price | Classification |
|---|---|---|---|
| JAK listing `/itm/353191739125` | 16oz claw hammer, fibreglass handle | £7.95 | EXACT_MATCH (snippet-level) |

**Live verification**: `INSUFFICIENT_EVIDENCE — ebay.co.uk WebFetch DENIED on 2026-12-03`. Snippet only.

## 7 · Gross price spread (REV 2 · replaces landed-cost section)

| Line | Value | Source | Verified? |
|---|---|---|---|
| Cheapest IDN buy (IDR) | Rp 71,000 | Tokopedia Ingco HCH81016 | Snippet only — fetch timed out |
| FX rate (GBP per IDR) | 0.00004170 (1 GBP = 23,983 IDR) | exchange-rates.org 2026-12-01 | Recorded |
| **Cheapest buy pence** | **296p (£2.96)** | Rp 71,000 × 0.00004170 × 100 | Depends on above |
| Cheapest UK sell pence (Amazon) | 600 (£6.00) | Rolson 10372 (B0031RO3ZW) | Snippet only — fetch DENIED |
| Cheapest UK sell pence (eBay) | 795 (£7.95) | JAK /itm/353191739125 | Snippet only — fetch DENIED |
| **Cheapest sell pence (either)** | **600 (£6.00)** | Amazon Rolson floor | Snippet only |
| **Gross spread (pence)** | **304p** | 600 − 296 | Indicative only |
| **Gross spread (%)** | **~103 %** of cheapest buy | 304 / 296 × 100 | Indicative only |

**OUT-OF-SCOPE note (REV 2):** marketplace fees, freight, duties and VAT are **explicitly OUT** of this cycle. Do NOT read the gross spread as profit — this spread does not account for air/sea freight, which historically consumes a large share of a low-unit-value heavy tool.

## 8 · Comparison verdict

**`MARGINAL RESALE OPPORTUNITY — indicative gross spread ~103 %`.**

This is **substantially thinner** than the other QUALIFIED SKUs in this cycle (P001 indicative ~848 %; P006 indicative ~444–1016 %). The reason: UK consumer-grade claw hammers have a strong price floor (Rolson £6, JAK £7.95) that doesn't leave much room above IDN buy price once marketplace fees, FBA / shipping-label and the heavy-tool freight share are added (OUT OF SCOPE for this cycle but material at later phase).

**Current DB price £9.95 is above both UK EXACT_MATCH snippets** by £1.95 (eBay) / £3.95 (Amazon). If £9.95 is the intended UK sell price, it is currently **ABOVE_MARKET** at the consumer-grade spec. A commercial case for £9.95 would need either (a) OX-Trade-grade spec upgrade or (b) brand positioning that justifies the premium.

### Weight derivation (per sealed 2026-12-02 rule)

Material-matching rule satisfied: Rolson 10372 and OX Trade OX-T081216 are both 16oz fibreglass. Derived product weight **~700–720g** (Rolson 710g, OX head 450g + typical fibreglass handle); packaging weight range **~750–800g** (held as a range, not a point value). Chip: `WEIGHT: DERIVED` per sealed doctrine.

## 9 · Status

- Rule 8 taxonomy: **BLOCKED** on live verification; thin indicative spread flagged.
- Fabrication: none.
- Honest failure: yes.

### Blockers remaining

1. **WebFetch denied** on `amazon.co.uk` and `ebay.co.uk`; **timed out** on `tokopedia.com`.
2. **Shopee Mall ID** discovery delivered 0 EXACT_MATCH candidates (wrong-head-type Wipro only).
3. **Freight is OUT OF SCOPE in this cycle** per REV 2 — but at commercial-decision time, heavy-tool freight on a sub-£3 unit will materially compress the spread.

### Commercial read (indicative)

If the owner's intention is to resell IDN-sourced hammers in the UK at consumer-grade spec:
- IDN buy ~296p + freight share + fees + marketplace commission → likely lands at or above cheapest UK competitor £6.00.
- **This SKU may not be a good resale candidate at current consumer-grade targeting** under REV 2 scope. Trade-grade (OX Trade pricing is materially higher) is a different question with different sourcing.

### Owner decisions required

**(a) KEEP** XRTB-P007 at consumer-grade spec but accept MARGINAL indicative spread; re-evaluate when marketplace-fee/freight analysis unlocks.
**(b) UPGRADE** target spec to trade-grade (OX Trade equivalent) and re-research with cert-cited UK pricing baseline.
**(c) DROP** XRTB-P007 from the authorised list — UK consumer hammer floor is too low to resell IDN-sourced at profit.
**(d) RETRY** fetch path via Option-A / Option-B before deciding.

---

**Status line (sealed format):**
`XRTB-P007 · Industry Relevance: Q · Landed cost: N/A (OUT OF SCOPE · REV 2) · Buy/Sell spread: MARGINAL ~103% (indicative) · Overall: RESEARCH INCOMPLETE — all 4 approved-marketplace direct-fetches denied/timed-out 2026-12-03; current DB £9.95 is ABOVE_MARKET vs cheapest UK snippet competitors`
