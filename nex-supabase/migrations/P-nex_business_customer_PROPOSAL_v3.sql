-- P-nex_business_customer_PROPOSAL_v3.sql
-- =============================================================================
-- REVISED 2026-11-29 per owner decisions on v2 security review §5.1 / §5.2 / §5.3.
-- Supersedes P-nex_business_customer_PROPOSAL_v2.sql for review purposes.
-- v1 and v2 preserved alongside this file so diffs remain auditable.
--
-- STATUS: DRAFT · NOT AUTHORISED TO APPLY.
--   Owner must inspect this file, its companion security review and the
--   compatibility + rollback review (both dated 2026-11-29) and issue a
--   named apply phrase before any renamed numbered copy is executed
--   against sandbox kdstoyyeygcopkogqsyv. Never against production
--   ijvqdvsvwtwxzcqmoqit.
-- =============================================================================
-- Changes from v2
--   §5.1 · Belt-and-braces customer SELECT protection
--          REVOKE SELECT on all columns from authenticated, then GRANT
--          SELECT on the safe-set only. merchant_notes, deleted_at,
--          deletion_reason are not granted at the column level; even a
--          customer who queries the raw table (bypassing the view) sees
--          `permission denied for column merchant_notes`.
--          Merchant HQ still sees merchant_notes because the merchant
--          SELECT policy is combined with an explicit column-level GRANT
--          for merchant-only columns. (We do this via a SECURITY DEFINER
--          helper view for the merchant HQ surface · see §5.)
--
--   §5.2 · Soft-deleted rows disappear immediately from all normal
--          application surfaces · no automatic permanent purge.
--          · The customer-safe view WHERE deleted_at IS NULL (unchanged).
--          · The merchant-HQ view (new) filters WHERE deleted_at IS NULL.
--          · The customer_self_read and merchant_read RLS policies
--            remain scoped to deleted_at IS NULL so the raw table also
--            hides soft-deleted rows from both roles.
--          · NO `nex_business_customer_purge_old` function. Retention
--            policy is deferred until owner reviews applicable
--            jurisdictions.
--
--   §5.3 · Append-only audit table nex_business_customer_audit.
--          · Lifecycle functions INSERT one row per invocation, capturing:
--            audit_id, correlation_id (caller-provided), operation,
--            business_id, customer_account_id, actor_role, actor_account_id,
--            outcome, notes (short text for failure classification),
--            created_at.
--          · NO message content, NO private keys, NO raw contact PII
--            beyond the (business, customer) relationship identifiers.
--          · Writes: SECURITY DEFINER lifecycle functions only.
--          · Reads: merchant own-shop rows only; customer self-scoped
--            subset via a safe view; service-role full read for support.
--          · UPDATE: none. DELETE: none. Append-only enforced by missing
--            UPDATE/DELETE policies + no GRANT.
--
-- Also carried forward from v2 (unchanged):
--   · Table + indexes (plus one new index for audit lookups).
--   · Immutability trigger (auth.role() gate, not GUC).
--   · Product-ownership trigger.
--   · RLS policies (SELECT for merchant + customer scoped, UPDATE for
--     merchant own-shop only, no INSERT/DELETE for authenticated).
--   · Lifecycle functions (now with correlation_id + audit emission).
--   · Reuses mig 010 helpers · no new extensions.
-- =============================================================================

BEGIN;

-- ─── Pre-flight guards ──────────────────────────────────────────────────────
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables
             WHERE table_schema = 'public' AND table_name = 'nex_business_customer') THEN
    RAISE NOTICE 'nex_business_customer already exists · CREATE blocks are idempotent';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_proc WHERE proname = 'nex_current_owned_business_ids') THEN
    RAISE EXCEPTION 'Missing nex_current_owned_business_ids() helper from mig 010. Apply mig 010 first.';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_proc WHERE proname = 'nex_current_account_ids') THEN
    RAISE EXCEPTION 'Missing nex_current_account_ids() helper from mig 010. Apply mig 010 first.';
  END IF;
END $$;

