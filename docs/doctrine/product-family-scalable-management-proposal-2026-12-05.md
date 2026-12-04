# Product-Family Scalable Management · Proposal

Status: PROPOSAL · owner review required before any DB change
Date: 2026-12-05
Author cycle: Option B · owner-approved 2026-12-05
Supersedes: nothing (first proposal on this subject)

---

## 1 · Why this document exists

The owner's Option B directive (2026-12-05) approved three in-scope
items for this cycle:

1. Remove the multi-tier wholesale editor from the shared product edit
   form. **Done this cycle** (see §9).
2. Make product category editable in the shared product edit form.
   **Done this cycle** (see §9).
3. *Investigate scalable product-family management. Inspect the data
   model and propose the smallest maintainable path. Do NOT apply a
   migration or write to any database. Report the proposed
   implementation and any schema requirements before making database
   changes.*

This document discharges item 3. **No DB writes, migrations, prod
changes, commits or pushes were performed to produce it.** It is a
read-only proposal.

## 2 · Current state (verbatim from the code)

Family grouping is driven by a hand-maintained TypeScript map at
`src/lib/nex-native/catalogue/product-family-overrides.ts`:

```ts
export const PRODUCT_FAMILY_LEAD_BY_PRODUCT_ID: ReadonlyMap<string, string> =
  new Map([
    [XRTB_021, XRTB_021], // Safety Elastic Lanyards (self, LEAD)
    [XRTB_022, XRTB_021], // Heavy-Duty Adjustable
    [XRTB_023, XRTB_021], // Reflective
    [XRTB_028, XRTB_028], // Spiral Lanyards (single-member, LEAD)
  ]);

export const PRODUCT_FAMILY_LEAD_ORDER: ReadonlyArray<string> = [
  XRTB_021, XRTB_028,
];

export function resolveFamilyLeadId(productId: string): string {
  return PRODUCT_FAMILY_LEAD_BY_PRODUCT_ID.get(productId) ?? productId;
}
```

The map's own leading comment acknowledges it is interim:

> It is intentionally a hand-maintained map until an owner-approved
> migration adds a first-class `product_family_id` column to
> `nex_product`.

### 2.1 Current consumers (5 call-sites, 4 files)

| File | Uses |
|---|---|
| `src/app/nex-native/cover/CoverCatalog.tsx` | lead detection, order rank, cross-section sort |
| `src/app/nex-native/product/[productId]/page.tsx` | sibling filter on the detail page |
| `src/app/x-rated/category/[sectionId]/page.tsx` | pick first family-with-siblings as hero |
| `src/lib/nex-native/x-rated-public/catalogue-data.ts` | lead filter, sibling filter, order sort, re-export |

All consumers use three semantics:

1. **resolveFamilyLeadId(productId)** — "what is this product's family lead?"
2. **PRODUCT_FAMILY_LEAD_BY_PRODUCT_ID.has/get** — "is this product in a
   declared family?" (vs a self-family)
3. **PRODUCT_FAMILY_LEAD_ORDER.indexOf** — "where should this lead rank
   in its section's ordered catalogue grid?"

## 3 · Why the hand-maintained map does not scale

Three concrete failure modes once the catalogue grows beyond the
current four X-Rated SKUs:

- **Every new family requires a code deploy.** The owner wants to
  populate ~29 X-Rated listings and then onboard further merchants. A
  non-engineer admin cannot create or edit a family today.
- **Product UUIDs are baked into source.** A product that is created,
  renamed, moved between categories, or soft-deleted in the database
  leaves either a stale `_EDITED-OLD-ID` orphan in the map or a
  broken sibling reference. Neither is detected by the compiler.
- **Order and membership are maintained in two places.** The grouping
  (who is in a family) and the display order (which family shows
  first) are two separate exports. A reviewer must cross-check both
  for every change.

## 4 · Smallest-maintainable proposal (summary)

Replace the hand-maintained map with two optional columns on
`nex_product` plus a lightweight HQ editor. Four properties:

1. **Backwards-compatible** — products with no family columns behave
   exactly like today's self-family products.
2. **One column, not a join table** — because product-family is an
   N-to-one relationship, not many-to-many. No separate
   `nex_product_family` parent table is required at this scale.
3. **No RLS surface expansion** — the two columns live on the
   existing `nex_product` row and inherit its existing policies.
4. **Trivial reader swap** — `resolveFamilyLeadId` becomes a one-line
   function reading `product.product_family_id ?? product.id`, so
   every consumer in §2.1 keeps working with the same call shape.

## 5 · Proposed schema change (DRAFT ONLY · NOT APPLIED)

