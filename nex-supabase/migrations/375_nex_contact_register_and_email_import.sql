-- ============================================================================
-- NEX-native Migration 375 · Contact register + research provenance
--                          + email import history
-- Owner-authorised 2026-12-05 · sandbox kdstoyyeygcopkogqsyv ONLY
-- Revised 2026-12-05 to split per-sighting provenance off the canonical row.
-- ============================================================================
--
-- Purpose
-- -------
-- First datasets land under the new CLAUDE.md § 8 sandbox clause
-- (2026-12-05): the 1,267-address international scaffolding research
-- register and the 8,602-address UK scaffolders register. The existing
-- nex_email_subscriber table (migration 036) is a per-list membership
-- record only · it has no columns for country, jurisdiction, lawful
-- basis, marketing eligibility, suppression, or research provenance.
-- Marketing dispatch cannot flip from BLOCKED to allowed until those
-- fields exist on a canonical contact row with a per-jurisdiction
-- compliance stance.
--
-- This migration adds three tables + one optional link column:
--
--   1. nex_contact_register
--      CANONICAL, deduplicated contact row. One row per unique
--      lowercase email across every research source. Carries country,
--      jurisdiction, compliance stance, marketing eligibility (default
--      NOT ELIGIBLE PENDING REVIEW), and suppression state. Aggregate
--      "seen-at" range + "seen_count" summarise how many times this
--      email has turned up across all research passes. No denormalised
--      per-sighting fields (source_url / evidence_snippet / source_type)
--      · those live in the provenance table below so every rediscovery
--      is preserved.
--
--   2. nex_contact_research_source
--      PER-SIGHTING provenance. Zero-to-many rows per canonical
--      contact. Each row records one discovery of the email in one
--      research pass: source_url, evidence_snippet, source_type,
--      collection_date, research_jurisdiction, industry category at
--      source, compliance/consent capture at source, optional link to
--      the import run that brought the sighting in. When the same
--      email is re-discovered in a later campaign, a NEW row is
--      inserted here · the canonical nex_contact_register row is
--      unchanged except for its seen-range + seen_count. Owner
--      directive 2026-12-05: "preserve all three research sources"
--      when the same email reappears.
--
--   3. nex_email_import
--      IMPORT HISTORY. One row per import run · rows_submitted /
--      inserted / updated / skipped_duplicate / skipped_invalid /
--      suppressed counts · source label + file + operator + status.
--      Lets HQ render an auditable import history. Linked FROM
--      nex_contact_research_source.import_id so a sighting can be
--      traced back to the exact batch that recorded it.
--
--   4. nex_email_subscriber.contact_register_id (nullable FK)
--      Optional link from a list subscriber row back to the canonical
--      contact. Lets HQ re-associate a list membership with register
--      metadata (jurisdiction / compliance / suppression) without
--      duplicating the data.
--
-- Doctrine
-- --------
-- · Marketing dispatch stays BLOCKED by default. Every imported row
--   lands with marketing_eligibility = 'not_eligible_pending_review'
--   per owner directive 2026-12-05 "no automatic marketing-consent
--   classification". Promoting a row to 'eligible' is a separate
--   admin action that must record a lawful basis and evidence.
-- · Suppression is HARD · a row with marketing_eligibility='suppressed'
--   MUST never receive outbound mail. Honouring unsubscribe + bounce
--   is the only lawful posture.
-- · Research provenance is NEVER overwritten. A rediscovery creates a
--   new nex_contact_research_source row and bumps last_seen_at +
--   seen_count on the canonical contact. If a later research pass
--   disagrees with an earlier one (e.g. different jurisdiction
--   classification), both rows are retained · operator decides.
-- · No RLS policies are seeded here (same posture as migrations
--   036-038 · RLS is enabled, policies come in a follow-up slice
--   gated on HQ identity rules).
-- · No GRANT / REVOKE. No seeded data. Idempotent on repeat apply
--   via IF NOT EXISTS.
--
-- Target & gates
-- --------------
-- · Target Supabase project (sandbox): kdstoyyeygcopkogqsyv
-- · Production project ijvqdvsvwtwxzcqmoqit is SEALED per CLAUDE.md
--   § 8.a and Rule 7 · not touched by this migration.
-- · Credential-handling doctrine 2026-12-03 in force · operator MUST
--   verify connection-string hostname before apply (new URL(...) →
--   project-ref encodes 'kdstoyyeygcopkogqsyv' or STOP).
-- · No prod deploy. No live Stripe/PayPal. No GitHub repo settings
--   change. No DNS / billing / env-var change.
--
-- Creation order (FK dependencies)
-- --------------------------------
--   1. nex_contact_register          (no deps)
--   2. nex_email_import              (no deps)
--   3. nex_contact_research_source   (FKs → nex_contact_register, nex_email_import)
--   4. ALTER nex_email_subscriber    (FK → nex_contact_register)
--
-- Rollback
-- --------
--   BEGIN;
--     DELETE FROM nex_migration_history WHERE version = '375';
--     ALTER TABLE nex_email_subscriber DROP COLUMN IF EXISTS contact_register_id;
--     DROP TABLE IF EXISTS nex_contact_research_source;
--     DROP TABLE IF EXISTS nex_email_import;
--     DROP TABLE IF EXISTS nex_contact_register;
--   COMMIT;
--
-- Note: dropping nex_contact_register does NOT cascade-delete
-- subscriber rows. The subscriber FK uses ON DELETE SET NULL. The
-- provenance FK uses ON DELETE CASCADE (provenance is meaningless
-- without its contact) · so rollback order above is safe.
-- ============================================================================

