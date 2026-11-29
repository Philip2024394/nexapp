# `nex_business_customer` v3 · compatibility + rollback review

Companion to `nex-supabase/migrations/P-nex_business_customer_PROPOSAL_v3.sql`.
Owner-authorised 2026-11-29 under work order §1 ("Return a clear migration
compatibility and rollback review").

Status: **DRAFT FOR OWNER REVIEW · migration not applied**.

---

## 1 · Compatibility with existing sandbox state

### 1.1 · Dependencies (what v3 assumes already exists)

| Dependency | Source migration | Present in sandbox 2026-11-29 |
|---|---|---|
| `public.nex_business(id, owner_account_id, ...)` | 002 | yes |
| `public.nex_account(id, supabase_user_id, ...)` | 001 + later | yes |
| `public.nex_product(id, business_id, ...)` | 003 | yes |
| `public.nex_migration_history(version, ...)` | 001 | yes |
| `nex_current_owned_business_ids()` helper | 010 | yes |
| `nex_current_account_ids()` helper | 010 | yes |
| `auth.role()`, `auth.uid()` Supabase helpers | Supabase base | yes |
| `gen_random_uuid()` | pgcrypto (Supabase default) | yes |
| PG 15+ (for `security_invoker` on views) | Supabase platform | yes (Supabase ships PG 15+) |

**No new extensions required.** No touching of `auth` schema. No touching of `storage` schema.

### 1.2 · Supabase RLS conventions matched

- Service-role writes bypass RLS by Supabase design (mig 372 pattern). v3 relies on this and adds `auth.role() = 'service_role'` checks in SECURITY DEFINER functions as the explicit authorisation gate.
- `authenticated` vs `anon` grants scoped explicitly (mig 151 pattern).
- SECURITY DEFINER + `SET search_path = public` on every function (mig 013, 094, 104, 140 pattern).
- Helper-function based RLS to avoid recursion (mig 010 pattern).

### 1.3 · Surfaces unaffected by v3

- `nex_message` + E2E encryption (mig 345): untouched.
- `nex_conversation` + participants (mig 004 + 010): untouched.
- `nex_shop_enquiry` (mig 372): untouched · note v3's directory is a **different concept** (relationship record vs. metadata-only guest-enquiry log). Both can coexist.
- `nex_account_device_key` (device key architecture): untouched.
- Existing RLS on any other table: untouched.

### 1.4 · Potential interaction points to verify after apply

| Area | Expected behaviour | How to verify |
|---|---|---|
| HQ inbox listing query | Should SELECT from `nex_business_customer_as_merchant`, not raw table, so `merchant_notes` is included and RLS applies. | `grep -r "nex_business_customer" src/` after v3 apply |
| Customer-side "shops I've contacted" query | Should SELECT from `nex_business_customer_as_customer`. | Same |
| Server-side account-creation action | Must pass caller-generated `correlation_id` UUID to each lifecycle call. | Review `nex-reply`/`encrypted` route patterns for correlation ID convention; adopt or create. |
| `nex_product` deletion | SET NULL cascades into `first_product_id` — directory row survives. | Test §3.13 in security review (see v2 doc; still applicable). |
| `nex_business` deletion | CASCADE deletes directory rows AND their audit rows? Audit has NO FK on `business_id` (intentional, so audit survives business delete). Deleting a business will leave orphan audit rows. **Confirm this is desired.** | Owner decision below. |

**Owner decision needed:** Should business delete cascade into `nex_business_customer_audit`?
- **Option A (as drafted):** audit rows survive. Preserves historical record. Business id is just a uuid reference, not a FK.
- **Option B:** add FK + ON DELETE CASCADE. Keeps audit storage bounded, loses history.

Recommendation (for review, not policy): Option A for a 30-day review window, then Option B once an archival process exists. For sandbox v3, Option A is drafted.

### 1.5 · Migration sequence

The file is named `P-nex_business_customer_PROPOSAL_v3.sql` with history version `'PROPOSAL-v3-nex_business_customer'`. On owner approval the file is renamed to `NNN_nex_business_customer.sql` (NNN = next free integer, currently 374 — 372 is `nex_shop_enquiry`, 373 is `nex_product_variant_image_url_DRAFT`) and the version string in §8 is updated to the matching numeric prefix.

**No reserved slots consumed.** No collision with any existing P- proposal or numbered migration.

### 1.6 · Concurrency behaviour

- `nex_business_customer` is a new table · no existing writers to block.
- `nex_business_customer_audit` is new · writes only from lifecycle functions.
- The upsert function does a read-then-INSERT; two concurrent upserts for the same (business, customer) will race. The UNIQUE constraint prevents duplicates; the second caller sees `23505 unique_violation`. The function does NOT wrap in `ON CONFLICT DO NOTHING` because that would silently discard the input · instead, a second call should be re-tried by the application layer, which then reads the existing row. Alternative: convert to `INSERT ... ON CONFLICT ON CONSTRAINT nex_business_customer_business_id_customer_account_id_key DO UPDATE SET last_contact_at = now() RETURNING id`. Flagging as a potential v3.1 refinement if the owner wants silent coalescence.

### 1.7 · Performance

- Table expected to be small (one row per business per customer). An X-Rated-sized shop with 10k customers = 10k rows. Indexes keep inbox queries O(log n).
- Audit table grows per lifecycle operation · ~N operations per customer per year. Still bounded unless a bug creates runaway invocations. The `(business_id, created_at DESC)` index serves HQ queries; no retention automation (per §5.2 decision).

---

## 2 · Rollback review

### 2.1 · Clean rollback (no production data)

Because v3 creates net-new tables + functions + views, rollback is a straight drop. The script below runs cleanly against a sandbox where the migration has been applied AND no application code has yet taken a dependency on the new objects.

```sql
BEGIN;

-- Lifecycle functions
DROP FUNCTION IF EXISTS public.nex_business_customer_upsert_relationship(uuid, uuid, uuid, text, text, text, text, uuid);
DROP FUNCTION IF EXISTS public.nex_business_customer_touch_contact(uuid, uuid, uuid);
DROP FUNCTION IF EXISTS public.nex_business_customer_mark_email_verified(uuid, uuid, timestamptz);
DROP FUNCTION IF EXISTS public.nex_business_customer_mark_phone_verified(uuid, uuid, timestamptz);
DROP FUNCTION IF EXISTS public.nex_business_customer_update_contact_after_account_change(uuid, uuid, text, text, text, text, boolean, boolean);
DROP FUNCTION IF EXISTS public.nex_business_customer_request_soft_delete(uuid, uuid, text);
DROP FUNCTION IF EXISTS public.nex_business_customer_audit_emit(uuid, text, uuid, uuid, uuid, text, text);

-- Audit view + table (drop view first · it depends on table)
DROP VIEW IF EXISTS public.nex_business_customer_audit_as_customer;
DROP TABLE IF EXISTS public.nex_business_customer_audit;

-- Directory views
DROP VIEW IF EXISTS public.nex_business_customer_as_merchant;
DROP VIEW IF EXISTS public.nex_business_customer_as_customer;

-- Triggers + their functions
DROP TRIGGER IF EXISTS trg_nex_business_customer_product_ownership ON public.nex_business_customer;
DROP TRIGGER IF EXISTS trg_nex_business_customer_enforce_immutability ON public.nex_business_customer;
DROP FUNCTION IF EXISTS public.nex_business_customer_enforce_product_ownership();
DROP FUNCTION IF EXISTS public.nex_business_customer_enforce_immutability();

-- Directory table
DROP TABLE IF EXISTS public.nex_business_customer;

DELETE FROM public.nex_migration_history WHERE version = 'PROPOSAL-v3-nex_business_customer';

COMMIT;
```

### 2.2 · Rollback after data is written (sandbox scenario)

If the sandbox accumulates directory rows and audit rows, the clean rollback above still works — `DROP TABLE` discards rows. Owner must explicitly accept data loss (sandbox test data).

**For any environment beyond sandbox** (not in current scope): a staged rollback would be required analogous to the mig 345 rollback v2 (preflight · export · drop). v3 does not ship that script because the migration is not approved for anything beyond sandbox.

### 2.3 · Partial rollback (rollback audit but keep directory)

Not supported in a single script. Owner-driven decision; would require a bespoke operation.

### 2.4 · Rollback safety checks

Before running the rollback, verify:

1. No application code imports functions from this migration (`grep -r "nex_business_customer_" src/`).
2. No open sessions hold locks on the tables (`SELECT * FROM pg_locks WHERE relation IN (...)`).
3. The nex_migration_history row for `PROPOSAL-v3-nex_business_customer` exists (confirming the migration was in fact applied, else the script is a no-op).

---

## 3 · Risks to call out

1. **Column-level grants + ORM interaction.** If the application uses Supabase client with `.select('*')` as a customer, Postgres responds with `permission denied for column merchant_notes`. Callers MUST switch to the view OR to an explicit column list. Document in client wrapper.

2. **View security_invoker + older PostgREST.** Supabase's PostgREST layer resolves view permissions correctly in PG15+. Verified-via-RLS assumption; no known interaction issue.

3. **SECURITY DEFINER search_path.** `SET search_path = public` on every function prevents search-path manipulation attacks (CVE pattern). Adheres to Supabase security guidance.

4. **Audit table size on busy merchants.** No cap. Owner may want (future) a monthly partitioning or archival; not in this migration.

5. **`correlation_id` discipline.** The caller must generate a UUID per end-user action and thread it through every lifecycle call that flows from that action. A missing or reused `correlation_id` doesn't break functionality but weakens support debugging. The application wrapper should enforce one-per-request generation.

6. **Audit write failures.** The `nex_business_customer_audit_emit` function is called inside the lifecycle function's transaction. If audit insert fails (unique PK collision, disk full, etc.) the whole lifecycle operation rolls back. This is deliberate — no un-audited mutations — but means an audit-table outage blocks all directory mutations. Mitigation: keep audit table unconstrained enough that writes never fail in practice (PK is random UUID, no UNIQUE other than PK).

---

## 4 · Not in this migration (explicit non-scope)

- No retention/purge automation (owner deferred §5.2).
- No cross-merchant customer analytics view.
- No HQ-admin override policy (handled separately in `P-RLS-HQ-admin-overlay_PROPOSAL.sql`).
- No Stripe or payment-related columns.
- No change to `nex_message`, `nex_shop_enquiry`, `nex_conversation`, `nex_account`, `nex_business`, `nex_product`.

---

Author: prepared for owner review 2026-11-29.