```sql
-- nex-supabase/migrations/374_nex_product_family_columns_DRAFT.sql
-- Status: DRAFT · owner review required · DO NOT APPLY
-- Date:   2026-12-05

ALTER TABLE public.nex_product
  ADD COLUMN product_family_id uuid
    REFERENCES public.nex_product(id)
    ON DELETE SET NULL,
  ADD COLUMN product_family_order integer;

-- Self-reference is the point: a product's family lead is another
-- product. A self-family product (lead of its own single-member
-- family) MAY set product_family_id = id OR MAY leave it NULL —
-- readers must treat NULL as "self-lead" per the current semantics.

-- The product_family_order column is OPTIONAL and only used when
-- a product IS a family lead (product_family_id IS NULL OR id);
-- NULL means "unranked · fall to the back of the lead list".

-- Indexes. No unique constraint — a product's family lead can have
-- many members by design.
CREATE INDEX IF NOT EXISTS nex_product_family_id_idx
  ON public.nex_product(product_family_id)
  WHERE product_family_id IS NOT NULL;

-- Partial index for the ordered-lead scan (small tables so cheap;
-- useful once the catalogue grows).
CREATE INDEX IF NOT EXISTS nex_product_family_order_idx
  ON public.nex_product(product_family_order)
  WHERE product_family_order IS NOT NULL;
```

Paired `_rollback.sql`:

```sql
-- nex-supabase/migrations/374_nex_product_family_columns_DRAFT_rollback.sql
DROP INDEX IF EXISTS public.nex_product_family_order_idx;
DROP INDEX IF EXISTS public.nex_product_family_id_idx;
ALTER TABLE public.nex_product
  DROP COLUMN IF EXISTS product_family_order,
  DROP COLUMN IF EXISTS product_family_id;
```

**Explicitly excluded from the proposal, by design:**

- No `nex_product_family` table. A family name / blurb / cover image
  for the family itself is NOT required by any current consumer — the
  lead product already carries that content.
- No trigger enforcing "family_id must point at a product in the same
  section". The HQ editor UI will filter the dropdown to same-section
  siblings; a cross-section family is a legitimate advanced case we
  can enforce later if required.
- No cascade when the lead is deleted. `ON DELETE SET NULL` promotes
  orphaned members to self-families, matching the current fallback
  in `resolveFamilyLeadId`.

## 6 · Proposed code change (DRAFT ONLY · NOT APPLIED)

**Phase 1 (same day as migration):** teach the overrides module to
prefer DB values over the hardcoded map.

```ts
// src/lib/nex-native/catalogue/product-family-overrides.ts
// (post-migration shape · DRAFT)

export function resolveFamilyLeadId(
  product: { id: string; product_family_id?: string | null },
): string {
  return product.product_family_id ?? product.id;
}
```

Every consumer in §2.1 already has the product row (or at minimum the
id). The map lookup `.get(id)` becomes a field read `row.product_family_id`.

**Phase 2 (one-shot data migration script, idempotent):** copy the
four hardcoded X-Rated entries into the new columns, then delete the
hardcoded map.

```ts
// scripts/one-shot/374_backfill_product_family.ts  (DRAFT)
for (const [productId, leadId] of PRODUCT_FAMILY_LEAD_BY_PRODUCT_ID) {
  await supabase.from("nex_product")
    .update({ product_family_id: leadId === productId ? null : leadId })
    .eq("id", productId);
}
for (const [i, leadId] of PRODUCT_FAMILY_LEAD_ORDER.entries()) {
  await supabase.from("nex_product")
    .update({ product_family_order: i })
    .eq("id", leadId);
}
```

**Phase 3:** add a "Product family" field-group to the shared edit
form (sibling to the new CategoryPicker). It renders:

- A **"Family lead"** dropdown — list of products in the same business
  that could plausibly be the lead (same section preferred, with a
  "pick from any section" advanced toggle). Selecting a value sets
  `product_family_id`. Selecting "Self (this product is its own
  family)" sets `null`.
- A **"Display rank"** integer input — only shown when
  `product_family_id IS NULL OR equals self.id` (i.e. this product IS
  a lead). Lower integer = earlier in the catalogue grid. Blank =
  unranked.

The edit server action (`updateProductAction`) is extended to accept
these two new optional inputs with a zod guard that enforces:
- the referenced lead product exists;
- the referenced lead is not the current product's own non-self
  descendant (basic cycle check);
- order is a non-negative integer or null.

## 7 · Migration + rollout sequence (DRAFT · NOT STARTED)

1. **Owner approval** — of this proposal shape, migration DRAFT, and
   the sequencing below. Separate approval phrase required (per the
   sandbox migration approval doctrine).
2. **Rotation gate** — the owner's 2026-12-03 credential-handling
   doctrine blocks sandbox DB writes until the sandbox DB password is
   rotated. All of steps 3–6 wait on the rotation.
