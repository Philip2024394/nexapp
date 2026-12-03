# X-Rated approved marketplaces · Cycle 8 scope correction

**Owner-sealed:** 2026-12-02 (Cycle 8).
**Supersedes:** every earlier permitted-targets list in the X-Rated
research doctrine, in particular the Cycle 7 catalogue-refresh report
and the pre-correction Option A access-test instructions that referenced
`alibaba.com` and `biggo.id`.
**Status:** forward-looking doctrine. Historical references in evidence
bundles and the delivery ledger are preserved as record and are **not**
to be silently rewritten.

---

## 1 · The four approved marketplaces (and only four)

Every X-Rated research session, sub-agent, sourcing agent, access test
and documentation update must use the following four marketplaces, and
no others:

| # | Marketplace | Host | Purpose |
|---|---|---|---|
| 1 | Shopee Mall Indonesia | `shopee.co.id` | Primary Indonesian supplier discovery |
| 2 | Tokopedia | `tokopedia.com` | Alternative Indonesian supplier discovery |
| 3 | Amazon UK | `amazon.co.uk` | UK retail competitor research |
| 4 | eBay UK | `ebay.co.uk` | UK retail competitor research |

Adding a fifth marketplace requires a **new named owner approval**. It
may not be added quietly by a sub-agent, by a WebFetch probe, by an
evidence file, or by a "we just needed one more price check" exception.

---

## 2 · Removed from scope (not approved · do not use)

### 2.1 · Alibaba.com

- Never approved by the owner.
- Do **not** use, probe, test access to, recommend, or include in any
  agent brief, rulebook update, access-test register, research register,
  or doctrine doc as an approved sourcing destination.
- Any pre-correction document that referenced `alibaba.com` as a
  permitted target has been corrected (see §4 below) or, if it is a
  historical ledger / evidence entry, preserved with context.

### 2.2 · BigGo (`biggo.id`)

- Not approved as a supplier marketplace.
- Do **not** use as a sourcing destination or include in the
  supplier-research workflow.
- BigGo may be referenced only in historical Cycle 7 evidence files
  that record what Agent A actually did; it is not authorised going
  forward.

---

## 3 · Rationale

- Cycle 7 catalogue-refresh work (the full-trade-catalogue expansion)
  flagged `alibaba.com` and `biggo.id` in the permitted-targets list
  used by the Option A controlled-access research test. The owner
  reviewed that list on 2026-12-02 and clarified he had **never
  authorised either**.
- The X-Rated sourcing programme is deliberately restricted to the
  four hosts in §1. The restriction is upstream of every other
  research decision; narrowing it now prevents subsequent cycles from
  drifting back into unapproved hosts under the cover of "but it was
  cheaper" or "but it was one more data point".
- The Cycle 7 five-product access test was **not** executed. Any
  revised access test must use only the four approved marketplaces;
  silently substituting a different host would itself be a scope
  violation.

---

## 4 · Documents and code brought into line (BUILT)

### 4.1 · Owner-memory entries (forward-looking)

- `feedback_xrated_approved_marketplaces_cycle8_2026_12_02.md`
  (new · canonical seal of the Cycle 8 correction)
- `project_xrated_master_discovery_research_rulebook_2026_12_02.md`
  (Part 13 permitted targets · frontmatter description)
- `project_xrated_option_a_controlled_research_access_test_2026_12_02.md`
  (new scope-correction section · operational rule 1)
- `project_xrated_full_trade_catalogue_expansion_2026_12_02.md`
  (better-supplier-elsewhere wording · Alibaba not approved)
- `project_xrated_10_product_pilot_2026_12_02.md`
  (Supplier URL definition · Shopee Mall ID / Tokopedia only)
- `feedback_product_admin_supplier_url_and_edit_rule_2026_12_02.md`
  (approved purchase-page hosts · Shopee Mall ID + Tokopedia)

### 4.2 · Source code (nexapp repo)

- `src/components/nex-native/hq/supplier-source-button.tsx`
  Removed the `alibaba` / `1688` host-palette branch so legacy supplier
  URLs on those hosts render with the default fallback palette rather
  than being treated as a recognised approved supplier brand. The
  adjacent comment block now carries the Cycle 8 scope-correction note.
  The Shopee red / Tokopedia green / Amazon yellow / eBay green
  branches are unchanged.

### 4.3 · Intentionally **not** rewritten (historical record preserved)

The following files contain Cycle 7 or earlier references to
`alibaba.com` / `biggo.id`. They are **evidence of what happened in
those cycles** and must not be silently edited:

- `docs/engineering/NEX-DELIVERY-LEDGER.md`
  (prior ledger entries record Cycle 7 discovery and the
  five-URL access test instruction history)
- `docs/engineering/cycle-strict-completion-2026-12-02-xrated-cycle-3-quality-gate.md`
- `docs/engineering/cycle-strict-completion-2026-12-02-xrated-cycle-4-hq-card-redesign.md`
- `docs/engineering/cycle-strict-completion-2026-12-02-xrated-cycle-6-intake-readiness.md`
- `evidence/xrated-pilot-2026-12-02/supplier-sources.json`
- `evidence/xrated-pilot-2026-12-02/commercial-research.json`
- `evidence/xrated-pilot-2026-12-02/research-batch-P001-P005.json`
- `evidence/xrated-pilot-2026-12-02/research-batch-P006-P010.json`

Forward-looking scope is defined by §1 above. Historical content is
preserved exactly as it was recorded.

Unrelated hits on the word "Alibaba" in the LLM intelligence layer
(`src/lib/nex-native/intelligence/models/qwen25-*.ts` and
`types.ts`) are **author-attribution credits for the Qwen model
family** and have nothing to do with X-Rated sourcing. They remain
unchanged.

---

## 5 · Standing safeguards unchanged by this correction

The Cycle 8 scope correction narrows the marketplace list only. Every
other sealed safeguard remains in force exactly as written:

- No supplier contact.
- No sample purchase (G2 supplier sampling gate still requires a
  named owner approval per product).
- No publication (G3 live storefront gate not granted).
- No bulk purchase order and no live Stripe / PayPal activation
  (G4 gate not granted).
- No production database access, no production migration application,
  no production deployment (Supabase project
  `ijvqdvsvwtwxzcqmoqit` sealed).
- Three-gate authorisation structure, six-stage status ladder,
  nine-status taxonomy, never-fabricate rule, never-invent-URLs rule
  — all preserved.

## 6 · Explicitly out of scope of this correction

- **Section-cap vs 9-category reconciliation.** The Cycle 7 catalogue
  audit observed that the sandbox product set is organised under more
  than three product sections even though the X-Rated storefront
  carries a three-section cap. That is a **separate** owner decision
  (apply mig 239, raise the cap, or pivot to `tags`) and is not
  consolidated into this marketplace-scope correction. Keep them
  independent in reports.
- **Five-product access test.** The Cycle 7 access test was not
  executed. A revised test must use only the four approved
  marketplaces; it is **not** rerun as part of this doctrine
  correction.
- **Product records, approvals, and prices.** No existing product's
  status, price, approval state, or research record is modified by
  this correction.

## 7 · How to apply going forward

1. Any new X-Rated research task reads this doc plus the master
   rulebook before acting.
2. A sub-agent that proposes a host outside §1 must be rejected and
   the proposal returned to the owner for a new named approval.
3. Research outputs must record for each candidate which of the four
   approved marketplaces the data came from, or the explicit reason
   no approved-marketplace evidence was available (never a silent
   substitute from an unapproved host).
4. Code or UI that newly recognises a supplier host must be
   whitelist-based against §1, not denylist-based.
