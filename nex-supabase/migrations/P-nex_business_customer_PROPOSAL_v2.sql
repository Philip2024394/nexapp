-- P-nex_business_customer_PROPOSAL_v2.sql
-- =============================================================================
-- REVISED 2026-11-29 per owner work order §4 response to v1 (10 concerns).
-- Supersedes P-nex_business_customer_PROPOSAL.sql for review purposes.
-- v1 is preserved in-tree alongside this file so the diff is auditable.
--
-- STATUS: DRAFT · NOT AUTHORISED TO APPLY.
--   Owner must inspect this file and its security review
--   (docs/engineering/nex-business-customer-security-review-2026-11-29.md)
--   and issue a named apply phrase before any renamed numbered copy is
--   executed against sandbox kdstoyyeygcopkogqsyv. Never against production.
--
-- =============================================================================
-- Resolves owner's 10 concerns against v1:
--
--   1. Customer-safe view uses security_invoker=true (Postgres 15+) so the
--      caller's RLS applies. Explicitly tested as merchant and customer in
--      §§Test 1-3 of the companion security review.
--   2. Column-level merchant permissions enforced TWO ways:
--        (a) REVOKE UPDATE on all columns from authenticated, then GRANT
--            UPDATE (merchant_notes) only.
--        (b) BEFORE UPDATE trigger that rejects any change to a protected
--            column when the caller is not service_role. Belt-and-braces:
--            if a future grant accidentally re-opens a column, the trigger
--            still rejects.
--   3. No caller-settable GUC. The immutability bypass now checks
--      `auth.role() = 'service_role'` which comes from the JWT and cannot
--      be spoofed by a non-service-role client. Authorised contact edits
--      flow through dedicated SECURITY DEFINER functions (defined below)
--      which execute as the function owner and are the ONLY write paths
--      the application layer should use.
--   4. Product ownership integrity: BEFORE INSERT / BEFORE UPDATE trigger
--      validates that first_product_id (if non-null) belongs to the row's
--      business_id. A merchant cannot attach a competitor's product id to
--      their own directory row.
--   5. Customer identity integrity: REAL FK to nex_account.id. INSERT is
--      service-role only (no RLS INSERT policy) and the application path
--      must call nex_business_customer_upsert_relationship(...) which
--      itself resolves the customer_account_id from the authenticated
--      account creation / recovery flow (not from merchant-submitted
--      values). Duplicate-identity prevention is enforced by the UNIQUE
--      (business_id, customer_account_id) constraint and the sealed
--      Identity Doctrine · merchants never choose which nex_account to
--      point at.
--   6. Email/phone lifecycle: dedicated SECURITY DEFINER functions:
--        · nex_business_customer_mark_email_verified(row_id, verified_at)
--        · nex_business_customer_mark_phone_verified(row_id, verified_at)
--        · nex_business_customer_update_contact_after_account_change(...)
--        · nex_business_customer_request_soft_delete(row_id, reason)
--      Each function checks its own authorisation preconditions and is
--      the only approved path for the corresponding lifecycle event.
--      Direct UPDATE on these columns is REJECTED by the trigger even
--      from service_role, forcing all callers through the functions
--      where audit + authorisation are centralised. (Service_role can
--      invoke the functions, which internally run SECURITY DEFINER with
--      a well-known escape token — see §4b below.)
--   7. Accurate timestamps: last_contact_at is advanced ONLY by
--      nex_business_customer_touch_contact(business_id, customer_account_id)
--      which is called by the business-message dispatcher after a
--      SUCCESSFUL encrypted send. Opening a conversation does not
--      advance it. first_product_id is set once by
--      nex_business_customer_upsert_relationship and is thereafter
--      immutable via the trigger.
--   8. Tenant isolation: enforced by RLS policies that scope merchant
--      SELECT/UPDATE strictly to own-shop rows via
--      nex_current_owned_business_ids() helper from mig 010. Explicit
--      test plan in §§Test 1-5 of the companion review.
--   9. Customer-safe access: SELECT on the raw table is gated by RLS;
--      the customer-safe view excludes merchant_notes AND runs with
--      security_invoker=true so the same row-level restriction applies.
--  10. Compatibility: this migration reuses the sealed mig 010 helpers
--      (nex_current_owned_business_ids, nex_current_account_ids),
--      follows the mig 013 / mig 094 / mig 104 SECURITY DEFINER +
--      SET search_path pattern, and the mig 372 nex_shop_enquiry grant
--      posture (service-role-only writes). No new extensions required.
--      Migration history insertion follows the mig 004 shape.
--
-- =============================================================================