3. **Sandbox migration apply** — against `kdstoyyeygcopkogqsyv`
   following the named approval phrase. DRAFT file renames from
   `374_*_DRAFT.sql` to `374_*.sql` at this step.
4. **Backfill script** — one-shot, idempotent, dry-run first,
   sandbox-only.
5. **Code switchover** — PR against `release-audit-v1-2026-11-14`
   that:
   - replaces the map body with an empty map (keeps the type exports
     so the four consumers in §2.1 can be migrated in the same PR);
   - rewrites `resolveFamilyLeadId` to read the field;
   - threads `product_family_id` through `NexProductRow` and the
     `CoverCatalog` / X-Rated catalogue loader.
6. **HQ editor** — "Product family" field-group added to the shared
   edit form. Admin tests.
7. **Production migration** — a separate owner approval. Rule 7 is
   explicit that no production migration is applied without it.

Steps 3–7 are each a separate approval. The proposal does not assume
any of them in advance.

## 8 · Safeguards preserved

- **No sandbox DB write** (rotation gate in force).
- **No prod DB write** (Rule 7 · production Supabase sealed).
- **No migration applied** (this document is the proposal, not the
  action).
- **No commit, no push, no deploy** triggered by this proposal.
- **No hardcoded override deleted** this cycle. The current map
  continues to work until the migration lands and the code
  switchover PR is merged.

## 9 · What this cycle actually delivered (companion summary)

Separate from the proposal above, this cycle executed the two
code-only items of Option B. Reported here for the ledger:

**BUILT**
- Removed `MultiTierWholesaleEditor` from the shared edit form
  (`src/app/nex-native/manage/products/[productId]/edit/_edit-client.tsx`).
- Added inline `CategoryPicker` helper (department + category
  dropdowns, visible "will be moved on save" warning when state
  diverges from original props).
- Save path wired: when category/department changes, the client
  sends `spec: {}` so the server zod schema validates against the
  destination category's field set.

**WIRED**
- The existing `updateProductAction` already accepted
  `departmentId` + `categoryId`; the new UI emits both. Zero
  server-side changes required.
- Existing `__wholesale`, `__supplier`, `__returns`, `__identity`,
  `__market`, `__delivery`, `__colors`, `__coverVideo` spec
  sub-blobs are preserved across a category move because they
  merge in `updateProductAction` via their own dedicated inputs,
  not via the main spec payload.

**VERIFIED**
- `tsc --noEmit` reports **zero** errors in
  `_edit-client.tsx` after the changes (pre-existing errors in
  unrelated files are unchanged).

**REMAINING** (this proposal · not executed)
- Owner review of §5 schema shape and §7 rollout sequence.
- Sandbox DB password rotation (owner-sealed gate).
- Sandbox migration apply (separate owner approval phrase).
- Backfill + code switchover PR.
- Production migration (separate owner approval phrase).

**BLOCKED**
- None of §7 can begin until owner approves the proposal shape AND
  the rotation gate clears. These are preconditions, not blockers in
  the Rule-8 FAILED sense.

## 10 · Stale wholesale-tier data situation (companion audit)

Owner's Option B safeguard required this cycle to identify existing
multi-tier wholesale data and report how it will be handled.

**Where it lives:** `nex_product.spec` JSONB, under the reserved
sub-key `__wholesale` (constant `WHOLESALE_SPEC_KEY` in
`src/lib/nex-native/identity-wholesale/identity-wholesale-spec.ts`).

**How it is handled by this cycle:**

- **No DB deletion.** The `__wholesale` blob in existing rows is
  left untouched. The updated `updateProductAction` already guards
  with "if `input.wholesale === undefined`, do not touch
  `spec.__wholesale`" (line ~261 of
  `src/app/nex-native/manage/products/[productId]/edit/_actions.ts`).
  The removed editor was the only writer path through the shared
  form; opt-in wholesale buyer surfaces still read and render the
  frozen data.
- **Public scrub preserved.** `strip-wholesale.ts` continues to remove
  `__wholesale` from public catalogue responses, matching the
  owner-sealed Single-Price doctrine (2026-12-05).
- **Readers that remain:** `wholesale-buyer-card.tsx`,
  `/[businessSlug]/wholesale/page.tsx`, `wholesale/actions.ts`,
  admin research modules (`bulk-pricing-intel`, `competitor-research`,
  `landed-cost`, `xrated-quality-gates`). None write via the shared
  edit form.
- **Future cleanup** is out of scope for this cycle and would require
  its own owner-approved migration (e.g. an ALTER on the `__wholesale`
  JSONB sub-key). This proposal does not open that question.

---

*End of proposal. No action will be taken on §5–§7 without a separate
owner approval.*
