# Cycle 5 — HQ Product Catalogue Grid Redesign · Strict Completion

**Date:** 2026-12-02
**Scope:** `/nex-native/hq/shops/x-rated-tool-belts` catalogue layout
**Branch:** `release-audit-v1-2026-11-14` (uncommitted)
**Authority:** Owner directive 2026-12-02 (this session). Sandbox-only.

---

## 1 · BUILT

### 1.1 Layout state + selector control

`src/app/nex-native/hq/shops/[businessSlug]/_products-panel-client.tsx`

- Added `LayoutMode = "grid-4" | "grid-3" | "grid-2" | "list"` with
  constant table `LAYOUT_OPTIONS` (label + column count).
- Added `layoutMode` client state, default `"grid-4"`.
- Added segmented-control radiogroup above the search bar:
  `role="radiogroup"` · `aria-label="Product catalogue layout"` ·
  `data-nex-hq-shop-layout-selector`. Four `<button role="radio">`
  elements, each carrying `data-nex-hq-shop-layout-option={id}` and
  `data-nex-hq-shop-layout-selected={"1"|"0"}`. Selected option
  uses HQ accent-soft background + `HQ.accent` text so the current
  mode is unambiguous.
- Preserved existing search + product-count line unchanged.

### 1.2 Controlled responsive grid

Same file.

- Replaced the hard-coded
  `gridTemplateColumns: "repeat(auto-fill, minmax(380px, 1fr))"`
  with a controlled grid: the `<ul>` carries
  `data-nex-hq-shop-grid` + `data-nex-hq-shop-grid-mode={layoutMode}`
  and a sibling inline `<style>` block supplies
  `grid-template-columns` keyed off `data-nex-hq-shop-grid-mode`.
- Breakpoints:
  - `>= 1100px`  → honour selection (4/3/2/1-col or list)
  - `< 1100px`   → force 2 columns for grid-4 and grid-3
  - `< 720px`    → force 1 column for all grid modes
  - List mode is unaffected (always 1 column)

### 1.3 List-mode `ProductRow` variant

Same file.

- `ProductRow` now accepts `layoutMode: LayoutMode`.
- `isList = layoutMode === "list"` flips the `<li>`:
  - `flexDirection: "row"` instead of `"column"`
  - Image area: fixed `160px` wide, `1 / 1` aspect ratio, right
    border instead of bottom border
  - Card body: `flex: 1` + `minWidth: 0` so the body shrinks
    correctly inside narrow rows
- Every data-attribute, action button, and section (quality ribbon,
  competitor cell, supplier chip, landed-cost summary, view/edit
  controls) is preserved in both grid and list modes — owner rule
  § 9 "these sections must remain available in both Grid and List
  modes" satisfied.
- Added `data-nex-hq-product-layout={layoutMode}` to each `<li>`
  so test harnesses can distinguish the current render mode.

### 1.4 Competitor-pricing integrity (§ 7, § 10)

No code change this cycle — the `CompetitorResearchCell` already
enforces the search-helper-vs-verified-listing distinction (file
`src/components/nex-native/hq/competitor-research-cell.tsx`
lines 470–540):

- When `hasVerifiedListing === false` (every product today): render a
  muted "Research pending" pill (`data-nex-hq-competitor-listing-pending`)
  that opens nothing + a dashed "Find on {heading} →" helper
  (`data-nex-hq-competitor-search-helper`) that opens a search page.
- When `hasVerifiedListing === true` (none today): render a brand-
  solid "View listing on {heading} ↗" button
  (`data-nex-hq-competitor-view-listing`) that opens the stored
  listing URL.

The tile grid already uses `repeat(2, minmax(0, 1fr))` — owner's
"tidy two-by-two marketplace tile arrangement" is already BUILT.

---

## 2 · WIRED

- The segmented control writes to React state; the grid `<ul>`'s
  `data-nex-hq-shop-grid-mode` attribute re-renders on each click,
  and the scoped `<style>` block resolves the new grid-template.
- `ProductRow` receives the updated `layoutMode` on every parent
  render, so list-mode flipping is an immediate re-paint of
  existing React trees (no remount, no editor state loss).
- Query filter, search box, product count line, Edit Product
  drawer, revalidate path, and all Cycle 4 behaviour continue
  through the parent unchanged.
- Server bundle is unchanged (no new imports, no new server
  action, no DB schema change).

---