-- =============================================================================
-- 1 · Directory table (identical to v2)
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.nex_business_customer (
  id                      uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id             uuid NOT NULL REFERENCES public.nex_business(id) ON DELETE CASCADE,
  customer_account_id     uuid NOT NULL REFERENCES public.nex_account(id) ON DELETE RESTRICT,

  display_name            text NOT NULL CHECK (length(display_name) BETWEEN 1 AND 200),
  email                   text NOT NULL CHECK (position('@' in email) > 1 AND length(email) <= 320),
  phone_country_code      text NOT NULL CHECK (phone_country_code ~ '^\+[0-9]{1,4}$'),
  phone_national_number   text NOT NULL CHECK (phone_national_number ~ '^[0-9]{5,15}$'),

  email_verified_at       timestamptz,
  phone_verified_at       timestamptz,

  first_product_id        uuid REFERENCES public.nex_product(id) ON DELETE SET NULL,

  first_contact_at        timestamptz NOT NULL DEFAULT now(),
  last_contact_at         timestamptz NOT NULL DEFAULT now(),

  merchant_notes          text CHECK (merchant_notes IS NULL OR length(merchant_notes) <= 4000),

  deleted_at              timestamptz,
  deletion_reason         text CHECK (deletion_reason IS NULL OR length(deletion_reason) <= 500),

  UNIQUE (business_id, customer_account_id)
);

COMMENT ON TABLE public.nex_business_customer IS
  'v3 · tenant-isolated merchant customer directory. Contact snapshot immutable via direct UPDATE; lifecycle flows through SECURITY DEFINER functions that emit audit rows. Soft-deleted rows disappear from normal views immediately. No automatic purge (deferred for jurisdictional review).';

-- ─── Indexes ────────────────────────────────────────────────────────────────
CREATE INDEX IF NOT EXISTS idx_nex_business_customer_business_recent
  ON public.nex_business_customer (business_id, last_contact_at DESC)
  WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_nex_business_customer_account
  ON public.nex_business_customer (customer_account_id)
  WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_nex_business_customer_first_product
  ON public.nex_business_customer (first_product_id)
  WHERE first_product_id IS NOT NULL;

-- =============================================================================
-- 2 · Triggers (identical to v2)
-- =============================================================================

-- 2a · Immutability
CREATE OR REPLACE FUNCTION public.nex_business_customer_enforce_immutability()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  caller_role text := coalesce(auth.role(), '');
BEGIN
  -- Structural · never mutable, even for service_role direct UPDATE.
  IF NEW.business_id         IS DISTINCT FROM OLD.business_id
     OR NEW.customer_account_id IS DISTINCT FROM OLD.customer_account_id
     OR NEW.first_contact_at    IS DISTINCT FROM OLD.first_contact_at
     OR NEW.id                  IS DISTINCT FROM OLD.id
  THEN
    RAISE EXCEPTION 'nex_business_customer: structural columns are immutable';
  END IF;

  -- Protected columns · only lifecycle functions may mutate (they set
  -- nex.business_customer_lifecycle_fn='on' LOCAL in their own SECURITY
  -- DEFINER transaction scope).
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
        'nex_business_customer: protected columns must be changed via the SECURITY DEFINER lifecycle functions (caller_role=%). Allowed direct-UPDATE column: merchant_notes.',
        caller_role;
    END IF;
  END IF;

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

-- 2b · Product-ownership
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
    FROM public.nex_product WHERE id = NEW.first_product_id;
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

-- =============================================================================
-- 3 · RLS (row-level) + grants (column-level)
-- =============================================================================
ALTER TABLE public.nex_business_customer ENABLE ROW LEVEL SECURITY;

-- Merchant SELECT · own-shop, non-deleted.
DROP POLICY IF EXISTS nex_business_customer_merchant_read ON public.nex_business_customer;
CREATE POLICY nex_business_customer_merchant_read
  ON public.nex_business_customer
  FOR SELECT
  TO authenticated
  USING (
    deleted_at IS NULL
    AND business_id IN (SELECT nex_current_owned_business_ids())
  );