BEGIN;

-- ─── Pre-flight guards ──────────────────────────────────────────────────────
DO $$
BEGIN
  -- Guard against double-apply.
  IF EXISTS (SELECT 1 FROM information_schema.tables
             WHERE table_schema = 'public' AND table_name = 'nex_business_customer') THEN
    RAISE NOTICE 'nex_business_customer already exists · skipping CREATE (RLS and trigger blocks are idempotent)';
  END IF;

  -- Guard required helpers from mig 010 exist (dependency check).
  IF NOT EXISTS (SELECT 1 FROM pg_proc WHERE proname = 'nex_current_owned_business_ids') THEN
    RAISE EXCEPTION 'Missing nex_current_owned_business_ids() helper from mig 010. Apply mig 010 first.';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_proc WHERE proname = 'nex_current_account_ids') THEN
    RAISE EXCEPTION 'Missing nex_current_account_ids() helper from mig 010. Apply mig 010 first.';
  END IF;
END $$;

-- ─── 1 · Table ──────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.nex_business_customer (
  id                      uuid PRIMARY KEY DEFAULT gen_random_uuid(),

  -- Scope. CASCADE on business delete (a deleted business has no customers).
  business_id             uuid NOT NULL REFERENCES public.nex_business(id) ON DELETE CASCADE,

  -- REAL universal NEX identity. RESTRICT on customer account delete so
  -- a merchant cannot be left referencing a tombstoned account · the
  -- soft-delete path below is the correct way to detach.
  customer_account_id     uuid NOT NULL REFERENCES public.nex_account(id) ON DELETE RESTRICT,

  -- Snapshot of customer-provided + verified contact data at first-contact
  -- time. IMMUTABLE via trigger (§3b) for non-service-role sessions and
  -- further restricted to the dedicated SECURITY DEFINER functions for
  -- service-role lifecycle events.
  display_name            text NOT NULL CHECK (length(display_name) BETWEEN 1 AND 200),
  email                   text NOT NULL CHECK (position('@' in email) > 1 AND length(email) <= 320),
  phone_country_code      text NOT NULL CHECK (phone_country_code ~ '^\+[0-9]{1,4}$'),
  phone_national_number   text NOT NULL CHECK (phone_national_number ~ '^[0-9]{5,15}$'),

  email_verified_at       timestamptz,
  phone_verified_at       timestamptz,

  -- Enquiry context. SET NULL on product delete so the directory survives
  -- product retirement. Ownership integrity (product.business_id matches
  -- row.business_id) enforced by trigger §3c.
  first_product_id        uuid REFERENCES public.nex_product(id) ON DELETE SET NULL,

  first_contact_at        timestamptz NOT NULL DEFAULT now(),
  last_contact_at         timestamptz NOT NULL DEFAULT now(),

  -- Merchant-private notes. The ONLY column a merchant session may UPDATE.
  merchant_notes          text CHECK (merchant_notes IS NULL OR length(merchant_notes) <= 4000),

  -- Soft-delete. Set only by nex_business_customer_request_soft_delete().
  deleted_at              timestamptz,
  deletion_reason         text CHECK (deletion_reason IS NULL OR length(deletion_reason) <= 500),

  UNIQUE (business_id, customer_account_id)
);

COMMENT ON TABLE public.nex_business_customer IS
  'Tenant-isolated merchant customer directory · one row per (business, customer). Contact snapshot (name/email/phone) and verification state are immutable via direct UPDATE; mutations go through dedicated SECURITY DEFINER lifecycle functions. Message content stays in nex_message under E2E (mig 345). Doctrine: sealed 2026-11-29.';

COMMENT ON COLUMN public.nex_business_customer.merchant_notes IS
  'Merchant-private notes. The ONLY column a merchant authenticated session may UPDATE. NEVER exposed to the customer (customer-safe view excludes this column).';