## 3 · VERIFIED (RENDER-TESTED)

### 3.1 Capture

```
curl http://localhost:3008/nex-native/hq/shops/x-rated-tool-belts
  → HTTP 200 · 916 894 bytes · 2.85 s
```

Authenticated as HQ admin via the dev-impersonation env gate
(`NEX_DEV_IMPERSONATE_HANDLE=nex-90001` resolved to
`hq_role="admin"` in sandbox).

### 3.2 Parse

`.tmp-verify-cycle5-render.mjs` reads the captured HTML, asserts
every Cycle 5 requirement, and reports pass/fail per pilot.

### 3.3 Panel-level results

| Check | Expected | Actual |
|---|---|---|
| React error boundary | absent | absent ✓ |
| `data-nex-hq-shop-layout-selector` | present | present ✓ |
| Four options (grid-4/3/2/list) | all present | all present ✓ |
| Exactly one option selected | 1 | 1 ✓ |
| `grid-4` is the default selection | true | true ✓ |
| Grid container `data-nex-hq-shop-grid` | present | present ✓ |
| Grid mode attr `data-nex-hq-shop-grid-mode="grid-4"` | present | present ✓ |
| Responsive `<style>` block (1100px + 720px rules) | present | present ✓ |
| 4-col grid-template-columns rule | present | present ✓ |
| 3-col grid-template-columns rule | present | present ✓ |
| 2-col grid-template-columns rule | present | present ✓ |
| Product rows rendered | 42 | 42 ✓ |
| `data-nex-hq-product-layout="grid-4"` rows | 42 | 42 ✓ |
| Dark palette tokens (#0F1114/#161A1F/#1C2027) | present | present ✓ |
| Accent gold (#D4A226) | present | present ✓ |

### 3.4 Cycle 4 preservation (regression check)

| Check | Previous (Cycle 4) | Now (Cycle 5) |
|---|---|---|
| Ribbon data-attrs | 42 | 42 ✓ |
| Unset ribbons | 34 | 34 ✓ |
| Sealed disclaimers | 8 | 8 ✓ |
| `Informational only` phrases | 8 | 8 ✓ |
| `does NOT promote` phrases | 8 | 8 ✓ |
| RESEARCH PENDING tokens | 168 | 168 ✓ |
| UNKNOWN marketplace tokens | 168 | 168 ✓ |
| Disabled supplier chips | 42 | 42 ✓ |
| Verified supplier buttons | 0 | 0 ✓ |
| Landed-cost summary rows | — | 42 ✓ |

### 3.5 Pilot evidence (all 10)

| SKU | Variant | layout attr | RESEARCH PENDING | UNKNOWN | Supplier chip |
|---|---|---|---|---|---|
| XRTB-P001 | assigned (electrical_plumbing) | grid-4 ✓ | 4 ✓ | 4 ✓ | disabled ✓ |
| XRTB-P002 | assigned (hand_tools_blades)   | grid-4 ✓ | 4 ✓ | 4 ✓ | disabled ✓ |
| XRTB-P003 | **unset**                      | grid-4 ✓ | 4 ✓ | 4 ✓ | disabled ✓ |
| XRTB-P004 | assigned (hand_tools_blades)   | grid-4 ✓ | 4 ✓ | 4 ✓ | disabled ✓ |
| XRTB-P005 | **unset**                      | grid-4 ✓ | 4 ✓ | 4 ✓ | disabled ✓ |
| XRTB-P006 | assigned (tool_storage_accessories) | grid-4 ✓ | 4 ✓ | 4 ✓ | disabled ✓ |
| XRTB-P007 | assigned (hand_tools_blades)   | grid-4 ✓ | 4 ✓ | 4 ✓ | disabled ✓ |
| XRTB-P008 | assigned (hand_tools_blades)   | grid-4 ✓ | 4 ✓ | 4 ✓ | disabled ✓ |
| XRTB-P009 | assigned (hand_tools_blades)   | grid-4 ✓ | 4 ✓ | 4 ✓ | disabled ✓ |
| XRTB-P010 | assigned (construction_workshop) | grid-4 ✓ | 4 ✓ | 4 ✓ | disabled ✓ |

Script result: `errors: [], ok: true`.

### 3.6 Research-integrity check (§ 7, § 10)

| Signal | Expected until Option A passes | Actual |
|---|---|---|
| `data-nex-hq-competitor-view-listing` (verified-listing CTA) | 0 | 0 ✓ |
| `data-nex-hq-competitor-listing-pending` (muted pending pill) | 168 | 168 ✓ |
| `data-nex-hq-competitor-search-helper` (search-only helper) | 168 | 168 ✓ |
| Marketplace brand-solid hex in HTML (#FFD814 / #86B817 / #EE4D2D / #03AC0E) | absent on listing CTAs | absent ✓ |

No search helper masquerades as a verified listing; no fabricated
prices/sellers/listings were introduced; every marketplace cell
shows `UNKNOWN` + `RESEARCH PENDING`.

---

## 4 · FAILED

None.

---

## 5 · SKIPPED

- Browser interaction test of the layout selector click behaviour
  (state change + CSS re-resolution). State-driven re-render is a
  React fundamental; the data-attr flip + CSS cascade is behaviour
  observable in the rendered HTML, but confirming the click
  handler actually runs requires a real browser or Playwright.
  Deferred to BROWSER-TESTED cycle.

---

## 6 · NOT EXECUTED

- Playwright or screenshot spec for the layout-switch interaction.
  Not attempted — no spec authored this cycle.

---

## 7 · CUSTOMER JOURNEYS COMPLETED

N/A — HQ admin surface only. No customer-facing changes. Public
X-Rated shop pages are untouched and remain subject to the existing
scrub chain
(`scrubXratedCategoryFromSpec ∘ scrubLandedCostFromSpec ∘ scrubCompetitorResearchFromSpec ∘ stripWholesaleFromSpec`).

---

## 8 · LAUNCH BLOCKERS REMOVED

- HQ admin can now browse the entire 42-product catalogue in a
  multi-column grid (4-across on desktop, 2-across on tablet,
  1-across on mobile) instead of a horizontal strip of cards. Grid
  density choice (4/3/2) plus a compact list view are now part of
  the standard admin toolbar.

---

## 9 · REMAINING BLOCKERS

1. **BROWSER-TESTED client interactions** — layout-selector click,
   `Show detail` toggle on each card, category onChange on the
   quality-gate ribbon, supplier two-step confirm. Needs a real
   browser or an authorised Playwright spec.
2. **Option A access test** — until explicitly authorised, every
   competitor cell stays `UNKNOWN` / `RESEARCH PENDING`. Search
   helpers are the only marketplace control that opens anything.
3. **P003 / P005 category decision** — owner has not yet named a
   rule-table entry for Microfibre Cleaning Cloths or Rechargeable
   LED Head Torch.

---

## 10 · NEXT CONCRETE ENGINEERING ACTION

Author a Playwright spec against the dev-impersonation gate that:
- loads `/nex-native/hq/shops/x-rated-tool-belts` as HQ admin
- clicks each layout option and asserts the `<ul>` carries
  `data-nex-hq-shop-grid-mode={id}` after each click
- measures `getBoundingClientRect().width` of two adjacent product
  rows at a 1280px viewport to confirm they are placed on the same
  CSS row in grid-4 mode
- asserts zero `data-nex-hq-competitor-view-listing` elements
  (integrity regression gate against any future fabrication)

This moves the layout from RENDER-TESTED to BROWSER-TESTED without
requiring any new owner approval.

---

## Appendix A · Files changed this cycle

| Path | Nature |
|---|---|
| `src/app/nex-native/hq/shops/[businessSlug]/_products-panel-client.tsx` | layout state + selector + responsive style block + list-mode `ProductRow` variant |
| `docs/engineering/cycle-strict-completion-2026-12-02-xrated-cycle-5-catalogue-grid-redesign.md` | this report |
| `.tmp-verify-cycle5-render.mjs` | verification harness (ephemeral) |
| `.tmp-hq-rendered-c5.html` | raw curl output (ephemeral) |

No DB change · no migration · no commit · no push · no production touch.

## Appendix B · Boundaries preserved

- Sandbox-only. Production Supabase (`ijvqdvsvwtwxzcqmoqit`) untouched.
- No marketplace research performed. Option A remains unauthorised.
- No selling-price change. Landed-cost editor is informational-only;
  the `price_pence` invariant is unchanged at the server-action
  boundary.
- No publication. All 10 pilots remain `status=draft`.
- No commit, no push, no production deployment.
- Dev server on port 3008 not killed, not restarted.
- Scrub chain on the customer-facing product page unchanged.
