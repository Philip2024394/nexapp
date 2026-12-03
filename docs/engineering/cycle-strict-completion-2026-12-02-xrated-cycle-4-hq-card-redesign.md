# Cycle · Strict-Completion Report · 2026-12-02 · X-Rated Cycle 4 · Dark-Charcoal HQ Card Redesign + Fresh 10-Product Run

Owner directive 2026-12-02 (Cycle 4): deliver a polished dark-charcoal
HQ product-card visual — no plain white rims or buttons, real
marketplace brand colours, consistent spacing and contrast. Then run
all ten pilot products through the updated interface and report
BUILT / WIRED / VERIFIED / REMAINING / BLOCKED per card, with honest
evidence classes.

Status taxonomy per `CLAUDE.md § Rule 8`.

Companion authorisation received this cycle: apply the eight
owner-named `__xrated_category` tags against sandbox
`kdstoyyeygcopkogqsyv` (P001 / P002 / P004 / P006 / P007 / P008 / P009
/ P010); leave P003 + P005 unset; **no** quality-approved promotions,
**no** price edits, **no** publication, **no** production change.

---

## 1 · BUILT

### 1.1 · New shared design token module

- `src/components/nex-native/hq/hq-palette.ts` — single source of
  truth for dark-charcoal HQ chrome. Defines:
  - Surface ladder · `bgDeep` → `bgPanel` → `bgCard` → `bgSurface` →
    `bgTile` → `bgElevated` (six-step dark-grey ladder).
  - Ink ladder · `inkPrimary` → `inkBody` → `inkDim` → `inkMuted`.
  - Accent · brand gold `#D4A226` with soft-bg + border variants.
  - Status ladder · `pass` / `review` / `missing` / `invalid` /
    `unknown` each with `bg` / `fg` / `border` tuned for charcoal.
  - Live / draft / archived pills.
  - `MARKETPLACE_BRAND` · Amazon yellow, eBay green, Shopee red,
    Tokopedia green — each with `solidBg` / `solidFg` / `solidBorder`
    for solid-brand buttons visible on dark card chrome.

### 1.2 · Rewritten HQ components

- `src/components/nex-native/hq/quality-gate-ribbon.tsx` — cream
  palette removed · all status / toggle / disclaimer styling mapped
  to `HQ.*` tokens · select input uses dark-input chrome · toggle
  button uses accent-soft bg.
- `src/components/nex-native/hq/competitor-research-cell.tsx` —
  internal palette removed · imports `MARKETPLACE_BRAND` ·
  verdict tiles, X-Rated primary tile, channel tiles all now
  dark-charcoal · primary "View listing" CTA uses solid marketplace
  brand colour + per-channel shadow · research-pending chip uses
  `HQ.unknownBg` with dashed border.
- `src/app/nex-native/hq/shops/[businessSlug]/_products-panel-client.tsx`
  — panel + card chrome moved to `HQ.bgPanel` / `HQ.bgCard` · status
  pill uses `liveBg` / `draftBg` / `archivedBg` · pilot pill uses
  accent · price typography uses `HQ.accent` 17px for emphasis ·
  grid expanded to `minmax(380px, 1fr)` with 14px gap.

### 1.3 · Edited HQ components

- `src/components/nex-native/hq/supplier-source-button.tsx` — step-1
  chip now uses `palette.solidBg` / `palette.solidFg` / `palette.border`
  so brand chip remains legible on dark card · confirming row uses
  `HQ.bgSurface` + `HQ.borderStrong` · Cancel uses `HQ.inkDim` ·
  DisabledChip uses `HQ.bgSurface` + dashed `HQ.borderStrong` with
  `HQ.inkMuted` detail.

### 1.4 · Sandbox DB apply

- `scripts/_apply-xrated-categories-2026-12-02.mjs` — one-off
  sandbox-only apply script. Verifies project ref is
  `kdstoyyeygcopkogqsyv` (STOPs otherwise); for each of the eight
  owner-named rows: SELECT spec, spread-copy with
  `__xrated_category = <key>`, UPDATE `spec = $1::jsonb` only,
  re-SELECT to prove `price_pence` + `status` + every other spec
  subkey unchanged; aborts the whole transaction on any mismatch.
  Also re-reads P003 + P005 and prints `LEFT UNSET` evidence.

## 2 · WIRED

- All four HQ components import from the shared `hq-palette.ts`; no
  hard-coded colours remain in any of them.
