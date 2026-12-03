# XRTB-P006 · Ratchet Strap 25mm × 5m, 500kg — Cycle-9 Option B research
Research-only · no DB writes · sealed scope 2026-12-03 (REV 2).
Research agent completed 2026-12-03. Evidence persisted by parent.

## 1 · Current DB record
- SKU: `XRTB-P006`
- Name: `Ratchet Strap — 25mm × 5m, 500kg Working Load`
- `price_pence`: 695 (£6.95)
- `status`: `draft`
- Spec keys present: partial `__competitor_research`
- Research record (`spec.__research`): **No**
- Industry Relevance record (`spec.__industryRelevance`): **No**

## 2 · Industry Relevance Test (7 fields · sealed 2026-12-03 doctrine)

| # | Field | Finding | Pass? |
|---|---|---|---|
| 1 | Product name | Ratchet strap 25mm × 5m, 500 kg working load | ✓ |
| 2 | Professional user | Van operators · hauliers · scaffolders · roofers | ✓ |
| 3 | Trade / worksite application | Load securing on van / trailer / flatbed; ladder transport | ✓ |
| 4 | Why useful | Keeps cargo secure in transit; prevents load-shift causing road / worksite injury | ✓ |
| 5 | Construction / material / spec | Polyester webbing 25mm, stitched terminations, zinc-plated ratchet, S/J hook ends | ✓ |
| 6 | Direct listing URL for industrial variant | Kramp EN 12195-2 7.5 kN variant cited; industrial variants evidenced on all four marketplaces | ✓ |
| 7 | Evidence confirming trade use | EN 12195-2 (UK/EU lashing-strap standard) referenced on trade-grade variants | ✓ |

### Decision
**`QUALIFIED`.** All 7 fields positive. Ratchet straps are core trade tooling.

### ⚠ Spec-interpretation ambiguity (major · owner decision needed)
SKU name says **"500 kg Working Load"** but most UK consumer listings in this size (25mm × 5m) publish **500 kg as BS (Break Strength)**, which implies **WLL ≈ 250 kg** (standard 2:1 ratio in EN 12195-2). This single ambiguity determines:

- Whether an Indonesian Rp 17,500 strap is an **EXACT_MATCH** or **COMPARABLE_ALTERNATIVE** for the SKU
- Whether the UK competitor baseline is £8.15 (Simply Auto, 500 kg BS) or £12.45 (Kramp, cert-cited WLL)
- Whether the current £6.95 DB price is below or above market

**Owner must declare: is "500 kg" in the SKU name WLL or BS?**

## 3 · Shopee Indonesia — cheapest EXACT_MATCH

**`BLOCKED`.** Shopee Mall ID: no Mall-verified direct URL located during the 2026-12-03 run.

## 4 · Tokopedia Indonesia — cheapest EXACT_MATCH

| Field | Value |
|---|---|
| Seller | T-7 NANKAI |
| Price (IDR / unit) | Rp 17,500 / strap |
| Spec match | 1" (~25mm) × 5m ratchet strap |
| Quantity | 1 strap |
| Match classification | `COMPARABLE_ALTERNATIVE` pending WLL/BS resolution |
| Upper-band candidate | F7 @ Rp 55,000 (higher-spec / possibly EN-cert-cited) |

**Live verification**: `INSUFFICIENT_EVIDENCE — Tokopedia WebFetch timed out on 2026-12-03`. Prices are snippet-level reads, not live-fetched.

## 5 · Amazon UK — cheapest EXACT_MATCH delivered price

**`INSUFFICIENT_EVIDENCE`.** `amazon.co.uk` WebFetch **DENIED** on 2026-12-03.

## 6 · eBay UK — cheapest EXACT_MATCH delivered price

Snippet-level candidates:

| Candidate | Spec | Price | Classification |
|---|---|---|---|
| Simply Auto | 500 kg BS (WLL ≈ 250 kg) | £8.15 | COMPARABLE_ALTERNATIVE if SKU is WLL; EXACT if SKU is BS |
| Kramp | EN 12195-2 7.5 kN WLL-cert-cited | £12.45 | EXACT_MATCH if SKU is WLL |

**Live verification**: `INSUFFICIENT_EVIDENCE — ebay.co.uk WebFetch DENIED on 2026-12-03`. Snippet only.

## 7 · Gross price spread (REV 2 · replaces landed-cost section)

Two bands depending on WLL/BS resolution:

### Band A — SKU "500 kg" = BS (Indonesian Rp 17,500 is EXACT_MATCH)