BEGIN;

-- ---------------------------------------------------------------------------
-- 1 · nex_contact_register · canonical contact row
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS nex_contact_register (
  id                              uuid        PRIMARY KEY DEFAULT gen_random_uuid(),

  -- Identity
  email                           text        NOT NULL,

  -- Geography + jurisdiction (compliance-relevant)
  country                         text,
  country_normalised              text,       -- lower-cased for grouping; app-side populated
  jurisdiction                    text,       -- ISO alpha-2 preferred: GB, US, DE, FR, IE, NL, ...
  region                          text,

  -- Business association (research-captured; not a FK)
  company_name                    text,
  website                         text,

  -- Classification (aggregate · most-recent sighting wins when conflict)
  contact_type                    text,       -- corporate_general / corporate_role / named_individual / info_address / ...
  industry_category               text,       -- scaffolding / ppe_workwear / tool_belts / ...
  email_type                      text,       -- corporate / role / personal / generic

  -- Compliance stance (aggregate over all sightings)
  jurisdiction_compliance_regime  text,       -- gdpr_uk_pecr / gdpr_eu / can_spam_us / casl_ca / spam_act_au / ...
  marketing_compliance_status     text        NOT NULL DEFAULT 'consent_required',
  consent_or_permission_evidence  text,
  lawful_basis                    text,       -- legitimate_interest_b2b / consent / contract / legal_obligation / vital_interests / public_task
  verification_status             text,

  -- Marketing eligibility (the HARD GATE for any outbound send)
  marketing_eligibility           text        NOT NULL DEFAULT 'not_eligible_pending_review',
  eligibility_reviewed_at         timestamptz,
  eligibility_reviewed_by         text,
  eligibility_notes               text,

  -- Suppression (unsubscribe / bounce / complaint / manual)
  suppressed_at                   timestamptz,
  suppression_reason              text,       -- unsubscribed / hard_bounce / soft_bounce_repeated / complaint / manual_block / ...
  suppressed_by                   text,

  -- Research dedupe traceability aggregate (string summary across sightings)
  duplicate_group                 text,

  -- Seen-at range + count (bumped on every rediscovery)
  first_seen_at                   date        NOT NULL DEFAULT (now() AT TIME ZONE 'utc')::date,
  last_seen_at                    date        NOT NULL DEFAULT (now() AT TIME ZONE 'utc')::date,
  seen_count                      integer     NOT NULL DEFAULT 1,

  -- Unsubscribe plumbing (so we can honour a link once dispatch opens)
  unsubscribe_token               text,

  -- Housekeeping
  notes                           text,
  created_at                      timestamptz NOT NULL DEFAULT now(),
  updated_at                      timestamptz NOT NULL DEFAULT now(),

  -- Shape + length checks (mirror migration 036 CHECK)
  CONSTRAINT nex_contact_register_email_shape CHECK (
    email ~* '^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$'
    AND char_length(email) BETWEEN 3 AND 320
  ),
  CONSTRAINT nex_contact_register_jurisdiction_length CHECK (
    jurisdiction IS NULL OR char_length(jurisdiction) BETWEEN 2 AND 8
  ),
  CONSTRAINT nex_contact_register_notes_length CHECK (
    notes IS NULL OR char_length(notes) <= 2000
  ),
  CONSTRAINT nex_contact_register_token_length CHECK (
    unsubscribe_token IS NULL OR char_length(unsubscribe_token) = 32
  ),
  CONSTRAINT nex_contact_register_seen_count_positive CHECK (seen_count >= 1),
  CONSTRAINT nex_contact_register_seen_range_ordered CHECK (first_seen_at <= last_seen_at),
  CONSTRAINT nex_contact_register_compliance_status_known CHECK (
    marketing_compliance_status IN (
      'consent_required',
      'potentially_permissible_b2b_review_required',
      'documented_consent',
      'uncertain',
      'suppressed'
    )
  ),
  CONSTRAINT nex_contact_register_marketing_eligibility_known CHECK (
    marketing_eligibility IN (
      'not_eligible_pending_review',
      'eligible',
      'suppressed',
      'bounced',
      'unsubscribed'
    )
  ),
  CONSTRAINT nex_contact_register_suppression_consistency CHECK (
    (suppressed_at IS NULL AND marketing_eligibility NOT IN ('suppressed','unsubscribed','bounced'))
    OR
    (suppressed_at IS NOT NULL AND marketing_eligibility IN ('suppressed','unsubscribed','bounced'))
  )
);