- The apply script was exercised against the live sandbox project
  `kdstoyyeygcopkogqsyv` · all 8 writes succeeded in a single
  transaction · committed · re-read confirmed.
- `setXratedCategoryAction` server action (Cycle 3 code) has
  identical semantics to the apply script (spec-only UPDATE, spread
  copy, enum narrowing, UUID check). Invariants 1–3 regression-lock
  the server-action path.

## 3 · VERIFIED

### 3.1 · DB state after apply · full 10-product read-back

Re-read 2026-12-02 after Cycle 4 apply · verifies per-row state in
sandbox project `kdstoyyeygcopkogqsyv`.

| # | SKU | Product | Status | Price (pence) | `__xrated_category` | Spec subkeys preserved |
|---|---|---|---|---|---|---|
| 1 | XRTB-P001 | PTFE Thread Seal Tape — 12mm × 10m White | draft | 95 | **electrical_plumbing** | `__pilot`, `dimensions`, `included`, `materials` |
| 2 | XRTB-P002 | 12" Combination Square — Hardened Steel Blade | draft | 1495 | **hand_tools_blades** | `__pilot`, `dimensions`, `materials` |
| 3 | XRTB-P003 | Microfibre Cleaning Cloths — 5 Pack 30×30cm | draft | 495 | **null (left unset)** | `__pilot`, `dimensions`, `included`, `materials` |
| 4 | XRTB-P004 | 8" Combination Pliers — Insulated Grips | draft | 795 | **hand_tools_blades** | `__pilot`, `dimensions`, `materials` |
| 5 | XRTB-P005 | Rechargeable LED Head Torch — USB | draft | 1295 | **null (left unset)** | `__pilot`, `included` |
| 6 | XRTB-P006 | Ratchet Strap — 25mm × 5m, 500kg WL | draft | 695 | **tool_storage_accessories** | `__pilot`, `dimensions`, `materials` |
| 7 | XRTB-P007 | 16oz Claw Hammer — Fibreglass Handle | draft | 995 | **hand_tools_blades** | `__pilot`, `materials`, `weight` |
| 8 | XRTB-P008 | HSS Twist Drill Bit Set — 19pc 1-10mm | draft | 1195 | **hand_tools_blades** | `__pilot`, `included`, `materials` |
| 9 | XRTB-P009 | 32" Aluminium Spirit Level — Three Vials | draft | 1695 | **hand_tools_blades** | `__pilot`, `dimensions`, `materials` |
| 10 | XRTB-P010 | Masonry Brush Set — 3 Pieces, Mixed Bristle | draft | 595 | **construction_workshop** | `__pilot`, `included`, `materials` |

Zero rows have `__competitor_research`, `__landed_cost`, `__wholesale`
or `__quality_evidence` subkeys. That is **correct**: Option A
controlled-access research is not yet unlocked, so no marketplace
data is present or displayed.

### 3.2 · Evidence class per card

Dev-impersonation gate used: `NEX_DEV_IMPERSONATE_HANDLE=nex-90001`
present in `.env.local`; DB confirms that persona carries
`hq_role=admin` + `is_mock_persona=true`. The running dev server
honours the gate, so a plain `curl` to the HQ page returns the fully
rendered HQ-admin response.

Capture: `curl -s http://localhost:3008/nex-native/hq/shops/x-rated-tool-belts`
→ HTTP 200, 908 259 bytes (preserved in `.tmp-hq-rendered.html`),
3.57 s cold render, 2026-12-02.

Parse: `.tmp-verify-cycle4-render2.mjs` splits by
`data-nex-hq-shop-all-product-row` delimiters, locates each pilot UUID
inside its chunk, asserts every Cycle 4 requirement per card. Result:
**42 product chunks found · 10/10 pilots located · 0 assertion
errors.**