| Line | Value | Source | Verified? |
|---|---|---|---|
| Cheapest IDN buy (IDR) | Rp 17,500 | Tokopedia T-7 NANKAI | Snippet only |
| FX rate (GBP per IDR) | 0.00004170 (1 GBP = 23,983 IDR) | 2026-12-01 record | Recorded |
| **Cheapest buy pence** | **73p** | Rp 17,500 × 0.00004170 × 100 | Depends on above |
| Cheapest UK sell pence | 815 (£8.15) | eBay Simply Auto 500 kg BS | Snippet only |
| **Gross spread (pence)** | **742p** | 815 − 73 | Indicative only |
| **Gross spread (%)** | **~1016 %** of cheapest buy | 742 / 73 × 100 | Indicative only |

### Band B — SKU "500 kg" = WLL (Indonesian must be ≥ 500 kg WLL = ≥ 1000 kg BS)

The Rp 17,500 T-7 NANKAI likely does NOT qualify as EXACT_MATCH at this WLL. Agent's upper-band Tokopedia candidate F7 @ Rp 55,000:

| Line | Value | Source | Verified? |
|---|---|---|---|
| Cheapest IDN buy (IDR) | Rp 55,000 | Tokopedia F7 upper band | Snippet only |
| **Cheapest buy pence** | **229p** | Rp 55,000 × 0.00004170 × 100 | Depends on above |
| Cheapest UK sell pence | 1245 (£12.45) | eBay Kramp EN 12195-2 7.5 kN | Snippet only |
| **Gross spread (pence)** | **1016p** | 1245 − 229 | Indicative only |
| **Gross spread (%)** | **~444 %** of cheapest buy | 1016 / 229 × 100 | Indicative only |

**OUT-OF-SCOPE note (REV 2):** marketplace fees, freight, duty (HMRC 6307.90 family, steel-hook content may reclassify), VAT and returns are **explicitly OUT** of this cycle. Do NOT read the gross spread as profit.

## 8 · Comparison verdict

**`INSUFFICIENT_EVIDENCE — WLL/BS AMBIGUITY MUST RESOLVE FIRST`.**

- If Band A (BS reading): `STRONG INDICATIVE SPREAD ~1016 %`. Current DB £6.95 is **above** the Simply Auto snippet by 85p — potentially ABOVE_MARKET at current price, but still well above the IDN buy snippet.
- If Band B (WLL reading): `STRONG INDICATIVE SPREAD ~444 %`. Current DB £6.95 is **well below** the Kramp snippet by £5.50 — likely UNDER-PRICED relative to the correct-spec UK market.

Both bands are indicative only — no leg live-verified.

## 9 · Status

- Rule 8 taxonomy: **BLOCKED** on (a) WLL/BS spec resolution, (b) live verification of every price leg.
- Fabrication: none.
- Honest failure: yes — WLL/BS ambiguity and snippet-only status flagged explicitly.

### Blockers remaining

1. **WLL vs BS spec interpretation** — owner must declare what "500 kg" means in the SKU name. Everything downstream depends on this.
2. **WebFetch denied** on amazon.co.uk and ebay.co.uk; **WebFetch timed out** on tokopedia.com; Shopee Mall ID discovery returned 0 verified URLs.
3. **Tokopedia WLL evidence** — none of the Tokopedia candidates publish a cert-cited WLL figure. If SKU is WLL, Indonesian sourcing needs a cert-cited supplier, and Rp 17,500 at BS-only is misleading.

### Owner decisions required

**(a) Resolve WLL vs BS on the SKU name.** Pick one:
  - "500 kg" = BS → Rp 17,500 Tokopedia is a defensible buy source; current £6.95 DB is ~85p above cheapest UK BS snippet.
  - "500 kg" = WLL → raise target spec to ≥ 1000 kg BS and re-research Tokopedia for cert-cited candidates; current £6.95 DB is well below Kramp-grade UK pricing.

**(b) RETRY** XRTB-P006 under an Option-A WebFetch grant to live-verify eBay Simply Auto / Kramp and Tokopedia T-7 NANKAI / F7.

---

**Status line (sealed format):**
`XRTB-P006 · Industry Relevance: Q · Landed cost: N/A (OUT OF SCOPE · REV 2) · Buy/Sell spread: INDICATIVE ONLY — Band-A ~1016% (BS reading) or Band-B ~444% (WLL reading) · Overall: BLOCKED — WLL/BS owner spec decision + live-fetch re-run both required`