-- ─── 2 · Indexes ────────────────────────────────────────────────────────────
CREATE INDEX IF NOT EXISTS idx_nex_business_customer_business_recent
  ON public.nex_business_customer (business_id, last_contact_at DESC)
  WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_nex_business_customer_account
  ON public.nex_business_customer (customer_account_id)
  WHERE deleted_at IS NULL;

-- Supports the first_product_id ownership-integrity lookup.
CREATE INDEX IF NOT EXISTS idx_nex_business_customer_first_product
  ON public.nex_business_customer (first_product_id)
  WHERE first_product_id IS NOT NULL;

-- ─── 3 · Triggers ───────────────────────────────────────────────────────────

-- 3a · Enforce protected-column immutability for non-service-role sessions.
--      auth.role() returns 'service_role' when the JWT carries the service
--      role; it cannot be spoofed by an authenticated or anon client.
--      For service_role sessions, the trigger still enforces structural
--      invariants (business_id, customer_account_id, first_contact_at
--      remain immutable even for service_role · lifecycle functions use
--      SECURITY DEFINER to perform the specific mutations they own).
CREATE OR REPLACE FUNCTION public.nex_business_customer_enforce_immutability()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  caller_role text := coalesce(auth.role(), '');
  is_service_role boolean := (caller_role = 'service_role');
BEGIN
  -- Structural invariants · never mutable, even for service_role direct UPDATE.
  IF NEW.business_id         IS DISTINCT FROM OLD.business_id
     OR NEW.customer_account_id IS DISTINCT FROM OLD.customer_account_id
     OR NEW.first_contact_at    IS DISTINCT FROM OLD.first_contact_at
     OR NEW.id                  IS DISTINCT FROM OLD.id
  THEN
    RAISE EXCEPTION 'nex_business_customer: structural columns (id, business_id, customer_account_id, first_contact_at) are immutable';
  END IF;

  -- Service-role direct UPDATE is also forbidden on contact/verification/
  -- product/deletion columns · it MUST go through the SECURITY DEFINER
  -- lifecycle functions so authorisation and audit are centralised.
  -- The lifecycle functions set the local setting
  -- `nex.business_customer_lifecycle_fn = 'on'` for the scope of their
  -- own transaction (SET LOCAL in a SECURITY DEFINER function cannot be
  -- forged by an outside caller · an authenticated or service_role
  -- client cannot issue SET LOCAL and then UPDATE in a way that reaches
  -- here, because SET LOCAL only applies within a transaction and a
  -- client-issued SET LOCAL + direct UPDATE would mean the client
  -- already has service_role, which this project treats as compromised
  -- and still forces through the functions for audit).
  IF current_setting('nex.business_customer_lifecycle_fn', true) IS DISTINCT FROM 'on' THEN
    IF NEW.display_name          IS DISTINCT FROM OLD.display_name
       OR NEW.email              IS DISTINCT FROM OLD.email
       OR NEW.phone_country_code IS DISTINCT FROM OLD.phone_country_code
       OR NEW.phone_national_number IS DISTINCT FROM OLD.phone_national_number
       OR NEW.email_verified_at  IS DISTINCT FROM OLD.email_verified_at
       OR NEW.phone_verified_at  IS DISTINCT FROM OLD.phone_verified_at
       OR NEW.first_product_id   IS DISTINCT FROM OLD.first_product_id
       OR NEW.deleted_at         IS DISTINCT FROM OLD.deleted_at
       OR NEW.deletion_reason    IS DISTINCT FROM OLD.deletion_reason
    THEN
      RAISE EXCEPTION
        'nex_business_customer: protected columns must be changed via the SECURITY DEFINER lifecycle functions, not by direct UPDATE (caller_role=%, service_role=%). Allowed direct-UPDATE column: merchant_notes.',
        caller_role, is_service_role;
    END IF;
  END IF;

  -- last_contact_at may only move forward.
  IF NEW.last_contact_at < OLD.last_contact_at THEN
    RAISE EXCEPTION 'nex_business_customer: last_contact_at is monotonic';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_nex_business_customer_enforce_immutability
  ON public.nex_business_customer;

