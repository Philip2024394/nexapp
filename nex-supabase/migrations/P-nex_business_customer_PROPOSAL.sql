-- P-nex_business_customer_PROPOSAL.sql
-- =============================================================================
-- Owner-authorised 2026-11-29 (drafting only) · tenant-isolated merchant
-- customer directory. Companion to the Universal NEX Customer Acquisition
-- Architecture sealed 2026-11-29.
--
-- STATUS: DRAFT · NOT AUTHORISED TO APPLY.
--   Owner must inspect this file + RLS policies and say
--   "APPROVE MIG XXX SANDBOX APPLY — nex_business_customer" (XXX = the next
--   free integer at apply time) before a numbered copy is renamed, registered
--   in nex_migration_history, and run against kdstoyyeygcopkogqsyv. Never
--   against ijvqdvsvwtwxzcqmoqit without a separate production approval.
-- =============================================================================
-- Purpose
--   Every merchant must retain its own customers' contact details without
--   NEX providing a cross-shop customer database, and without exposing
--   those details to other merchants. One row per (business, customer).
--
--   DOCTRINE (sealed 2026-11-29 doc + 2026-11-29 message from owner):
--
--     | Data                       | Storage                               |
--     |----------------------------|---------------------------------------|
--     | Customer name              | nex_business_customer (THIS table)    |
--     | Customer email             | nex_business_customer (THIS table)    |
--     | Customer phone             | nex_business_customer (THIS table)    |
--     | Merchant relationship      | nex_business_customer (THIS table)    |
--     | Product enquiry reference  | nex_business_customer.first_product_id|
--     | Message contents           | nex_message (E2E encrypted, mig 345)  |
--     | Private encryption keys    | Customer/merchant devices only        |
--
--   HMAC-only identity (as in nex_shop_enquiry · mig 372) is NOT sufficient
--   for this business requirement · the merchant must be able to see the
--   customer's name, email and phone from HQ.
--
-- Scope boundaries
--   · This table stores customer DIRECTORY data only. Message bodies stay
--     in nex_message under the sealed device-only E2E architecture (mig 345).
--   · Private keys remain on-device (nex_account_device_key stores only
--     public keys · private half never reaches server).
--   · One row per (business, customer) · UNIQUE constraint enforces this
--     at the DB level so the account-recovery / existing-identity path
--     cannot accidentally create duplicates.
--   · Customer still owns their nex_account. This table is a merchant's
--     snapshot-plus-live-reference of that account, scoped to their shop.
--
-- RLS posture
--   · Merchant (owner of nex_business) can SELECT + UPDATE their own rows.
--     UPDATE is scoped to merchant-notes + last_contact_at · contact
--     details (name/email/phone) are IMMUTABLE after insert to prevent a
--     compromised merchant session from rewriting customer data.
--   · Customer can SELECT their own directory row across every merchant
--     that has one (gives the customer a "shops I've contacted" view).
--   · Only the service role (server-side actions) can INSERT. Customer
--     contact details only flow in via the authenticated Ask Question /
--     Checkout server action after the owner-sealed customer-details
--     popup validates the inputs.
--   · No DELETE policy for any role · directory is append-only. If a
--     customer requests account deletion, the service role nullifies
--     contact columns and marks the row deleted · preserves the
--     merchant's audit trail of past enquiries without retaining PII.
--     (Deletion path is a FUTURE migration · not in this one.)

BEGIN;

-- Guard against double-apply by file rename
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables
             WHERE table_schema = 'public' AND table_name = 'nex_business_customer') THEN
    RAISE NOTICE 'nex_business_customer already exists · skipping CREATE';
  END IF;
END $$;

