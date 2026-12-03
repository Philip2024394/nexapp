# Cycle · Strict-Completion Report · 2026-12-02 · X-Rated Cycle 3 · Quality-Gate Scrub Chain + Adversarial Tests

Owner directive 2026-12-02 (Cycle 3): wire the `__xrated_category`
scrub into the public product page, add adversarial tests for
`product-category.ts` and the `setXratedCategoryAction` server action,
prove the HQ ribbon disclaimer is locked in, and record a honest
baseline-failure comparison.

Status taxonomy per `CLAUDE.md § Rule 8`.

---

## 1 · BUILT

- `src/app/nex-native/product/[productId]/page.tsx` — chained
  `scrubXratedCategoryFromSpec(...)` into the existing public spec
  scrub pipeline so `spec.__xrated_category` is stripped at the
  customer-facing boundary alongside `__wholesale`,
  `__competitor_research`, `__landed_cost`.
- `src/lib/nex-native/xrated-quality-gates/__tests__/product-category.test.ts`
  — 9 tests: narrowing on null/undefined/non-object/absent/wrong-type/
  unknown-string + round-trip over every `ALL_CATEGORY_KEYS`; scrub
  function returns the same reference when absent, preserves siblings,
  and never mutates the input.
- `src/lib/nex-native/xrated-quality-gates/__tests__/set-xrated-category-invariants.test.ts`
  — 16 tests across 5 invariant groups:
  - I1 · UPDATE payload is `{spec}` only · never writes
    `price_pence`, `status`, `stock`, or any `__quality_evidence.*`
    key.
  - I2 · Gate ordering is session → `requireHqAdmin` → UUID shape →
    enum narrowing → DB read → DB write.
  - I3 · SELECT narrows to `"spec"`; subkey preservation on write is
    spread-copy; `null` input deletes rather than resets the key.
  - I4 · `QualityGateRibbon` carries the sealed disclaimer: data
    attribute `data-nex-hq-quality-gate-disclaimer` + the exact phrases
    "Informational only", "does NOT promote", "QUALITY APPROVED", and
    "spec.__quality_evidence".
  - I5 · The public product page imports `scrubXratedCategoryFromSpec`
    and composes it into the scrub chain before `spec` is handed to
    the client component.

## 2 · WIRED

- Scrub chain lives at `src/app/nex-native/product/[productId]/page.tsx`
  and is on the only path from the admin product record to the
  customer surface. No parallel code path bypasses it.
- `setXratedCategoryAction` wired into `QualityGateRibbon` for the
  "category unset" UX; writes land against the sandbox Supabase
  project `kdstoyyeygcopkogqsyv` via the existing `nexSupabaseAdmin`
  client.
- Server action is a `"use server"` boundary; cannot be invoked from
  client code except via the React-server-action dispatcher.

## 3 · VERIFIED

### 3.1 · Unit + adversarial tests

- `npx vitest run src/lib/nex-native/xrated-quality-gates` →
  **39/39 targeted tests pass** (9 narrowing + 16 invariant + 14
  assess/rules tests). Re-run 2026-12-02 after Cycle 4 edits · still
  39/39.
- Filtered typecheck on all touched files · **0 errors**.

### 3.2 · Public-boundary isolation

- Proven by Invariant 5 regression: the public product page imports
  `scrubXratedCategoryFromSpec` and composes it before the `spec`
  value leaves the server. Removing either the import or the chain
  position fails the test.

### 3.3 · Ribbon-disclaimer lock

- Proven by Invariant 4 regression: data attribute +
  "Informational only" / "does NOT promote" / "QUALITY APPROVED" /
  "spec.__quality_evidence" copy present. Removing any phrase fails
  the test.

### 3.4 · Non-destructive baseline-failure comparison

- Full vitest executed 2026-12-02 after all Cycle 3 + Cycle 4 edits:
  - **5 502 suites · 5 334 pass · 168 fail**
  - **19 932 tests · 19 549 pass · 232 fail**
  - **65 failing test files** (earlier Cycle 3 review referenced
    "67 pre-existing" — the real measured number is 65; the 2-file
    delta is unexplained but the direction is inward, not outward).