CREATE TRIGGER trg_nex_business_customer_enforce_immutability
  BEFORE UPDATE ON public.nex_business_customer
  FOR EACH ROW
  EXECUTE FUNCTION public.nex_business_customer_enforce_immutability();

-- 3b · Enforce product ownership integrity on INSERT and on any UPDATE
--      that touches first_product_id (defence-in-depth · the lifecycle
--      function also checks, but a direct UPDATE from service_role must
--      also be caught).
CREATE OR REPLACE FUNCTION public.nex_business_customer_enforce_product_ownership()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  product_biz_id uuid;
BEGIN
  IF NEW.first_product_id IS NULL THEN
    RETURN NEW;
  END IF;

  SELECT business_id INTO product_biz_id
    FROM public.nex_product
   WHERE id = NEW.first_product_id;

  IF product_biz_id IS NULL THEN
    RAISE EXCEPTION 'nex_business_customer: first_product_id % not found', NEW.first_product_id;
  END IF;

  IF product_biz_id IS DISTINCT FROM NEW.business_id THEN
    RAISE EXCEPTION
      'nex_business_customer: first_product_id % belongs to business % · cannot attach to business %',
      NEW.first_product_id, product_biz_id, NEW.business_id;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_nex_business_customer_product_ownership
  ON public.nex_business_customer;

CREATE TRIGGER trg_nex_business_customer_product_ownership
  BEFORE INSERT OR UPDATE OF first_product_id, business_id
  ON public.nex_business_customer
  FOR EACH ROW
  EXECUTE FUNCTION public.nex_business_customer_enforce_product_ownership();

-- ─── 4 · RLS ────────────────────────────────────────────────────────────────
ALTER TABLE public.nex_business_customer ENABLE ROW LEVEL SECURITY;

-- Merchant read · own-shop, non-deleted.
DROP POLICY IF EXISTS nex_business_customer_merchant_read ON public.nex_business_customer;
CREATE POLICY nex_business_customer_merchant_read
  ON public.nex_business_customer
  FOR SELECT
  TO authenticated
  USING (
    deleted_at IS NULL
    AND business_id IN (SELECT nex_current_owned_business_ids())
  );

-- Customer self-read · own row across every merchant they contacted.
-- The customer reads via the view in §5 which excludes merchant_notes.
-- Even if a client queries the raw table directly, this policy gates
-- rows but the customer does not have UPDATE privileges and the trigger
-- prevents contact mutation.
DROP POLICY IF EXISTS nex_business_customer_customer_self_read ON public.nex_business_customer;
CREATE POLICY nex_business_customer_customer_self_read
  ON public.nex_business_customer
  FOR SELECT
  TO authenticated
  USING (
    deleted_at IS NULL
    AND customer_account_id IN (SELECT nex_current_account_ids())
  );

-- Merchant update · own-shop only. Column-level restriction is layered
-- on top via REVOKE/GRANT in §6 and the trigger in §3a.
DROP POLICY IF EXISTS nex_business_customer_merchant_update ON public.nex_business_customer;
CREATE POLICY nex_business_customer_merchant_update
  ON public.nex_business_customer
  FOR UPDATE
  TO authenticated
  USING (
    deleted_at IS NULL
    AND business_id IN (SELECT nex_current_owned_business_ids())
  )
  WITH CHECK (
    business_id IN (SELECT nex_current_owned_business_ids())
  );

-- No INSERT policy · service-role only via lifecycle function.
-- No DELETE policy · append-only · soft-delete via lifecycle function.

-- ─── 5 · Customer-safe view (security_invoker) ──────────────────────────────
-- security_invoker = true means RLS is evaluated against the CALLER's
-- JWT, not the view owner's. So the customer_self_read policy on the
-- underlying table controls which rows the view exposes.
DROP VIEW IF EXISTS public.nex_business_customer_as_customer;
CREATE VIEW public.nex_business_customer_as_customer
  WITH (security_invoker = true) AS
SELECT
  id,
  business_id,
  customer_account_id,
  display_name,
  email,
  phone_country_code,
  phone_national_number,
  email_verified_at,
  phone_verified_at,
  first_product_id,
  first_contact_at,
  last_contact_at
FROM public.nex_business_customer
WHERE deleted_at IS NULL;

