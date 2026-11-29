# `nex_business_customer` v2 · security review + tenant-isolation test plan

Companion to `nex-supabase/migrations/P-nex_business_customer_PROPOSAL_v2.sql`.
Owner-authorised 2026-11-29 under work order §5.

Status: **DRAFT FOR OWNER REVIEW · migration not applied**.

---

## 1 · Threat model (what this migration must defend against)

| # | Threat | Attacker capability | Mitigation layer |
|---|---|---|---|
| T1 | Merchant M1 reads M2's customer row | Authenticated as M1's owner account | RLS SELECT policy scopes rows to `nex_current_owned_business_ids()` · verified by test §3.1 |
| T2 | Merchant M1 writes to M2's customer row | Authenticated as M1's owner account | RLS UPDATE policy + WITH CHECK · verified by test §3.2 |
| T3 | Compromised merchant session overwrites customer contact details (phishing pivot) | Authenticated as merchant owner | Column-level `REVOKE ALL · GRANT UPDATE (merchant_notes)` + trigger §3a rejects direct UPDATE of protected columns · verified by test §3.3 |
| T4 | Merchant forges `email_verified_at` to bypass checkout verification gate | Authenticated as merchant owner, somehow reaches service_role for one call | Trigger §3a forbids direct UPDATE of verification columns even for service_role · lifecycle functions enforce authorisation · verified by test §3.4 |
| T5 | Customer reads another customer's row | Authenticated as customer | RLS SELECT policy scopes to `nex_current_account_ids()` · verified by test §3.5 |
| T6 | Customer reads merchant-private `merchant_notes` through the view | Authenticated as customer | View projects only safe columns + `security_invoker=true` ensures RLS still applies · verified by test §3.6 |
| T7 | Customer updates their own directory row (self-elevation) | Authenticated as customer | No UPDATE policy for customers + `REVOKE ALL · GRANT UPDATE (merchant_notes)` is granted scoped to merchant RLS, customer doesn't satisfy that USING · verified by test §3.7 |
| T8 | Merchant M1 attaches a product owned by M2 as the first_product_id | Authenticated as M1 | Product-ownership trigger §3b validates business_id match · verified by test §3.8 |
| T9 | Duplicate directory rows for the same (business, customer) | Service-role caller via two concurrent upserts | UNIQUE (business_id, customer_account_id) + upsert function reads-then-inserts under the uniqueness guarantee · verified by test §3.9 |
| T10 | Caller forges the immutability bypass GUC | Authenticated or anon client | GUC `nex.business_customer_lifecycle_fn` is set by `set_config(..., true)` **inside** SECURITY DEFINER functions with `local=true` · only the function's own transaction scope sees it · verified by test §3.10 |
| T11 | Merchant lowers `last_contact_at` to hide recent activity | Authenticated as merchant | Trigger §3a enforces monotonic `last_contact_at` + column not in merchant grant list · verified by test §3.11 |
| T12 | Deleted customer account leaves an orphan directory row | Customer deletion via account deletion flow | FK `customer_account_id → nex_account(id) ON DELETE RESTRICT` prevents the physical delete · forces the application through `nex_business_customer_request_soft_delete(...)` which the account-deletion path must call before deleting the account · verified by test §3.12 |

Threats NOT addressed by this migration (owned elsewhere):
- Supabase service role key leak → entire project compromised · boundary owned by secrets management + RLS + CI.
- Browser-side private key exfiltration → chat content E2E · mig 345 + device-key architecture.
- Account creation without proper Identity Doctrine verification → owned by the authenticated-account-creation server action · migration assumes the caller presents a verified account id.

---

## 2 · Security design notes

### 2.1 · `auth.role()` as the trust signal

Postgres `auth.role()` (Supabase helper) returns the JWT role claim.
- `anon` — no auth header.
- `authenticated` — valid user JWT.
- `service_role` — service role key.

A non-service-role caller cannot elevate to `service_role` without the key. Any mitigation that relies on `auth.role() = 'service_role'` is therefore as strong as the service-role key's protection.