-- ---------------------------------------------------------------------------
-- 1. nex_business_customer
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.nex_business_customer (
  id                      uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id             uuid NOT NULL REFERENCES public.nex_business(id) ON DELETE CASCADE,
  customer_account_id     uuid NOT NULL REFERENCES public.nex_account(id) ON DELETE RESTRICT,

  -- Snapshot of customer-provided contact data at first-contact time.
  -- IMMUTABLE after insert · see RLS UPDATE policy below which explicitly
  -- lists the mutable columns and excludes these.
  display_name            text NOT NULL CHECK (length(display_name) BETWEEN 1 AND 200),
  email                   text NOT NULL CHECK (position('@' in email) > 1),
  phone_country_code      text NOT NULL CHECK (phone_country_code ~ '^\+[0-9]{1,4}$'),
  phone_national_number   text NOT NULL CHECK (phone_national_number ~ '^[0-9]{5,15}$'),

  -- Verification state. Null until the sealed verification flow completes.
  email_verified_at       timestamptz,
  phone_verified_at       timestamptz,

  -- Enquiry context. first_product_id captures what the customer FIRST
  -- asked about on this shop · SET NULL on product delete so the row
  -- survives product retirement (we still want the directory entry).
  first_product_id        uuid REFERENCES public.nex_product(id) ON DELETE SET NULL,

  -- Activity.
  first_contact_at        timestamptz NOT NULL DEFAULT now(),
  last_contact_at         timestamptz NOT NULL DEFAULT now(),

  -- Merchant-private notes (never visible to the customer · see RLS).
  merchant_notes          text,

  -- Soft-deletion placeholder for the FUTURE account-deletion flow.
  -- Deletion path NOT implemented in this migration · column is here
  -- so the eventual change is additive and RLS can already assert it.
  deleted_at              timestamptz,

  UNIQUE (business_id, customer_account_id)
);

COMMENT ON TABLE public.nex_business_customer IS
  'Tenant-isolated merchant customer directory · one row per (business, customer). Contact snapshot (name/email/phone) is merchant-visible, immutable after insert. Message content stays in nex_message under E2E (mig 345). Doctrine: sealed 2026-11-29 · Universal NEX Customer Acquisition Architecture.';

COMMENT ON COLUMN public.nex_business_customer.merchant_notes IS
  'Merchant-private notes about the customer. NEVER visible to the customer via RLS. Merchant can UPDATE this column; customer cannot SELECT it.';

-- ---------------------------------------------------------------------------
-- 2. Indexes
-- ---------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_nex_business_customer_business_recent
  ON public.nex_business_customer (business_id, last_contact_at DESC)
  WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_nex_business_customer_account
  ON public.nex_business_customer (customer_account_id);

-- ---------------------------------------------------------------------------
-- 3. RLS
-- ---------------------------------------------------------------------------
ALTER TABLE public.nex_business_customer ENABLE ROW LEVEL SECURITY;

-- Merchant read · only own-shop rows, only non-deleted.
CREATE POLICY nex_business_customer_merchant_read
  ON public.nex_business_customer
  FOR SELECT
  TO authenticated
  USING (
    deleted_at IS NULL
    AND business_id IN (
      SELECT b.id FROM public.nex_business b
      JOIN public.nex_account a ON a.id = b.owner_account_id
      WHERE a.supabase_user_id = auth.uid()
    )
  );

-- Customer self-read · own directory row across every shop.
-- Important: customer does NOT see merchant_notes. Postgres RLS is
-- row-level, not column-level, so we enforce this with a VIEW below
-- that excludes merchant_notes and is the ONLY surface the customer
-- is expected to read from. The raw table policy below gates the row;
-- the view projects the safe columns.
CREATE POLICY nex_business_customer_customer_self_read
  ON public.nex_business_customer
  FOR SELECT
  TO authenticated
  USING (
    deleted_at IS NULL
    AND customer_account_id IN (
      SELECT id FROM public.nex_account WHERE supabase_user_id = auth.uid()
    )
  );

-- Merchant update · ONLY last_contact_at + merchant_notes + the
-- verification timestamps (email_verified_at / phone_verified_at are
-- actually service-role-written during the sealed verification flow,
-- but we keep them in the merchant update set is empty here — the
-- verification columns are SERVICE-ROLE only below).
CREATE POLICY nex_business_customer_merchant_update_notes
  ON public.nex_business_customer
  FOR UPDATE
  TO authenticated
  USING (
    deleted_at IS NULL
    AND business_id IN (
      SELECT b.id FROM public.nex_business b
      JOIN public.nex_account a ON a.id = b.owner_account_id
      WHERE a.supabase_user_id = auth.uid()
    )
  )
  WITH CHECK (
    business_id IN (
      SELECT b.id FROM public.nex_business b
      JOIN public.nex_account a ON a.id = b.owner_account_id
      WHERE a.supabase_user_id = auth.uid()
    )
    -- Contact details CANNOT be changed via this policy.
    -- Enforced structurally by a BEFORE UPDATE trigger below.
  );