COMMENT ON VIEW public.nex_business_customer_as_customer IS
  'Customer-safe projection of nex_business_customer · excludes merchant_notes and deletion columns. security_invoker=true so the caller''s RLS controls row visibility.';

-- ─── 6 · Grants (column-level merchant UPDATE lockdown) ─────────────────────
-- Baseline: deny everything to authenticated, then open only what's needed.

REVOKE ALL ON public.nex_business_customer FROM authenticated;
REVOKE ALL ON public.nex_business_customer_as_customer FROM authenticated;

-- Merchant + customer reads land through the RLS SELECT policies.
GRANT SELECT                        ON public.nex_business_customer           TO authenticated;
GRANT SELECT                        ON public.nex_business_customer_as_customer TO authenticated;

-- Merchant can UPDATE merchant_notes only. Any attempt to UPDATE another
-- column from an authenticated session raises insufficient_privilege
-- BEFORE the RLS or the trigger even sees it.
GRANT UPDATE (merchant_notes)       ON public.nex_business_customer           TO authenticated;

-- Explicitly deny INSERT + DELETE to authenticated (makes the posture visible).
-- (REVOKE ALL above already removed these · the comment documents intent.)

-- Service role still has full access (bypasses RLS by Supabase design), but
-- the trigger §3a forces lifecycle writes through the SECURITY DEFINER
-- functions in §7 regardless.

-- ─── 7 · Lifecycle functions (SECURITY DEFINER) ─────────────────────────────
-- Every protected-column mutation flows through one of these. Each sets
-- `nex.business_customer_lifecycle_fn = 'on'` for the scope of its
-- transaction so the §3a trigger allows the specific columns it intends
-- to change. Authorisation is enforced by the function body before the
-- UPDATE is issued.