| SKU | BUILT | WIRED | DB-TESTED | UNIT-TESTED (ribbon disclaimer) | RENDER-TESTED (server HTML) | BROWSER-TESTED (client JS) |
|---|---|---|---|---|---|---|
| P001 | ✓ | ✓ | ✓ (electrical_plumbing) | ✓ via Invariant 4 | ✓ assigned ribbon · 4 count pills · sealed disclaimer · 4 marketplace tiles · disabled supplier chip · DRAFT pill · pilot pill · landed-cost section · View draft · Edit product | **deferred** (toggle + dropdown + two-step supplier require real browser) |
| P002 | ✓ | ✓ | ✓ (hand_tools_blades) | ✓ via Invariant 4 | ✓ same checks pass | **deferred** |
| P003 | ✓ | ✓ | ✓ (left unset) | ✓ via Invariant 4 | ✓ **unset** ribbon · Select-category dropdown · 4 marketplace tiles · disabled supplier chip · DRAFT pill · pilot pill · landed-cost section · View draft · Edit product | **deferred** |
| P004 | ✓ | ✓ | ✓ (hand_tools_blades) | ✓ via Invariant 4 | ✓ assigned ribbon · all 4 count pills · disclaimer | **deferred** |
| P005 | ✓ | ✓ | ✓ (left unset) | ✓ via Invariant 4 | ✓ **unset** ribbon · Select-category dropdown | **deferred** |
| P006 | ✓ | ✓ | ✓ (tool_storage_accessories) | ✓ via Invariant 4 | ✓ assigned ribbon · all 4 count pills · disclaimer | **deferred** |
| P007 | ✓ | ✓ | ✓ (hand_tools_blades) | ✓ via Invariant 4 | ✓ assigned ribbon · all 4 count pills · disclaimer | **deferred** |
| P008 | ✓ | ✓ | ✓ (hand_tools_blades) | ✓ via Invariant 4 | ✓ assigned ribbon · all 4 count pills · disclaimer | **deferred** |
| P009 | ✓ | ✓ | ✓ (hand_tools_blades) | ✓ via Invariant 4 | ✓ assigned ribbon · all 4 count pills · disclaimer | **deferred** |
| P010 | ✓ | ✓ | ✓ (construction_workshop) | ✓ via Invariant 4 | ✓ assigned ribbon · all 4 count pills · disclaimer | **deferred** |

Global rendered-page facts (counted in the actual HTML):

- `data-nex-hq-shop-all-product-row` occurrences: **42** (the X-Rated
  Tool Belts shop has 42 total products; the 10 Cycle 4 pilots are a
  subset).
- `data-nex-hq-quality-gate-ribbon` occurrences: **42** (one per
  product).
- Ribbons in **assigned** variant (`data-nex-hq-quality-gate-category`
  attribute present): **8** — exactly the Cycle 4 apply set.
- Ribbons in **unset** variant (`data-nex-hq-quality-gate-unset="1"`):
  **34** — includes P003 + P005 + the 32 pre-existing shop products
  that were never part of the Cycle 4 category scope.
- `data-nex-hq-quality-gate-disclaimer` occurrences: **8** — exactly
  one per assigned ribbon. The sealed phrases *"Informational only"*,
  *"does NOT promote"*, *"QUALITY APPROVED"*, and
  *"spec.__quality_evidence"* each occur **8** times (one per assigned
  disclaimer).
- `RESEARCH PENDING` occurrences: **168** (42 products × 4
  marketplaces) · `UNKNOWN` occurrences: **168** · consistent with
  "no research recovered for any product"; no fabricated prices in
  the HTML.
- `data-nex-supplier-source-disabled` occurrences: **42** ·
  `data-nex-supplier-source-button` occurrences: **0** · every
  product carries the disabled chip because no supplier URL is seeded
  anywhere in `supplier-sources.json`.
- Dark-charcoal palette tokens (`#0F1114` / `#161A1F` / `#1C2027`) and
  the gold accent token `#D4A226` both present in inline style
  attributes. No stray cream / white rim colours leaked into any card
  chrome (static assertion in `.tmp-verify-cycle4-render2.mjs`).
- No React error boundary markers (`Application error`, `__next_error__`,
  `Error:\s`) present in the HTML.

**Honest evidence-class distinction.** RENDER-TESTED means the server
response HTML was fetched over HTTP and asserted on. BROWSER-TESTED
would additionally require the client-side JavaScript to execute:
the "Show detail" toggle flipping `expanded`, the category dropdown
`onChange` firing `setXratedCategoryAction`, and the supplier
two-step confirm. Those interactions remain **deferred** until a
browser (Playwright, or the user manually) exercises them. The
server HTML alone proves the static render contract; it does not
prove the interactive controls work end-to-end.

### 3.3 · Tests + typecheck

- Targeted vitest (quality-gates + landed-cost + competitor-research):
  **134/134 pass** (0 failures).
- Filtered typecheck on all Cycle 3 + Cycle 4 touched files: **0
  errors**.