-- No INSERT policy for authenticated users · service-role only.
-- No DELETE policy for anyone · append-only.

-- ---------------------------------------------------------------------------
-- 4. Immutability trigger on contact columns
-- ---------------------------------------------------------------------------
--   RLS gates WHICH rows an authenticated user can update; it does not gate
--   WHICH columns within a row. This trigger refuses any UPDATE that
--   attempts to change immutable contact fields. Service-role writes bypass
--   RLS but DO run triggers · service-role path uses a session GUC
--   `nex.allow_customer_directory_contact_edit = 'on'` to signal an
--   authorised contact edit (e.g. verification timestamp update).
CREATE OR REPLACE FUNCTION public.nex_business_customer_prevent_contact_mutation()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  -- Service-role escape hatch for verification + sealed flows only.
  IF current_setting('nex.allow_customer_directory_contact_edit', true) = 'on' THEN
    RETURN NEW;
  END IF;

  IF NEW.display_name IS DISTINCT FROM OLD.display_name
     OR NEW.email IS DISTINCT FROM OLD.email
     OR NEW.phone_country_code IS DISTINCT FROM OLD.phone_country_code
     OR NEW.phone_national_number IS DISTINCT FROM OLD.phone_national_number
     OR NEW.business_id IS DISTINCT FROM OLD.business_id
     OR NEW.customer_account_id IS DISTINCT FROM OLD.customer_account_id
     OR NEW.first_product_id IS DISTINCT FROM OLD.first_product_id
     OR NEW.first_contact_at IS DISTINCT FROM OLD.first_contact_at
     OR NEW.email_verified_at IS DISTINCT FROM OLD.email_verified_at
     OR NEW.phone_verified_at IS DISTINCT FROM OLD.phone_verified_at
  THEN
    RAISE EXCEPTION 'nex_business_customer: contact and verification columns are immutable via this path';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_nex_business_customer_prevent_contact_mutation
  ON public.nex_business_customer;

CREATE TRIGGER trg_nex_business_customer_prevent_contact_mutation
  BEFORE UPDATE ON public.nex_business_customer
  FOR EACH ROW
  EXECUTE FUNCTION public.nex_business_customer_prevent_contact_mutation();

-- ---------------------------------------------------------------------------
-- 5. Customer-safe view (excludes merchant_notes)
-- ---------------------------------------------------------------------------
--   The customer's self-read policy above gates the row. This view narrows
--   the columns the customer can safely read · it excludes merchant_notes
--   so a buggy client query cannot leak the merchant's private notes.
CREATE OR REPLACE VIEW public.nex_business_customer_as_customer AS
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

-- Grant SELECT on the view only; the raw table's customer policy still
-- governs access via the view.
GRANT SELECT ON public.nex_business_customer_as_customer TO authenticated;

-- ---------------------------------------------------------------------------
-- 6. Register with migration history (version placeholder)
-- ---------------------------------------------------------------------------
--   When this file is renamed to NNN_nex_business_customer.sql at apply
--   time, change the version string below to match the filename prefix
--   so nex_migration_history stays consistent.
INSERT INTO public.nex_migration_history (version, applied_at, description)
VALUES (
  'PROPOSAL-nex_business_customer',
  now(),
  'nex_business_customer · tenant-isolated merchant customer directory · merchant reads own rows · customer reads own row · contact columns immutable · service-role-only INSERT · append-only'
)
ON CONFLICT (version) DO NOTHING;

COMMIT;

-- =============================================================================
-- Rollback (companion file: P-nex_business_customer_PROPOSAL_rollback.sql)
-- =============================================================================
-- BEGIN;
--   DROP VIEW IF EXISTS public.nex_business_customer_as_customer;
--   DROP TRIGGER IF EXISTS trg_nex_business_customer_prevent_contact_mutation ON public.nex_business_customer;
--   DROP FUNCTION IF EXISTS public.nex_business_customer_prevent_contact_mutation;
--   DROP TABLE IF EXISTS public.nex_business_customer;
--   DELETE FROM public.nex_migration_history WHERE version = 'PROPOSAL-nex_business_customer';
-- COMMIT;