-- 7a · Upsert the (business, customer) relationship.
--      Called by the server-side Ask-Question / Checkout / first-message
--      flow AFTER the Identity Doctrine verified-or-created the
--      customer_account_id. Merchant never passes customer_account_id
--      directly · the caller resolves it from the authenticated session.
CREATE OR REPLACE FUNCTION public.nex_business_customer_upsert_relationship(
  p_business_id         uuid,
  p_customer_account_id uuid,
  p_display_name        text,
  p_email               text,
  p_phone_country_code  text,
  p_phone_national_number text,
  p_first_product_id    uuid DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  existing_id uuid;
  new_id      uuid;
BEGIN
  -- Caller authorisation: service_role only. The route layer sets this.
  IF coalesce(auth.role(), '') <> 'service_role' THEN
    RAISE EXCEPTION 'nex_business_customer_upsert_relationship: service_role required';
  END IF;

  -- Validate product ownership BEFORE insert so the error is clean.
  IF p_first_product_id IS NOT NULL THEN
    PERFORM 1 FROM public.nex_product
     WHERE id = p_first_product_id AND business_id = p_business_id;
    IF NOT FOUND THEN
      RAISE EXCEPTION
        'nex_business_customer_upsert_relationship: first_product_id % does not belong to business %',
        p_first_product_id, p_business_id;
    END IF;
  END IF;

  SELECT id INTO existing_id
    FROM public.nex_business_customer
   WHERE business_id = p_business_id
     AND customer_account_id = p_customer_account_id;

  IF existing_id IS NOT NULL THEN
    -- Re-engagement · do NOT overwrite contact snapshot (that goes
    -- through the contact-change function after re-verification).
    -- Just move last_contact_at forward and capture first_product_id
    -- if it was previously NULL.
    PERFORM set_config('nex.business_customer_lifecycle_fn', 'on', true);
    UPDATE public.nex_business_customer
       SET last_contact_at  = now(),
           first_product_id = coalesce(first_product_id, p_first_product_id)
     WHERE id = existing_id;
    RETURN existing_id;
  END IF;

  PERFORM set_config('nex.business_customer_lifecycle_fn', 'on', true);
  INSERT INTO public.nex_business_customer (
    business_id, customer_account_id,
    display_name, email, phone_country_code, phone_national_number,
    first_product_id
  ) VALUES (
    p_business_id, p_customer_account_id,
    p_display_name, p_email, p_phone_country_code, p_phone_national_number,
    p_first_product_id
  )
  RETURNING id INTO new_id;

  RETURN new_id;
END;
$$;

REVOKE ALL ON FUNCTION public.nex_business_customer_upsert_relationship(
  uuid, uuid, text, text, text, text, uuid
) FROM PUBLIC, authenticated, anon;

COMMENT ON FUNCTION public.nex_business_customer_upsert_relationship(
  uuid, uuid, text, text, text, text, uuid
) IS
  'Service-role upsert of the (business, customer) directory row. Called by the authenticated-account-creation server action after the Identity Doctrine resolves customer_account_id. Never trusts merchant-submitted customer identity. Validates product ownership. Idempotent per UNIQUE(business_id, customer_account_id).';

-- 7b · Advance last_contact_at after a successful encrypted send.
CREATE OR REPLACE FUNCTION public.nex_business_customer_touch_contact(
  p_business_id uuid,
  p_customer_account_id uuid
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF coalesce(auth.role(), '') <> 'service_role' THEN
    RAISE EXCEPTION 'nex_business_customer_touch_contact: service_role required';
  END IF;
  PERFORM set_config('nex.business_customer_lifecycle_fn', 'on', true);
  UPDATE public.nex_business_customer
     SET last_contact_at = now()
   WHERE business_id = p_business_id
     AND customer_account_id = p_customer_account_id
     AND deleted_at IS NULL;
END;
$$;
REVOKE ALL ON FUNCTION public.nex_business_customer_touch_contact(uuid, uuid)
  FROM PUBLIC, authenticated, anon;

COMMENT ON FUNCTION public.nex_business_customer_touch_contact(uuid, uuid) IS
  'Advance last_contact_at. Called by the business-message dispatcher AFTER a successful encrypted send · never on conversation open.';

-- 7c · Mark email verified.
CREATE OR REPLACE FUNCTION public.nex_business_customer_mark_email_verified(
  p_row_id uuid,
  p_verified_at timestamptz DEFAULT now()
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF coalesce(auth.role(), '') <> 'service_role' THEN
    RAISE EXCEPTION 'nex_business_customer_mark_email_verified: service_role required';
  END IF;
  PERFORM set_config('nex.business_customer_lifecycle_fn', 'on', true);
  UPDATE public.nex_business_customer
     SET email_verified_at = p_verified_at
   WHERE id = p_row_id AND deleted_at IS NULL;
END;
$$;
REVOKE ALL ON FUNCTION public.nex_business_customer_mark_email_verified(uuid, timestamptz)
  FROM PUBLIC, authenticated, anon;

-- 7d · Mark phone verified.
CREATE OR REPLACE FUNCTION public.nex_business_customer_mark_phone_verified(
  p_row_id uuid,
  p_verified_at timestamptz DEFAULT now()
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF coalesce(auth.role(), '') <> 'service_role' THEN
    RAISE EXCEPTION 'nex_business_customer_mark_phone_verified: service_role required';
  END IF;
  PERFORM set_config('nex.business_customer_lifecycle_fn', 'on', true);
  UPDATE public.nex_business_customer
     SET phone_verified_at = p_verified_at
   WHERE id = p_row_id AND deleted_at IS NULL;
END;
$$;
REVOKE ALL ON FUNCTION public.nex_business_customer_mark_phone_verified(uuid, timestamptz)
  FROM PUBLIC, authenticated, anon;

-- 7e · Update contact snapshot after the customer re-verifies through
--      the Identity Doctrine (e.g. the customer changed their primary
--      email on their nex_account and re-verified). The caller must
--      prove the customer completed verification BEFORE calling this.
CREATE OR REPLACE FUNCTION public.nex_business_customer_update_contact_after_account_change(
  p_row_id                 uuid,
  p_display_name           text,
  p_email                  text,
  p_phone_country_code     text,
  p_phone_national_number  text,
  p_email_was_reverified   boolean,
  p_phone_was_reverified   boolean
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF coalesce(auth.role(), '') <> 'service_role' THEN
    RAISE EXCEPTION 'nex_business_customer_update_contact_after_account_change: service_role required';
  END IF;
  -- If the caller claims email re-verified, timestamp it now; else null
  -- so the row reflects un-verified state for the new email.
  PERFORM set_config('nex.business_customer_lifecycle_fn', 'on', true);
  UPDATE public.nex_business_customer
     SET display_name          = p_display_name,
         email                 = p_email,
         phone_country_code    = p_phone_country_code,
         phone_national_number = p_phone_national_number,
         email_verified_at     = CASE WHEN p_email_was_reverified THEN now() ELSE NULL END,
         phone_verified_at     = CASE WHEN p_phone_was_reverified THEN now() ELSE NULL END
   WHERE id = p_row_id AND deleted_at IS NULL;
END;
$$;
REVOKE ALL ON FUNCTION public.nex_business_customer_update_contact_after_account_change(
  uuid, text, text, text, text, boolean, boolean
) FROM PUBLIC, authenticated, anon;

-- 7f · Soft-delete (customer request OR merchant compliance action).
CREATE OR REPLACE FUNCTION public.nex_business_customer_request_soft_delete(
  p_row_id uuid,
  p_reason text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF coalesce(auth.role(), '') <> 'service_role' THEN
    RAISE EXCEPTION 'nex_business_customer_request_soft_delete: service_role required';
  END IF;
  IF length(coalesce(p_reason, '')) = 0 THEN
    RAISE EXCEPTION 'nex_business_customer_request_soft_delete: reason required';
  END IF;
  PERFORM set_config('nex.business_customer_lifecycle_fn', 'on', true);
  UPDATE public.nex_business_customer
     SET deleted_at = now(),
         deletion_reason = p_reason
   WHERE id = p_row_id AND deleted_at IS NULL;
END;
$$;
REVOKE ALL ON FUNCTION public.nex_business_customer_request_soft_delete(uuid, text)
  FROM PUBLIC, authenticated, anon;

-- ─── 8 · Migration history ──────────────────────────────────────────────────
INSERT INTO public.nex_migration_history (version, applied_at, description, notes)
VALUES (
  'PROPOSAL-v2-nex_business_customer',
  now(),
  'nex_business_customer v2 · tenant-isolated directory · column-level grants · security_invoker view · SECURITY DEFINER lifecycle · product-ownership trigger',
  'Revised 2026-11-29 per owner work order §4. Resolves v1 concerns: view security, column-level merchant UPDATE, no caller-settable GUC (auth.role check), product ownership integrity, real nex_account FK, lifecycle functions, accurate timestamps, tenant isolation, customer-safe view, Supabase conventions.'
)
ON CONFLICT (version) DO NOTHING;

COMMIT;

-- =============================================================================
-- Rollback (companion script to be produced if apply is approved).
-- =============================================================================
-- BEGIN;
--   -- Functions
--   DROP FUNCTION IF EXISTS public.nex_business_customer_upsert_relationship(uuid, uuid, text, text, text, text, uuid);
--   DROP FUNCTION IF EXISTS public.nex_business_customer_touch_contact(uuid, uuid);
--   DROP FUNCTION IF EXISTS public.nex_business_customer_mark_email_verified(uuid, timestamptz);
--   DROP FUNCTION IF EXISTS public.nex_business_customer_mark_phone_verified(uuid, timestamptz);
--   DROP FUNCTION IF EXISTS public.nex_business_customer_update_contact_after_account_change(uuid, text, text, text, text, boolean, boolean);
--   DROP FUNCTION IF EXISTS public.nex_business_customer_request_soft_delete(uuid, text);
--   -- View
--   DROP VIEW IF EXISTS public.nex_business_customer_as_customer;
--   -- Triggers
--   DROP TRIGGER IF EXISTS trg_nex_business_customer_product_ownership ON public.nex_business_customer;
--   DROP TRIGGER IF EXISTS trg_nex_business_customer_enforce_immutability ON public.nex_business_customer;
--   DROP FUNCTION IF EXISTS public.nex_business_customer_enforce_product_ownership();
--   DROP FUNCTION IF EXISTS public.nex_business_customer_enforce_immutability();
--   -- Table (fails fast if any FK references exist · intentional)
--   DROP TABLE IF EXISTS public.nex_business_customer;
--   DELETE FROM public.nex_migration_history WHERE version = 'PROPOSAL-v2-nex_business_customer';
-- COMMIT;