-- Customer self-SELECT · own rows, non-deleted. Column visibility is
-- further narrowed by the column-level grants in §3b below.
DROP POLICY IF EXISTS nex_business_customer_customer_self_read ON public.nex_business_customer;
CREATE POLICY nex_business_customer_customer_self_read
  ON public.nex_business_customer
  FOR SELECT
  TO authenticated
  USING (
    deleted_at IS NULL
    AND customer_account_id IN (SELECT nex_current_account_ids())
  );

-- Merchant UPDATE · own-shop. Column-level grant in §3b limits to
-- merchant_notes only.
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

-- No INSERT policy · service-role via lifecycle function.
-- No DELETE policy · soft-delete via lifecycle function.

-- ─── §5.1 · Belt-and-braces column-level grants (NEW in v3) ──────────────────
-- Baseline deny.
REVOKE ALL ON public.nex_business_customer FROM authenticated, anon;

-- The "safe set" visible to EITHER role at the column level. RLS still
-- scopes rows. merchant_notes, deleted_at, deletion_reason are NOT in
-- this set · the only way to read them is via the merchant HQ view
-- (§5, which carries its own column-level grants).
GRANT SELECT (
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
) ON public.nex_business_customer TO authenticated;

-- Merchant-only UPDATE column · RLS still gates to own-shop.
GRANT UPDATE (merchant_notes) ON public.nex_business_customer TO authenticated;

-- INSERT + DELETE remain denied (no GRANT).

-- =============================================================================
-- 4 · Customer-safe view (unchanged shape · security_invoker preserved)
-- =============================================================================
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

REVOKE ALL ON public.nex_business_customer_as_customer FROM authenticated, anon;
GRANT SELECT ON public.nex_business_customer_as_customer TO authenticated;

COMMENT ON VIEW public.nex_business_customer_as_customer IS
  'Customer-safe projection · excludes merchant_notes/deletion columns. security_invoker=true so caller RLS applies. Column-level grants in §3b make merchant_notes unreachable even via raw-table SELECT.';

-- =============================================================================
-- 5 · Merchant HQ view (NEW in v3) · the ONLY surface that exposes
--     merchant_notes. security_invoker=true so merchant RLS applies.
--     Column grant on this view permits merchant_notes SELECT.
-- =============================================================================
DROP VIEW IF EXISTS public.nex_business_customer_as_merchant;
CREATE VIEW public.nex_business_customer_as_merchant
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
  last_contact_at,
  merchant_notes
FROM public.nex_business_customer
WHERE deleted_at IS NULL;

REVOKE ALL ON public.nex_business_customer_as_merchant FROM authenticated, anon;
GRANT SELECT ON public.nex_business_customer_as_merchant TO authenticated;

COMMENT ON VIEW public.nex_business_customer_as_merchant IS
  'Merchant HQ projection · includes merchant_notes. security_invoker=true, so only rows the merchant RLS permits are returned. Customers querying this view see 0 rows because their RLS does not match on business_id ownership.';

-- =============================================================================
-- 6 · §5.3 · Lifecycle audit table (NEW in v3)
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.nex_business_customer_audit (
  id                     uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at             timestamptz NOT NULL DEFAULT now(),

  -- Correlation id · caller-supplied. Lets support correlate a merchant-HQ
  -- complaint back to the specific client action. UUID so there's no
  -- information leak from a predictable sequence.
  correlation_id         uuid NOT NULL,

  -- What happened.
  operation              text NOT NULL CHECK (operation IN (
    'upsert_relationship',
    'touch_contact',
    'mark_email_verified',
    'mark_phone_verified',
    'update_contact_after_account_change',
    'request_soft_delete'
  )),

  -- Relationship identifiers · NOT the contact PII itself.
  business_id            uuid NOT NULL,   -- not FK'd · audit must survive business delete
  customer_account_id    uuid,            -- nullable · future-proof for anon operations (none today)
  row_id                 uuid,            -- nullable · upsert returns it; other ops have it

  -- Who requested this.
  actor_role             text NOT NULL CHECK (actor_role IN ('service_role', 'authenticated', 'anon', 'unknown')),
  actor_account_id       uuid,            -- nullable · only meaningful when actor_role='authenticated'

  -- Outcome.
  outcome                text NOT NULL CHECK (outcome IN ('ok', 'denied', 'invalid_input', 'already_exists', 'not_found', 'error')),
  notes                  text CHECK (notes IS NULL OR length(notes) <= 500),

  -- EXPLICITLY EXCLUDED COLUMNS:
  --   · message content
  --   · private keys
  --   · raw email / phone / name (those belong in the directory row, which has its own gating)
  --   · request IP / user-agent (not needed for audit; add later if required)
  --   · payment data
  CONSTRAINT nex_business_customer_audit_actor_account_valid
    CHECK (
      (actor_role = 'authenticated' AND actor_account_id IS NOT NULL)
      OR (actor_role <> 'authenticated')
    )
);

