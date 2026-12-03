# XRTB-P003 · Microfibre Cleaning Cloths — Cycle-9 Option B research
Research-only · no DB writes · sealed scope 2026-12-03.
Research agent completed 2026-12-03.

## 1 · Current DB record
- SKU: `XRTB-P003`
- Name: `Microfibre Cleaning Cloths — 5 Pack, 30×30cm`
- `price_pence`: 495 (£4.95)
- `status`: `draft`
- Spec keys present: partial `__competitor_research` (pilot probe only)
- Research record present (`spec.__research`): **No**
- Industry Relevance record (`spec.__industryRelevance`): **No**
- Landed cost (`spec.__landed_cost.landedUnitCostPence`): **No**

## 2 · Industry Relevance Test (7 fields · sealed 2026-12-03 doctrine)

Per the sealed Industry Relevance Rule, **microfibre cloth is the
owner's named canonical example of ambiguous-use**. Default is
`INDUSTRY RELEVANCE UNVERIFIED` → treat as `PENDING` unless **all 7
fields pass positively**.

| # | Field | Finding | Pass? |
|---|---|---|---|
| 1 | Product name | Microfibre cleaning cloth, 30×30cm, multi-pack | — |
| 2 | Professional user (named trade) | No trade-user evidence found in approved marketplace candidates. Candidates frame use as household / kitchenware / dish | ✘ |
| 3 | Trade / worksite application | None stated on any candidate. Adverse evidence: kitchen-ware cleaning, dish-cloth framing | ✘ |
| 4 | Why useful on a worksite | No candidate establishes a trade problem it solves | ✘ |
| 5 | Construction / material / spec | **No candidate records**: GSM, denier, polyester/polyamide blend, edge treatment, solvent resistance, lint class | ✘ |
| 6 | Direct listing URL for industrial variant | None identified on an approved marketplace | ✘ |
| 7 | Evidence confirming trade use | **Adverse evidence only**: see §2.1 below | ✘ |

### 2.1 · Adverse household-use evidence held

- **Tokopedia** candidate slug contains: `lap-mikro-...untuk-pembersihan-kitchenware-...` — explicitly kitchenware cleaning.
- **Shopee Mall ID** candidate slug ends `-Towel-Rumah` (Rumah = home/household in Indonesian).
- **eBay UK** `/itm/175692673145` title: `Reusable Dish Cloths`.
- **Amazon UK** `/dp/B0DK4R2NSW` title: general `All-Purpose` household framing.

### 2.2 · Decision

**`PENDING` — `INDUSTRY RELEVANCE UNVERIFIED`.**

Zero of 7 fields pass positively. Multiple positive **household** evidence excerpts and zero positive **workshop** evidence excerpts were held. Per sealed rule, ambiguous-use with positive household evidence does NOT auto-qualify, and the gate failure blocks downstream price work.

### 2.3 · Secondary data-integrity flag

The briefing SKU is a **5-pack**. Every candidate held across all four approved marketplaces is a **10-pack**. Target-spec mismatch would need resolution before any re-research — or the SKU target should be changed to a 10-pack to match market reality.

## 3 · Tokopedia candidates
**NOT EXECUTED.** Correctly blocked at the Industry Relevance gate per briefing rule 4 and sealed doctrine. No fabrication.

## 4 · Shopee Mall ID candidates
**NOT EXECUTED.** Same reason.

## 5 · Amazon UK — cheapest EXACT_MATCH
**NOT EXECUTED.** Same reason.

## 6 · eBay UK — cheapest EXACT_MATCH
**NOT EXECUTED.** Same reason.

## 7 · Landed cost assembly
**N/A.** Industry Relevance gate blocks cost work.

## 8 · Multi-buy tier table (Buy 1 · Buy 3 · Buy 10)
**BLOCKED** on relevance gate. No fabrication.

## 9 · Competitor comparison verdict
**N/A.**

## 10 · Status

- Rule 8 taxonomy: **BLOCKED** — blocked on Industry Relevance gate.
- Fabrication: none.
- Honest failure: yes — gate correctly stopped price research.

### Owner decision required

Choose one before XRTB-P003 moves off the authorised list:

**(a) DROP** XRTB-P003 from the Cycle-9 Option B authorised SKU list and from the X-Rated catalogue roadmap. Reason: household-use evidence dominates, no trade segment identified.

**(b) AUTHORISE RE-RESEARCH** with a tightened query set targeting professional detailing / workshop / lens-wipe / calibrated-instrument microfibre cloths (named GSM ≥ 300, solvent-resistant, split-fibre or similar industrial-grade spec), AND fix the target-spec to **10-pack** (matching market reality) OR hold 5-pack and accept that EXACT_MATCH will be scarce. Requires your explicit authorisation phrase.

**(c) CHANGE TARGET SKU** to a different industrial cleaning consumable (e.g. shop rags, workshop paper wipes) that is unambiguously trade-use. Requires your explicit authorisation phrase and a new SKU selection.

---

**Status line (sealed format):**
`XRTB-P003 · Industry Relevance: P · Landed cost: N/A · Multi-buy pricing: BLOCKED · Overall: INDUSTRY RELEVANCE UNVERIFIED — gate blocks price work`
