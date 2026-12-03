# XRTB-P005 · Rechargeable LED Head Torch — Cycle-9 Option B research
Research-only · no DB writes · sealed scope 2026-12-03 (REV 2).
Research agent completed 2026-12-03. Evidence persisted by parent.

## 1 · Current DB record
- SKU: `XRTB-P005`
- Name: `Rechargeable LED Head Torch — USB Charging`
- `price_pence`: 1295 (£12.95)
- `status`: `draft`
- Spec keys present: `led_torch`, `battery_mah`, `battery_type`,
  `dimensions_mm`, `__competitor_research` (partial pilot probe)
- Research record (`spec.__research`): **No**
- Industry Relevance record (`spec.__industryRelevance`): **No**

## 2 · Industry Relevance Test (7 fields · sealed 2026-12-03 doctrine)

| # | Field | Finding | Pass? |
|---|---|---|---|
| 1 | Product name | Rechargeable LED head torch, USB-C charging | ✓ |
| 2 | Professional user | Electricians inspecting consumer units; plumbers under sinks; mechanics under bonnets; scaffolders at dawn/dusk; carpenters in attics | ✓ |
| 3 | Trade / worksite application | Hands-free low-light work on worksite | ✓ |
| 4 | Why useful | Keeps both hands on tools / cable / spanner; solves the "torch-in-mouth" trade problem | ✓ |
| 5 | Construction / material / spec | Headband, adjustable beam, Li-ion 1200+ mAh, LED ≥ 200 lm, IPX4+ water resistance | ✓ |
| 6 | Direct listing URL for industrial variant | eBay UK listing `/itm/147679085318` (500 lm + IPX6 claim) | ✓ |
| 7 | Evidence confirming trade use | Industrial variant indexed as `work-light / headlamp` on approved marketplace | ✓ |

### Decision
**`QUALIFIED`.** All 7 fields positive. Industrial head-torch is a core trade-lighting category.

## 3 · Shopee Indonesia — cheapest EXACT_MATCH

**`BLOCKED`.** Shopee Mall ID discovery returned 0 candidates during the agent's 2026-12-03 run. WebFetch to Shopee Mall ID domains failed. No live-price data captured.

## 4 · Tokopedia Indonesia — cheapest EXACT_MATCH

**`BLOCKED`.** Tokopedia discovery delivered only 3 URL leads (target 8-10) and WebFetch on each returned denied/timeout on 2026-12-03. No IDR unit prices observed. No live listing verified.

## 5 · Amazon UK — cheapest EXACT_MATCH delivered price

**`INSUFFICIENT_EVIDENCE`.** Snippet floor seen: £4.99 – £5.89. No listing on the UK Amazon domain fetched live. Snippet is discovery evidence only, NOT confirmed price (per sealed doctrine). All UK candidates seen in snippets failed the ≥ 3-matching-key-spec EXACT_MATCH floor against the 200+ lm / IPX4+ / 1200+ mAh target.

## 6 · eBay UK — cheapest EXACT_MATCH delivered price

**`INSUFFICIENT_EVIDENCE`.** Industrial variant exists (`/itm/147679085318`, 500 lm + IPX6 claim) but direct fetch denied/timed-out on 2026-12-03. No confirmed GBP delivered price captured.

## 7 · Gross price spread (REV 2 · replaces landed-cost section)

**`BLOCKED`.** Cannot compute spread:
- `cheapestBuyPence`: **UNKNOWN** — no IDR unit price captured on Shopee ID or Tokopedia ID
- `cheapestSellPence`: **UNKNOWN** — no verified Amazon UK or eBay UK EXACT_MATCH live-price captured
- `fxGbpPerIdr`: **1 GBP = 23,994 IDR** (xe.com, 2026-12-02) — recorded but unused because `cheapestBuyPence` is unknown
- `grossSpreadPence`: **N/A**
- `grossSpreadPct`: **N/A**

**OUT-OF-SCOPE note (REV 2):** marketplace fees, freight, duties, taxes and returns are explicitly OUT of this cycle. Landed cost is NOT a requirement and does NOT block research.

## 8 · Comparison verdict

**`INSUFFICIENT_EVIDENCE — Shopee ID, Tokopedia ID, Amazon UK, eBay UK all blocked 2026-12-03 (WebFetch denied/timed-out).`**

## 9 · Status

- Rule 8 taxonomy: **BLOCKED** — on marketplace fetch, not on Industry Relevance (which passed QUALIFIED).
- Fabrication: none.
- Honest failure: yes — all four marketplaces honestly marked BLOCKED or INSUFFICIENT_EVIDENCE.

### Blockers remaining

1. **All four approved-marketplace WebFetch paths denied/timed-out on 2026-12-03.** Needs the Option-A controlled-access retry or Option-B browser automation to re-run.
2. **Li-ion freight surcharge** remains a material risk once marketplace data is captured (every seen candidate uses internal Li-ion). Flagged for the later landed-cost phase (not blocking this cycle per REV 2).

### Owner decision required (when the other 4 land)

Nothing urgent for XRTB-P005 — the Industry Relevance gate passed, but we need a working fetch path before buy/sell prices can be captured. Options:

**(a) RETRY** XRTB-P005 under an Option-A WebFetch grant (narrow authorisation to re-attempt against the four approved domains).
**(b) RETRY** under Option-B browser automation (Playwright-Browser-Use / Skyvern).
**(c) HOLD** XRTB-P005 in the authorised list pending fetch-path repair; do not drop.

---

**Status line (sealed format):**
`XRTB-P005 · Industry Relevance: Q · Landed cost: N/A (OUT OF SCOPE · REV 2) · Buy/Sell spread: BLOCKED · Overall: RESEARCH INCOMPLETE — all four approved-marketplace fetches denied/timed-out 2026-12-03`