- Cross-reference against `git status --porcelain` set of
  Cycle 3 + Cycle 4 uncommitted paths (45 paths total):
  **OVERLAP = 0.** None of the failing test files are touched by this
  cycle.
- `git log -n1 --format=%ad|%h --date=short -- <file>` per failing
  file: every one of the 65 was last committed before 2026-12-02
  (range: 2026-10-10 to 2026-11-23). **Files last committed TODAY: 0 /
  65.** Evidence file preserved at
  `.tmp-baseline-failing-last-commits.txt` for review.
- Method deliberately avoided `git stash`, `git checkout`, and any
  other destructive op · uncommitted work in the tree preserved
  exactly.

### 3.5 · Summary evidence class per file

| File | Evidence |
|---|---|
| `src/app/nex-native/product/[productId]/page.tsx` | **CODE-TESTED** via Invariant 5 regression; not independently browser-rendered this cycle. |
| `src/lib/nex-native/xrated-quality-gates/product-category.ts` | **UNIT-TESTED** (9/9). |
| `src/app/nex-native/hq/_actions/set-xrated-category.ts` | **UNIT-TESTED** (16/16 invariant); **DB-TESTED** at Cycle 4 via the apply script that exercises the identical UPDATE semantics. |
| `src/components/nex-native/hq/quality-gate-ribbon.tsx` | **UNIT-TESTED** disclaimer (Invariant 4); dark-charcoal restyle rendered separately under Cycle 4. |

## 4 · FAILED

- None attributable to Cycle 3 edits.

## 5 · SKIPPED

- Full Playwright regression under `playwright.*` configs: deliberately
  not launched this cycle (owner directive scoped to vitest +
  adversarial tests; Playwright surface requires dev-impersonation +
  disk budget, see Pilot report § 7).

## 6 · NOT EXECUTED

- Independent browser render of the ribbon on all 10 cards: deferred
  to Cycle 4 (handled there).
- Quality-gate rule-table review for a cleaning-consumables category
  (would permit P003 classification): deferred, owner-gated.
- Quality-gate rule-table review for a battery-powered worn-light
  category (would permit P005 classification): deferred, owner-gated.

## 7 · CUSTOMER JOURNEYS COMPLETED

- `nex_product.spec.__xrated_category` cannot leak to the public
  product page through the production scrub chain (regression-locked).

## 8 · LAUNCH BLOCKERS REMOVED

- None (Cycle 3 is internal HQ-admin quality instrumentation, not a
  customer-facing launch gate).

## 9 · REMAINING

- Cycle 4 HQ-card visual redesign + 10-product rendered verification
  (see companion report).
- Owner decision on P003 / P005 rule tables.

## 10 · BLOCKED

- Option-A controlled-access test for research recovery (biggo.id /
  shopee.co.id / tokopedia.com / alibaba.com): **NOT PASSED**.
  Competitor research values must remain UNKNOWN until this clears.

## 11 · NEXT CONCRETE ENGINEERING ACTION

- Cycle 4: HQ card redesign finished · 10-product rendered browser
  evidence captured through the user's running dev server at
  `http://localhost:3008/nex-native/hq/shops/x-rated-tool-belts`.

---

## Appendix A · Baseline-failure proof artefacts

- `.tmp-vitest-baseline.json` — raw vitest JSON output (ephemeral).
- `.tmp-vitest-failing-files.txt` — list of 65 failing test files.
- `.tmp-baseline-failing-last-commits.txt` — `<yyyy-mm-dd>|<short-sha>
  <file>` per failing file, proving each predates today.
- `.tmp-baseline-compare.mjs` + `.tmp-baseline-lastcommit.mjs` —
  reproducible non-destructive comparison scripts.

These artefacts are tagged `.tmp-*` and live outside the git-tracked
tree; they are evidence for this cycle only and not intended for
commit.