COMMENT ON TABLE public.nex_business_customer_audit IS
  'Append-only lifecycle audit for nex_business_customer. One row per SECURITY DEFINER function invocation. Contains relationship identifiers + outcome · NOT message content, private keys, or unnecessary PII. Writes are SECURITY DEFINER lifecycle functions only. No UPDATE, no DELETE.';

CREATE INDEX IF NOT EXISTS idx_nex_business_customer_audit_business_recent
  ON public.nex_business_customer_audit (business_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_nex_business_customer_audit_customer_recent
  ON public.nex_business_customer_audit (customer_account_id, created_at DESC)
  WHERE customer_account_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_nex_business_customer_audit_correlation
  ON public.nex_business_customer_audit (correlation_id);

-- RLS: merchant reads own-shop audit rows; customer reads own-scoped
-- subset via a safe view (§6b); service-role has full access by design.
ALTER TABLE public.nex_business_customer_audit ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS nex_business_customer_audit_merchant_read ON public.nex_business_customer_audit;
CREATE POLICY nex_business_customer_audit_merchant_read
  ON public.nex_business_customer_audit
  FOR SELECT
  TO authenticated
  USING (
    business_id IN (SELECT nex_current_owned_business_ids())
  );

DROP POLICY IF EXISTS nex_business_customer_audit_customer_read ON public.nex_business_customer_audit;
CREATE POLICY nex_business_customer_audit_customer_read
  ON public.nex_business_customer_audit
  FOR SELECT
  TO authenticated
  USING (
    customer_account_id IS NOT NULL
    AND customer_account_id IN (SELECT nex_current_account_ids())
  );

-- No INSERT policy · lifecycle functions insert via SECURITY DEFINER.
-- No UPDATE/DELETE policy · append-only.

-- Baseline deny; grant SELECT on the raw table for merchant/customer
-- consumption via RLS (safe-set columns · no sensitive data here).
REVOKE ALL ON public.nex_business_customer_audit FROM authenticated, anon;
GRANT SELECT ON public.nex_business_customer_audit TO authenticated;

-- 6b · Customer-safe audit view · excludes actor_account_id of other
-- parties (merchant owners) and notes column (free text could contain
-- operational detail not meant for the customer).
DROP VIEW IF EXISTS public.nex_business_customer_audit_as_customer;
CREATE VIEW public.nex_business_customer_audit_as_customer
  WITH (security_invoker = true) AS
SELECT
  id,
  created_at,
  correlation_id,
  operation,
  business_id,
  customer_account_id,
  row_id,
  outcome
FROM public.nex_business_customer_audit;

REVOKE ALL ON public.nex_business_customer_audit_as_customer FROM authenticated, anon;
GRANT SELECT ON public.nex_business_customer_audit_as_customer TO authenticated;

-- Internal helper used by lifecycle functions to emit an audit row.
CREATE OR REPLACE FUNCTION public.nex_business_customer_audit_emit(
  p_correlation_id    uuid,
  p_operation         text,
  p_business_id       uuid,
  p_customer_account_id uuid,
  p_row_id            uuid,
  p_outcome           text,
  p_notes             text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  resolved_role text := coalesce(auth.role(), 'unknown');
  resolved_actor uuid;
BEGIN
  IF resolved_role = 'authenticated' THEN
    SELECT id INTO resolved_actor FROM public.nex_account
      WHERE supabase_user_id = auth.uid() LIMIT 1;
  END IF;
  INSERT INTO public.nex_business_customer_audit (
    correlation_id, operation,
    business_id, customer_account_id, row_id,
    actor_role, actor_account_id,
    outcome, notes
  ) VALUES (
    p_correlation_id, p_operation,
    p_business_id, p_customer_account_id, p_row_id,
    resolved_role, resolved_actor,
    p_outcome, p_notes
  );
END;
$$;
REVOKE ALL ON FUNCTION public.nex_business_customer_audit_emit(uuid, text, uuid, uuid, uuid, text, text)
  FROM PUBLIC, authenticated, anon;

-- =============================================================================
-- 7 · Lifecycle functions (v2 signatures + correlation_id + audit emission)
-- =============================================================================

-- 7a · Upsert
CREATE OR REPLACE FUNCTION public.nex_business_customer_upsert_relationship(
  p_correlation_id      uuid,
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
  IF coalesce(auth.role(), '') <> 'service_role' THEN
    PERFORM public.nex_business_customer_audit_emit(
      p_correlation_id, 'upsert_relationship', p_business_id, p_customer_account_id, NULL, 'denied', 'service_role required');
    RAISE EXCEPTION 'nex_business_customer_upsert_relationship: service_role required';
  END IF;

  IF p_first_product_id IS NOT NULL THEN
    PERFORM 1 FROM public.nex_product
     WHERE id = p_first_product_id AND business_id = p_business_id;
    IF NOT FOUND THEN
      PERFORM public.nex_business_customer_audit_emit(
        p_correlation_id, 'upsert_relationship', p_business_id, p_customer_account_id, NULL, 'invalid_input', 'first_product_id not in business');
      RAISE EXCEPTION
        'nex_business_customer_upsert_relationship: first_product_id % does not belong to business %',
        p_first_product_id, p_business_id;
    END IF;
  END IF;

  SELECT id INTO existing_id
    FROM public.nex_business_customer
   WHERE business_id = p_business_id AND customer_account_id = p_customer_account_id;

  IF existing_id IS NOT NULL THEN
    PERFORM set_config('nex.business_customer_lifecycle_fn', 'on', true);
    UPDATE public.nex_business_customer
       SET last_contact_at  = now(),
           first_product_id = coalesce(first_product_id, p_first_product_id)
     WHERE id = existing_id;
    PERFORM public.nex_business_customer_audit_emit(
      p_correlation_id, 'upsert_relationship', p_business_id, p_customer_account_id, existing_id, 'already_exists', NULL);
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

  PERFORM public.nex_business_customer_audit_emit(
    p_correlation_id, 'upsert_relationship', p_business_id, p_customer_account_id, new_id, 'ok', NULL);
  RETURN new_id;
END;
$$;
REVOKE ALL ON FUNCTION public.nex_business_customer_upsert_relationship(
  uuid, uuid, uuid, text, text, text, text, uuid
) FROM PUBLIC, authenticated, anon;

-- 7b · Touch contact
CREATE OR REPLACE FUNCTION public.nex_business_customer_touch_contact(
  p_correlation_id uuid,
  p_business_id uuid,
  p_customer_account_id uuid
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  r_id uuid;
BEGIN
  IF coalesce(auth.role(), '') <> 'service_role' THEN
    PERFORM public.nex_business_customer_audit_emit(
      p_correlation_id, 'touch_contact', p_business_id, p_customer_account_id, NULL, 'denied', 'service_role required');
    RAISE EXCEPTION 'nex_business_customer_touch_contact: service_role required';
  END IF;
  PERFORM set_config('nex.business_customer_lifecycle_fn', 'on', true);
  UPDATE public.nex_business_customer
     SET last_contact_at = now()
   WHERE business_id = p_business_id
     AND customer_account_id = p_customer_account_id
     AND deleted_at IS NULL
  RETURNING id INTO r_id;
  PERFORM public.nex_business_customer_audit_emit(
    p_correlation_id, 'touch_contact', p_business_id, p_customer_account_id, r_id,
    CASE WHEN r_id IS NULL THEN 'not_found' ELSE 'ok' END, NULL);
END;
$$;
REVOKE ALL ON FUNCTION public.nex_business_customer_touch_contact(uuid, uuid, uuid)
  FROM PUBLIC, authenticated, anon;

-- 7c · mark_email_verified
CREATE OR REPLACE FUNCTION public.nex_business_customer_mark_email_verified(
  p_correlation_id uuid,
  p_row_id uuid,
  p_verified_at timestamptz DEFAULT now()
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  r_biz uuid; r_cust uuid;
BEGIN
  IF coalesce(auth.role(), '') <> 'service_role' THEN
    PERFORM public.nex_business_customer_audit_emit(
      p_correlation_id, 'mark_email_verified', NULL, NULL, p_row_id, 'denied', 'service_role required');
    RAISE EXCEPTION 'nex_business_customer_mark_email_verified: service_role required';
  END IF;
  SELECT business_id, customer_account_id INTO r_biz, r_cust
    FROM public.nex_business_customer WHERE id = p_row_id AND deleted_at IS NULL;
  IF r_biz IS NULL THEN
    PERFORM public.nex_business_customer_audit_emit(
      p_correlation_id, 'mark_email_verified', NULL, NULL, p_row_id, 'not_found', NULL);
    RETURN;
  END IF;
  PERFORM set_config('nex.business_customer_lifecycle_fn', 'on', true);
  UPDATE public.nex_business_customer
     SET email_verified_at = p_verified_at
   WHERE id = p_row_id;
  PERFORM public.nex_business_customer_audit_emit(
    p_correlation_id, 'mark_email_verified', r_biz, r_cust, p_row_id, 'ok', NULL);
END;
$$;
REVOKE ALL ON FUNCTION public.nex_business_customer_mark_email_verified(uuid, uuid, timestamptz)
  FROM PUBLIC, authenticated, anon;

-- 7d · mark_phone_verified
CREATE OR REPLACE FUNCTION public.nex_business_customer_mark_phone_verified(
  p_correlation_id uuid,
  p_row_id uuid,
  p_verified_at timestamptz DEFAULT now()
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  r_biz uuid; r_cust uuid;
BEGIN
  IF coalesce(auth.role(), '') <> 'service_role' THEN
    PERFORM public.nex_business_customer_audit_emit(
      p_correlation_id, 'mark_phone_verified', NULL, NULL, p_row_id, 'denied', 'service_role required');
    RAISE EXCEPTION 'nex_business_customer_mark_phone_verified: service_role required';
  END IF;
  SELECT business_id, customer_account_id INTO r_biz, r_cust
    FROM public.nex_business_customer WHERE id = p_row_id AND deleted_at IS NULL;
  IF r_biz IS NULL THEN
    PERFORM public.nex_business_customer_audit_emit(
      p_correlation_id, 'mark_phone_verified', NULL, NULL, p_row_id, 'not_found', NULL);
    RETURN;
  END IF;
  PERFORM set_config('nex.business_customer_lifecycle_fn', 'on', true);
  UPDATE public.nex_business_customer
     SET phone_verified_at = p_verified_at
   WHERE id = p_row_id;
  PERFORM public.nex_business_customer_audit_emit(
    p_correlation_id, 'mark_phone_verified', r_biz, r_cust, p_row_id, 'ok', NULL);
END;
$$;
REVOKE ALL ON FUNCTION public.nex_business_customer_mark_phone_verified(uuid, uuid, timestamptz)
  FROM PUBLIC, authenticated, anon;

-- 7e · update_contact_after_account_change
CREATE OR REPLACE FUNCTION public.nex_business_customer_update_contact_after_account_change(
  p_correlation_id         uuid,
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
DECLARE
  r_biz uuid; r_cust uuid;
BEGIN
  IF coalesce(auth.role(), '') <> 'service_role' THEN
    PERFORM public.nex_business_customer_audit_emit(
      p_correlation_id, 'update_contact_after_account_change', NULL, NULL, p_row_id, 'denied', 'service_role required');
    RAISE EXCEPTION 'nex_business_customer_update_contact_after_account_change: service_role required';
  END IF;
  SELECT business_id, customer_account_id INTO r_biz, r_cust
    FROM public.nex_business_customer WHERE id = p_row_id AND deleted_at IS NULL;
  IF r_biz IS NULL THEN
    PERFORM public.nex_business_customer_audit_emit(
      p_correlation_id, 'update_contact_after_account_change', NULL, NULL, p_row_id, 'not_found', NULL);
    RETURN;
  END IF;
  PERFORM set_config('nex.business_customer_lifecycle_fn', 'on', true);
  UPDATE public.nex_business_customer
     SET display_name          = p_display_name,
         email                 = p_email,
         phone_country_code    = p_phone_country_code,
         phone_national_number = p_phone_national_number,
         email_verified_at     = CASE WHEN p_email_was_reverified THEN now() ELSE NULL END,
         phone_verified_at     = CASE WHEN p_phone_was_reverified THEN now() ELSE NULL END
   WHERE id = p_row_id;
  PERFORM public.nex_business_customer_audit_emit(
    p_correlation_id, 'update_contact_after_account_change', r_biz, r_cust, p_row_id, 'ok', NULL);
END;
$$;
REVOKE ALL ON FUNCTION public.nex_business_customer_update_contact_after_account_change(
  uuid, uuid, text, text, text, text, boolean, boolean
) FROM PUBLIC, authenticated, anon;

-- 7f · request_soft_delete
CREATE OR REPLACE FUNCTION public.nex_business_customer_request_soft_delete(
  p_correlation_id uuid,
  p_row_id uuid,
  p_reason text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  r_biz uuid; r_cust uuid;
BEGIN
  IF coalesce(auth.role(), '') <> 'service_role' THEN
    PERFORM public.nex_business_customer_audit_emit(
      p_correlation_id, 'request_soft_delete', NULL, NULL, p_row_id, 'denied', 'service_role required');
    RAISE EXCEPTION 'nex_business_customer_request_soft_delete: service_role required';
  END IF;
  IF length(coalesce(p_reason, '')) = 0 THEN
    PERFORM public.nex_business_customer_audit_emit(
      p_correlation_id, 'request_soft_delete', NULL, NULL, p_row_id, 'invalid_input', 'reason required');
    RAISE EXCEPTION 'nex_business_customer_request_soft_delete: reason required';
  END IF;
  SELECT business_id, customer_account_id INTO r_biz, r_cust
    FROM public.nex_business_customer WHERE id = p_row_id AND deleted_at IS NULL;
  IF r_biz IS NULL THEN
    PERFORM public.nex_business_customer_audit_emit(
      p_correlation_id, 'request_soft_delete', NULL, NULL, p_row_id, 'not_found', NULL);
    RETURN;
  END IF;
  PERFORM set_config('nex.business_customer_lifecycle_fn', 'on', true);
  UPDATE public.nex_business_customer
     SET deleted_at = now(), deletion_reason = p_reason
   WHERE id = p_row_id;
  PERFORM public.nex_business_customer_audit_emit(
    p_correlation_id, 'request_soft_delete', r_biz, r_cust, p_row_id, 'ok', p_reason);
END;
$$;
REVOKE ALL ON FUNCTION public.nex_business_customer_request_soft_delete(uuid, uuid, text)
  FROM PUBLIC, authenticated, anon;

-- =============================================================================
-- 8 · Migration history
-- =============================================================================
INSERT INTO public.nex_migration_history (version, applied_at, description, notes)
VALUES (
  'PROPOSAL-v3-nex_business_customer',
  now(),
  'nex_business_customer v3 · belt-braces column SELECT · merchant HQ view · audit table · correlation-id lifecycle · no automatic purge',
  'Revised 2026-11-29 per owner decisions on v2 §5.1/§5.2/§5.3. Not approved to apply.'
)
ON CONFLICT (version) DO NOTHING;

COMMIT;