COMMENT ON TABLE nex_contact_register IS
  'Canonical contact register · one row per unique lowercase email across every research source · aggregate compliance + marketing eligibility + suppression state · marketing dispatch BLOCKED by default (not_eligible_pending_review) per owner directive 2026-12-05 · per-sighting provenance lives in nex_contact_research_source, NOT on this table.';

COMMENT ON COLUMN nex_contact_register.marketing_eligibility IS
  'HARD GATE for any outbound send. Default not_eligible_pending_review. Only owner-approved review may flip to eligible AND only with a recorded lawful_basis + evidence.';

COMMENT ON COLUMN nex_contact_register.lawful_basis IS
  'Lawful basis under the applicable regime (GDPR Article 6, UK PECR, CAN-SPAM, CASL, Spam Act, LGPD, etc.). Null until a human has reviewed the row.';

COMMENT ON COLUMN nex_contact_register.first_seen_at IS
  'Earliest collection_date observed across all nex_contact_research_source rows for this contact. Bumped only on INSERT of the first sighting.';

COMMENT ON COLUMN nex_contact_register.last_seen_at IS
  'Latest collection_date observed across all nex_contact_research_source rows for this contact. Updated by the import pipeline when a rediscovery is recorded.';

COMMENT ON COLUMN nex_contact_register.seen_count IS
  'Count of nex_contact_research_source rows for this contact · incremented on every rediscovery · NEVER a source_url or evidence_snippet summary (those are in the child table).';

-- Case-insensitive uniqueness (one canonical row per address)
CREATE UNIQUE INDEX IF NOT EXISTS idx_nex_contact_register_email_unique
  ON nex_contact_register (lower(email));

-- Partial unique on unsubscribe token when set
CREATE UNIQUE INDEX IF NOT EXISTS idx_nex_contact_register_unsubscribe_token
  ON nex_contact_register (unsubscribe_token)
  WHERE unsubscribe_token IS NOT NULL;

-- Query indexes
CREATE INDEX IF NOT EXISTS idx_nex_contact_register_jurisdiction
  ON nex_contact_register (jurisdiction) WHERE jurisdiction IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_nex_contact_register_country_normalised
  ON nex_contact_register (country_normalised) WHERE country_normalised IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_nex_contact_register_marketing_eligibility
  ON nex_contact_register (marketing_eligibility);
CREATE INDEX IF NOT EXISTS idx_nex_contact_register_industry_category
  ON nex_contact_register (industry_category) WHERE industry_category IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_nex_contact_register_last_seen
  ON nex_contact_register (last_seen_at DESC);
CREATE INDEX IF NOT EXISTS idx_nex_contact_register_suppressed
  ON nex_contact_register (suppressed_at DESC) WHERE suppressed_at IS NOT NULL;

-- Touch trigger
DROP TRIGGER IF EXISTS nex_contact_register_touch ON nex_contact_register;
CREATE TRIGGER nex_contact_register_touch
  BEFORE UPDATE ON nex_contact_register
  FOR EACH ROW EXECUTE FUNCTION nex_touch_updated_at();

ALTER TABLE nex_contact_register ENABLE ROW LEVEL SECURITY;