The migration does **NOT** rely on client-settable session state (previously v1's `nex.allow_customer_directory_contact_edit` GUC). The equivalent bypass now:

1. Only lifecycle functions set `nex.business_customer_lifecycle_fn = 'on'` via `set_config(..., true)` (the third `true` argument makes it `LOCAL`, scoped to the current transaction).
2. The functions themselves gate on `auth.role() = 'service_role'` before doing anything.
3. A direct client-issued `SET LOCAL nex.business_customer_lifecycle_fn = 'on'` can only be issued by a caller that already has an active transaction AND has permission to SET the custom variable. In Supabase, authenticated / anon JWT sessions do not get a direct SQL channel to issue SET LOCAL + UPDATE in a way that reaches the trigger — all writes go through PostgREST, which starts a new transaction per request. A service-role caller could in principle, but the project treats service-role direct SQL as privileged by definition; the trigger then still rejects the specific protected-column UPDATE because `auth.role()` is resolved at trigger execution, and even a service_role direct UPDATE path is funnelled into the lifecycle functions by the trigger's rejection.

In other words: there is **no path** by which an authenticated/anon client can reach the trigger with `nex.business_customer_lifecycle_fn = 'on'` set. The only way to set it is to be the SECURITY DEFINER function itself.

### 2.2 · `security_invoker = true` on the view

Required because the default in PG15+ is `security_invoker = false`, which would make the view run with the view-owner's RLS context. The customer-safe view must be invoker-scoped so the customer's `customer_self_read` policy is the gate — otherwise a view-owner with broader permissions would leak rows.

### 2.3 · Column-level grants vs trigger · why both

Two independent mechanisms protect the same invariant:

- **Grant layer**: `REVOKE ALL · GRANT UPDATE (merchant_notes)` ensures that any UPDATE statement that touches any other column raises `permission denied` **before** RLS or the trigger even sees the row.
- **Trigger layer**: if a future migration accidentally re-opens a grant, the trigger still rejects the mutation.

Defence-in-depth, not duplication.

### 2.4 · Product-ownership trigger · why not a composite FK

A composite FK `(first_product_id, business_id) → nex_product(id, business_id)` would require `nex_product` to carry a UNIQUE constraint on `(id, business_id)`. Since `id` is already the PK, this is trivially satisfiable, but adding the constraint is a cross-table change outside this migration's scope. The BEFORE trigger achieves the same guarantee and scopes the change to the new table.

### 2.5 · Append-only · soft-delete

There is no DELETE policy. The only way to tombstone a row is via `nex_business_customer_request_soft_delete(row_id, reason)`. This preserves a merchant audit trail (which customers enquired) while allowing the customer's contact data to be effectively masked (subsequent application reads MUST filter `WHERE deleted_at IS NULL`). A future hard-purge migration can extend this with a retention sweep similar to `nex_shop_enquiry_purge_old` (mig 372).

---

## 3 · Tenant-isolation test plan

**All tests run in sandbox `kdstoyyeygcopkogqsyv` after the migration is applied. Tests reset to a clean state between cases.**

Test fixtures:
- Merchant M1 (`biz_m1`, owner `acc_m1`)
- Merchant M2 (`biz_m2`, owner `acc_m2`)
- Customer C (`acc_c`) — one single universal NEX account
- Product P1 belongs to M1, Product P2 belongs to M2
- Directory rows:
  - `row_M1_C` created by the upsert function with `first_product_id = P1`
  - `row_M2_C` created by the upsert function with `first_product_id = P2`
- M1 writes `merchant_notes = 'VIP, prefers email'` on `row_M1_C`
- M2 writes `merchant_notes = 'returns history concern'` on `row_M2_C`

### 3.1 · T1 · M1 cannot read M2's row

```sql
-- Act as M1
SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" = '{"sub":"<m1_supabase_uid>"}';
SELECT id, merchant_notes FROM nex_business_customer WHERE business_id = '<biz_m2>';
```
**Expected:** 0 rows. RLS filters.

### 3.2 · T2 · M1 cannot update M2's row

```sql
-- Act as M1
UPDATE nex_business_customer SET merchant_notes = 'injected' WHERE id = '<row_M2_C>';
```
**Expected:** UPDATE reports 0 rows affected (RLS USING blocks). `merchant_notes` on `row_M2_C` unchanged.

### 3.3 · T3 · Merchant cannot UPDATE protected columns on own row

```sql
-- Act as M1
UPDATE nex_business_customer
   SET email = 'attacker@example.com'
 WHERE id = '<row_M1_C>';
```
**Expected:** `ERROR: permission denied for column email` (column grant layer). Even if grant were accidentally widened, the trigger raises `nex_business_customer: protected columns must be changed via the SECURITY DEFINER lifecycle functions`.

### 3.4 · T4 · Direct service_role UPDATE of verification cannot bypass lifecycle

```sql
-- Act as service_role
UPDATE nex_business_customer
   SET email_verified_at = now()
 WHERE id = '<row_M1_C>';
```
**Expected:** trigger raises `nex_business_customer: protected columns must be changed via the SECURITY DEFINER lifecycle functions, not by direct UPDATE`.
Then verify the SUPPORTED path works:
```sql
SELECT nex_business_customer_mark_email_verified('<row_M1_C>'::uuid);
```
**Expected:** success, `email_verified_at` is set.

### 3.5 · T5 · Customer cannot read another customer's row

Fixture extension: create `acc_c2`, add `row_M1_C2` for M1.
```sql
-- Act as C
SELECT id FROM nex_business_customer WHERE customer_account_id = '<acc_c2>';
```
**Expected:** 0 rows (RLS filters).

### 3.6 · T6 · Customer cannot see `merchant_notes`

```sql
-- Act as C
SELECT * FROM nex_business_customer_as_customer WHERE customer_account_id = '<acc_c>';
```
**Expected:** 2 rows (one per merchant), `merchant_notes` column not projected.
Also:
```sql
SELECT merchant_notes FROM nex_business_customer WHERE customer_account_id = '<acc_c>';
```
**Expected:** 2 rows returned with `merchant_notes` visible to the customer? NO — this would be a leak. The `customer_self_read` RLS SELECT policy grants access to the row, but it exposes all columns including `merchant_notes` on the raw table. **Required mitigation:** application layer MUST query the view, not the raw table, when acting as a customer. The security review flags this as a **documented application-layer constraint** · the view is the customer-safe surface. See §4.

**(Addendum:** if the owner wants column-level revocation for customers too — hiding `merchant_notes` even from a direct raw-table SELECT — we must `REVOKE SELECT (merchant_notes) ON ... FROM authenticated` and `GRANT SELECT (<safe-cols>) ... TO authenticated`. That is a straightforward amendment but changes merchant SELECT behaviour and needs to be tested against existing HQ inbox queries. Flagging for owner decision.)

### 3.7 · T7 · Customer cannot UPDATE their own row

```sql
-- Act as C
UPDATE nex_business_customer
   SET email = 'new@example.com'
 WHERE id = '<row_M1_C>';
```
**Expected:** `ERROR: permission denied for column email` (customer has no column-level GRANT on any column; the single `merchant_notes` grant is joined to the merchant RLS which the customer does not satisfy).

### 3.8 · T8 · M1 cannot attach P2 as first_product_id

Try through the function:
```sql
SELECT nex_business_customer_upsert_relationship(
  '<biz_m1>'::uuid, '<acc_c2>'::uuid,
  'Test', 'test@example.com', '+44', '7000000000',
  '<product_p2>'::uuid
);
```
**Expected:** function raises `first_product_id ... does not belong to business ...`.
Try through direct service-role UPDATE (which should also be blocked by the trigger because it changes a protected column):
```sql
UPDATE nex_business_customer SET first_product_id = '<product_p2>' WHERE id = '<row_M1_C>';
```
**Expected:** trigger §3a raises (protected column); belt-and-braces §3b would also raise (cross-business).

### 3.9 · T9 · Concurrent upsert does not create duplicates

Run two concurrent transactions calling `nex_business_customer_upsert_relationship` with identical `(business_id, customer_account_id)`.
**Expected:** one transaction succeeds with INSERT, the other blocks on the unique index and either returns the existing id (if it re-reads) or fails cleanly with 23505 (the function handles this by checking existence first, so the second caller sees the row from the first).

### 3.10 · T10 · Authenticated client cannot forge the bypass

```sql
-- Act as authenticated C
SET LOCAL nex.business_customer_lifecycle_fn = 'on';
UPDATE nex_business_customer SET email = 'x@y.z' WHERE id = '<row_M1_C>';
```
**Expected:** `permission denied for column email` (grant layer). Even if grants were widened: the trigger evaluates `auth.role()` — client is not service_role — and the protected-column branch raises.

### 3.11 · T11 · last_contact_at monotonic

```sql
-- Act as service_role
UPDATE nex_business_customer SET last_contact_at = '1970-01-01' WHERE id = '<row_M1_C>';
```
**Expected:** trigger raises `last_contact_at is monotonic`.
Also try:
```sql
-- Act as M1
UPDATE nex_business_customer SET last_contact_at = '1970-01-01' WHERE id = '<row_M1_C>';
```
**Expected:** `permission denied for column last_contact_at`.

### 3.12 · T12 · Customer account deletion is gated

```sql
DELETE FROM nex_account WHERE id = '<acc_c>';
```
**Expected:** FK RESTRICT raises because `nex_business_customer.customer_account_id` references it.
Correct path:
```sql
SELECT nex_business_customer_request_soft_delete('<row_M1_C>'::uuid, 'customer deletion request');
SELECT nex_business_customer_request_soft_delete('<row_M2_C>'::uuid, 'customer deletion request');
-- Then clean account-deletion flow can proceed.
```
**Expected:** success; the merchant's inbox query (`WHERE deleted_at IS NULL`) stops showing C.

---

## 4 · Application-layer constraints (must be honoured by the callers)

- Customer-side reads MUST use `nex_business_customer_as_customer` view, never the raw table.
- All protected-column writes MUST go through the SECURITY DEFINER lifecycle functions.
- Service-role callers MUST NOT bypass the lifecycle functions. Audit trail of who called what belongs at the application layer (lifecycle function invocations should emit observability events).
- `first_product_id` MUST be looked up from the merchant's own catalogue; the directory upsert enforces this but the UI should not even present cross-merchant products as a choice.

---

## 5 · Outstanding items for owner decision

1. **Column-level customer SELECT revocation** (§3.6 addendum). Currently the customer-safe surface is the view, and the raw-table RLS exposes all columns if the customer queries it directly. Owner may want belt-and-braces `REVOKE SELECT (merchant_notes) FROM authenticated` with per-column grants for the safe set. Requires a focused review against merchant HQ queries which DO need `merchant_notes`.
2. **Hard-purge retention policy**. A soft-deleted row still carries contact snapshot. Owner may want a 30/90/365-day sweep that nulls the contact columns and leaves only non-PII envelope.
3. **Service-role audit logging**. The lifecycle functions should probably emit rows into a dedicated audit table (`nex_business_customer_audit`) so we can see which merchant-facing action triggered a contact-change later. Not in this migration; flagging.
4. **Migration number assignment**. On approval, the next free integer should be allocated and the file renamed; the `nex_migration_history` version string will be updated to match.

---

## 6 · Non-decisions in this review

- No apply authorisation. This document is review material.
- No change to the Identity Doctrine. The migration consumes the already-verified `customer_account_id` from the authenticated-account-creation flow.
- No change to the E2E encrypted message architecture (mig 345). Directory and messages are deliberately separate.
- No changes to Rule 7 approval boundaries (production sealed, no commits/pushes outside standing policy, etc.).

---

Author: prepared for owner review 2026-11-29.
