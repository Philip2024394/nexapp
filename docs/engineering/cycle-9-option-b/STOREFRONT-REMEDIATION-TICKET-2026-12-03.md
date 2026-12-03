# Storefront remediation ticket · sealed 2026-12-03
Owner-authorised 2026-12-03. Separate from Cycle-9 Option B BUILD scope.
Status: **OPEN · AWAITING OWNER INVESTIGATION DECISIONS**.

## Scope
Three storefront data correctness issues surfaced by the 2026-12-03
X-Rated catalogue inventory. All issues affect LIVE storefront rows.
No automatic correction authorised. Owner instructed: **"Do not
automatically convert the suspected IDR values. Establish the original
currency and intended GBP selling prices first."**

## Issue 1 · Seventeen live products with suspected currency/unit error

The following live X-Rated products have `price_pence` values between
**19,000,000 and 345,000,000** pence. Rendered literally this is
**£190,000 to £3,450,000** per item — impossible for the product class.
Most likely original cause: IDR cents (Indonesian rupiah × 100) stored
where GBP pence was expected during a legacy seed.

| SKU | Current price_pence | Rendered GBP | Name |
|---|---:|---:|---|
| XRTB-001 | 125,000,000 | £1,250,000.00 | Classic Leather Tool Belt · 8-Pocket |
| XRTB-002 | 210,000,000 | £2,100,000.00 | Heavy-Duty Framer Rig |
| XRTB-003 | 65,000,000 | £650,000.00 | Electrician's Pouch · Compact |
| XRTB-004 | 48,000,000 | £480,000.00 | Roofer's Nail-Strip Pouch |
| XRTB-005 | 72,000,000 | £720,000.00 | Plumber's Tool Apron |
| XRTB-006 | 39,000,000 | £390,000.00 | Woodworker's Chisel Roll |
| XRTB-007 | 54,000,000 | £540,000.00 | Suspenders · Padded Shoulder System |
| XRTB-008 | 345,000,000 | £3,450,000.00 | Site Foreman Rig · Complete Set |
| XRTB-009 | 79,000,000 | £790,000.00 | 4-Pocket Framing Belt |
| XRTB-010 | 119,000,000 | £1,190,000.00 | Suspender Rig · Padded |
| XRTB-011 | 69,000,000 | £690,000.00 | Roofer's Tool Pouch |
| XRTB-012 | 49,000,000 | £490,000.00 | Drill Holster · Right-Hand |
| XRTB-013 | 49,000,000 | £490,000.00 | Drill Holster · Left-Hand |
| XRTB-014 | 29,000,000 | £290,000.00 | Hammer Loop · Swinger |
| XRTB-015 | 19,000,000 | £190,000.00 | Tape Measure Clip · Steel |
| XRTB-016 | 49,000,000 | £490,000.00 | Padded Suspender Risers |
| XRTB-017 | 299,000,000 | £2,990,000.00 | Heritage Leather Rig · Custom |

### Hypothesis (not authorised for action)
If the values were seeded as **IDR cents** (e.g. Rp 1,250,000 → 125,000,000),
the implied IDR prices would be:
- XRTB-001 Rp 1,250,000 (~£62)
- XRTB-002 Rp 2,100,000 (~£105)
- XRTB-008 Rp 3,450,000 (~£172)
- XRTB-015 Rp 190,000 (~£9.50)
These are plausible IDN marketplace prices for the product class — but
they are **IDN marketplace prices, not UK selling prices**. Converting
them directly to GBP pence without the full landed-cost + markup path
would under-price the catalogue.

### Investigation required (owner approvals needed before any change)
1. Confirm original data source (seed file, migration, import batch).
2. Confirm intended currency at seed time (GBP pence vs IDR cents).
3. For each SKU, produce the **intended UK selling price** via:
   - landed-cost assembly (freight + duty + VAT on IDN source), then
   - apply the sealed Universal Multi-Buy Pricing ×1.50 Buy-1 floor.
4. Decide per SKU: correct in place / archive / relist / depublish.
5. Only then: authorise DB write per SKU with a named approval phrase.

### Storefront exposure
Status: **LIVE**. These rows render to real customers on the storefront
right now. If an order comes in at the stated price before remediation,
there is a commercial / legal question. Owner may wish to depublish or
mark as draft pending remediation — this ticket does not do so
automatically.

## Issue 2 · Three live placeholder products

The following three live products contain placeholder names or
£1.00 placeholder prices:

| SKU | Current price_pence | Rendered GBP | Name |
|---|---:|---:|---|
| XRTB-020 | 100 | £1.00 | Scaffolder's Rig Belt · PLACEHOLDER NAME 2 |
| XRTB-026 | 100 | £1.00 | Site Hammer |
| XRTB-027 | 100 | £1.00 | Scaffolders Frog 9/21 |

### Investigation required
1. Per SKU: is this a real product awaiting completion, or a seed
   artefact that should be archived?
2. If real: full research pass under the Cycle-9 Option B pipeline
   (requires separate authorisation to add these to the authorised
   SKU list).
3. If seed artefact: archive per owner instruction (not auto-executed).

### Storefront exposure
Status: **LIVE at £1.00**. Same commercial exposure question as
Issue 1 at the opposite end of the scale.

## Issue 3 · Currency and pence conversion verification

Scope wider than this ticket: establish that `price_pence` across the
whole X-Rated catalogue (and across the nexapp product domain) is
consistently GBP pence as the schema contract expects. The 17 rows
above may be the symptom of a broader legacy seed that silently
stored IDR cents. Audit items required:

1. Enumerate every `nex_product` row with `price_pence > 1,000,000`
   across all businesses (not just X-Rated) and classify each.
2. Enumerate every `nex_product` row with `price_pence < 50` (sub-50p)
   across all businesses and classify each.
3. Confirm checkout and cart flows always treat `price_pence` as GBP
   pence (no silent currency switch in `nex_cart_line` or
   `nex_order_line`).
4. Confirm storefront renderers always format `price_pence` as GBP
   (never a bare number, never a different currency).
5. Document the schema contract in `docs/engineering/` so future seeds
   cannot silently reintroduce the issue.

### Deliverable
A separate currency-audit cycle report, owner-approved before any
remediation DB write. This ticket does not authorise an audit cycle
on its own — it records the need for one.

## Checkout correctness

In parallel: confirm that the three £1.00 placeholders and the
seventeen £190,000+ listings cannot complete a real card/PayPal
charge without a merchant intervention. If the checkout path accepts
them as-is, that is a second P0 to add to this ticket. (Not tested
in this cycle — scope was catalogue inventory only.)

## Next concrete step (decision needed from owner)

The owner has NOT authorised:
- any DB write to correct these rows,
- any depublish / archive action,
- any automatic IDR → GBP conversion,
- a broader currency audit cycle.

The owner HAS authorised: opening this ticket.

Awaiting owner direction on:
A. Depublish the 17 corrupted + 3 placeholder rows pending research (recommended for commercial-exposure reasons), or
B. Leave live, open the currency-audit cycle to establish intended prices, then remediate per SKU with named approval, or
C. Full catalogue retire-and-rebuild under the proven Cycle-9 pipeline (long path, lowest risk).

This ticket stays open until the owner names (A), (B) or (C).