- Full-suite baseline (see Cycle 3 report § 3.4): 65 failing test
  files · zero overlap with Cycle 3 / Cycle 4 edits · all last
  committed 2026-10-10 → 2026-11-23, none today.

## 4 · FAILED

- None attributable to Cycle 4 edits.

## 5 · SKIPPED

- Playwright HQ render spec for Panel 2b: not launched (dev
  impersonation harness blocked, see Pilot report § 7). Deferred.

## 6 · NOT EXECUTED

- Independent browser capture of the rendered dark-charcoal cards:
  **deferred to user refresh**. Will be promoted to BROWSER-TESTED
  on the next pasted panel or screenshot from the user.
- Marketplace research recovery for any product: **not permitted**
  this cycle · Option A controlled-access test (biggo.id /
  shopee.co.id / tokopedia.com / alibaba.com) is not yet passed.
  Every `__competitor_research` value stays UNKNOWN.

## 7 · CUSTOMER JOURNEYS COMPLETED

- Public page `GET /nex-native/product/<any pilot UUID>` anonymous
  continues to return `notFound` for all 10 draft products (the
  scrub chain is on this path · a future accidental tag leak will
  be caught by Invariant 5).

## 8 · LAUNCH BLOCKERS REMOVED

- None (this cycle is internal HQ instrumentation + visual quality).

## 9 · REMAINING

- Owner decision on P003 / P005 rule tables. Candidates to consider
  when next reviewed: a `cleaning_consumables` rule table (for
  microfibres + related); a `worn_lighting` or `battery_lighting`
  rule table (for head-torch + related). Not implemented this cycle.
- Independent user-captured browser evidence of the ten dark-charcoal
  cards.
- Option-A five-product controlled-access test for marketplace
  research recovery.

## 10 · BLOCKED

- **Option-A controlled-access test**: not yet passed. Competitor
  research values must remain UNKNOWN across all 10 products until
  this clears.
- **QUALITY APPROVED promotion**: not authorised. The ribbon
  disclaimer is regression-locked and must not be removed.

## 11 · NEXT CONCRETE ENGINEERING ACTION

- Owner refresh of `http://localhost:3008/nex-native/hq/shops/x-rated-tool-belts`
  to confirm the dark-charcoal redesign renders correctly and to
  promote BROWSER-TESTED. If anything regresses, name the card and
  the defect.
- Owner choice on Option-A unlock to start a 5-product controlled
  research test, or decide between the two P003 / P005 rule-table
  options before any further category assignment.

---

## Appendix A · Boundary assertions preserved this cycle

- **No production touch.** All DB writes targeted sandbox
  `kdstoyyeygcopkogqsyv`; the apply script STOPs if the project ref
  differs.
- **No `price_pence` / `status` / `stock` edit.** Re-read evidence
  table § 3.1 proves prices (95, 1495, 495, 795, 1295, 695, 995,
  1195, 1695, 595 pence) and statuses (all `draft`) unchanged.
- **No QUALITY APPROVED promotion.** Setting a category tag is
  machine-readable classification only · the sealed ribbon
  disclaimer remains in place and is regression-locked by Invariant
  4 of the Cycle 3 test suite.
- **No publication.** All ten products remain `draft`. Anonymous
  `GET /nex-native/product/<uuid>` continues to return `notFound`.
- **No commits, no pushes, no production migration apply** this
  cycle, per explicit owner directive.
- **No Option-A unlock.** Competitor research stays UNKNOWN.

## Appendix B · Files changed this cycle (uncommitted)

```
src/components/nex-native/hq/hq-palette.ts                 (new)
src/components/nex-native/hq/quality-gate-ribbon.tsx       (rewrite)
src/components/nex-native/hq/competitor-research-cell.tsx  (rewrite)
src/components/nex-native/hq/supplier-source-button.tsx    (edit)
src/app/nex-native/hq/shops/[businessSlug]/_products-panel-client.tsx  (rewrite)
scripts/_apply-xrated-categories-2026-12-02.mjs            (new, sandbox-only)
docs/engineering/cycle-strict-completion-2026-12-02-xrated-cycle-3-quality-gate.md   (new)
docs/engineering/cycle-strict-completion-2026-12-02-xrated-cycle-4-hq-card-redesign.md (new, this file)
```

(The surrounding `git status` tree also shows unrelated prior
uncommitted paths that are **not** in Cycle 3 / Cycle 4 scope and
are not touched by this report.)