-- ---------------------------------------------------------------------------
-- 2 · nex_email_import · import history
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS nex_email_import (
  id                      uuid        PRIMARY KEY DEFAULT gen_random_uuid(),

  -- When + what
  started_at              timestamptz NOT NULL DEFAULT now(),
  completed_at            timestamptz,
  source_label            text        NOT NULL,       -- e.g. 'international-scaffolding-2026-12-05'
  source_file             text,                        -- original CSV path or fileName
  source_description      text,

  -- Counts
  rows_submitted          integer     NOT NULL,
  rows_inserted           integer     NOT NULL DEFAULT 0,  -- new canonical register rows created
  rows_updated            integer     NOT NULL DEFAULT 0,  -- existing register rows refreshed (new sighting)
  rows_skipped_duplicate  integer     NOT NULL DEFAULT 0,  -- within-batch duplicates collapsed
  rows_skipped_invalid    integer     NOT NULL DEFAULT 0,  -- shape-invalid / rejected
  rows_suppressed_hit     integer     NOT NULL DEFAULT 0,  -- matched an already-suppressed canonical row

  -- Outcome
  status                  text        NOT NULL DEFAULT 'running',
  error_message           text,

  -- Audit
  imported_by             text,
  notes                   text,
  created_at              timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT nex_email_import_status_known CHECK (
    status IN ('running', 'completed', 'failed', 'partial')
  ),
  CONSTRAINT nex_email_import_source_label_length CHECK (
    char_length(source_label) BETWEEN 1 AND 200
  ),
  CONSTRAINT nex_email_import_counts_nonneg CHECK (
    rows_submitted >= 0
    AND rows_inserted >= 0
    AND rows_updated >= 0
    AND rows_skipped_duplicate >= 0
    AND rows_skipped_invalid >= 0
    AND rows_suppressed_hit >= 0
  ),
  CONSTRAINT nex_email_import_error_length CHECK (
    error_message IS NULL OR char_length(error_message) <= 2000
  ),
  CONSTRAINT nex_email_import_notes_length CHECK (
    notes IS NULL OR char_length(notes) <= 2000
  )
);

COMMENT ON TABLE nex_email_import IS
  'Import history · one row per import run · counts + status + operator · lets HQ render auditable import history · linked FROM nex_contact_research_source.import_id so every sighting is traceable to its batch.';

CREATE INDEX IF NOT EXISTS idx_nex_email_import_started
  ON nex_email_import (started_at DESC);
CREATE INDEX IF NOT EXISTS idx_nex_email_import_status
  ON nex_email_import (status, started_at DESC);
CREATE INDEX IF NOT EXISTS idx_nex_email_import_source_label
  ON nex_email_import (source_label, started_at DESC);

ALTER TABLE nex_email_import ENABLE ROW LEVEL SECURITY;

-- ---------------------------------------------------------------------------
-- 3 · nex_contact_research_source · per-sighting provenance
-- ---------------------------------------------------------------------------
-- Zero-to-many rows per canonical contact. Preserves every research
-- pass that ever discovered this email. Rediscoveries NEVER overwrite
-- an earlier row · they append.

CREATE TABLE IF NOT EXISTS nex_contact_research_source (
  id                              uuid        PRIMARY KEY DEFAULT gen_random_uuid(),

  -- The canonical contact this sighting belongs to
  contact_register_id             uuid        NOT NULL
                                              REFERENCES nex_contact_register(id) ON DELETE CASCADE,

  -- Which batch brought this sighting in (nullable so retroactive
  -- provenance for pre-pipeline data can be recorded)
  import_id                       uuid        REFERENCES nex_email_import(id) ON DELETE SET NULL,
  source_label                    text        NOT NULL,       -- mirrors nex_email_import.source_label when import_id is set
  source_file                     text,                        -- the CSV path / fileName that carried the sighting

  -- The sighting itself (preserved verbatim from the research CSV)
  source_url                      text,
  source_type                     text,       -- directory / trade_body / company_site / government / association / ...
  evidence_snippet                text,
  collection_date                 date        NOT NULL,

  -- Per-sighting classification (preserved · may differ from the
  -- aggregate on nex_contact_register if a later pass re-classified)
  research_jurisdiction           text,
  industry_category_at_source     text,
  contact_type_at_source          text,
  marketing_compliance_status_at_source text,
  consent_or_permission_evidence_at_source text,

  -- Provenance notes
  research_notes                  text,

  -- Housekeeping
  created_at                      timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT nex_contact_research_source_label_length CHECK (
    char_length(source_label) BETWEEN 1 AND 200
  ),
  CONSTRAINT nex_contact_research_source_url_length CHECK (
    source_url IS NULL OR char_length(source_url) <= 2048
  ),
  CONSTRAINT nex_contact_research_source_evidence_length CHECK (
    evidence_snippet IS NULL OR char_length(evidence_snippet) <= 2000
  ),
  CONSTRAINT nex_contact_research_source_notes_length CHECK (
    research_notes IS NULL OR char_length(research_notes) <= 2000
  ),
  CONSTRAINT nex_contact_research_source_jurisdiction_length CHECK (
    research_jurisdiction IS NULL OR char_length(research_jurisdiction) BETWEEN 2 AND 8
  ),
  CONSTRAINT nex_contact_research_source_compliance_at_source_known CHECK (
    marketing_compliance_status_at_source IS NULL OR marketing_compliance_status_at_source IN (
      'consent_required',
      'potentially_permissible_b2b_review_required',
      'documented_consent',
      'uncertain',
      'suppressed'
    )
  )
);

COMMENT ON TABLE nex_contact_research_source IS
  'Per-sighting research provenance · zero-to-many rows per canonical contact · preserves every research pass that discovered this email · rediscoveries APPEND rows, they NEVER overwrite · owner directive 2026-12-05 "preserve all three research sources".';

COMMENT ON COLUMN nex_contact_research_source.import_id IS
  'Optional link to the nex_email_import batch that brought this sighting in · nullable so retroactive provenance can be recorded for sightings that predate the import pipeline.';

-- Idempotency: the same (contact, source_label, source_url) tuple
-- must not be duplicated. The import pipeline relies on this to
-- re-run safely without creating phantom sightings. COALESCE handles
-- rows where source_url is unknown (small number of research rows
-- carry a landing URL rather than a direct source URL).
CREATE UNIQUE INDEX IF NOT EXISTS idx_nex_contact_research_source_unique_tuple
  ON nex_contact_research_source (contact_register_id, source_label, COALESCE(source_url, ''));

-- Query indexes
CREATE INDEX IF NOT EXISTS idx_nex_contact_research_source_contact
  ON nex_contact_research_source (contact_register_id, collection_date DESC);
CREATE INDEX IF NOT EXISTS idx_nex_contact_research_source_import
  ON nex_contact_research_source (import_id) WHERE import_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_nex_contact_research_source_label
  ON nex_contact_research_source (source_label, collection_date DESC);
CREATE INDEX IF NOT EXISTS idx_nex_contact_research_source_source_type
  ON nex_contact_research_source (source_type) WHERE source_type IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_nex_contact_research_source_jurisdiction
  ON nex_contact_research_source (research_jurisdiction) WHERE research_jurisdiction IS NOT NULL;

ALTER TABLE nex_contact_research_source ENABLE ROW LEVEL SECURITY;

-- ---------------------------------------------------------------------------
-- 4 · Optional link from nex_email_subscriber to nex_contact_register
-- ---------------------------------------------------------------------------

ALTER TABLE nex_email_subscriber
  ADD COLUMN IF NOT EXISTS contact_register_id uuid
    REFERENCES nex_contact_register(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_nex_email_subscriber_contact_register
  ON nex_email_subscriber (contact_register_id)
  WHERE contact_register_id IS NOT NULL;

COMMENT ON COLUMN nex_email_subscriber.contact_register_id IS
  'Optional link to canonical contact row · lets HQ attach register-level compliance metadata (jurisdiction, marketing_eligibility, suppression) to a list membership without duplication · ON DELETE SET NULL to preserve list integrity if the canonical row is purged.';

-- ---------------------------------------------------------------------------
-- Migration history
-- ---------------------------------------------------------------------------

INSERT INTO nex_migration_history (version, description, notes)
  VALUES (
    '375',
    'Contact register + research provenance + email import history · supports 1,267 international + 8,602 UK scaffolding research registers · rediscoveries append sightings, never overwrite',
    'Sandbox-only apply authorised 2026-12-05 per CLAUDE.md § 8.b. Prod remains sealed. Marketing dispatch blocked by default · every imported row lands as not_eligible_pending_review.'
  )
  ON CONFLICT (version) DO NOTHING;

COMMIT;
