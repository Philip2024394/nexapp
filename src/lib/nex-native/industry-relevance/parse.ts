// src/lib/nex-native/industry-relevance/parse.ts
//
// Parse + scrub helpers for the admin-only industry-relevance blob
// stored at `nex_product.spec.__industry_relevance`. Companion to
// landed-cost/parse.ts and competitor-research/parse.ts — same
// defensive narrowing pattern.
//
// Design rules (rulebook Part 18):
//   · Invalid / absent blob → `EMPTY_INDUSTRY_RELEVANCE` which carries
//     status `UNVERIFIED` (the ambiguous-use default per §18.4) — never
//     auto-promote to `QUALIFIED`.
//   · Unknown status strings → `UNVERIFIED` (same rationale).
//   · All string fields trimmed + length-capped for defensive parsing.
//   · The scrubber is clone-and-omit; it NEVER mutates the input.

import {
  ALL_INDUSTRY_RELEVANCE_STATUSES,
  EMPTY_INDUSTRY_RELEVANCE,
  EMPTY_INDUSTRY_RELEVANCE_EVIDENCE,
  INDUSTRY_RELEVANCE_SPEC_KEY,
  INDUSTRY_RELEVANCE_STATUS,
  type IndustryRelevanceEvidence,
  type IndustryRelevanceRecord,
  type IndustryRelevanceStatus,
} from "./types";

function narrowString(raw: unknown, max = 2048): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (trimmed.length === 0 || trimmed.length > max) return null;
  return trimmed;
}

function narrowStatus(raw: unknown): IndustryRelevanceStatus {
  if (typeof raw !== "string") return INDUSTRY_RELEVANCE_STATUS.UNVERIFIED;
  const found = ALL_INDUSTRY_RELEVANCE_STATUSES.find((s) => s === raw);
  return found ?? INDUSTRY_RELEVANCE_STATUS.UNVERIFIED;
}

function parseEvidence(raw: unknown): IndustryRelevanceEvidence {
  if (raw === null || typeof raw !== "object") {
    return EMPTY_INDUSTRY_RELEVANCE_EVIDENCE;
  }
  const e = raw as Record<string, unknown>;
  return {
    productName: narrowString(e.product_name, 512),
    intendedProfessionalUser: narrowString(e.intended_professional_user, 512),
    tradeOrWorksiteApplication: narrowString(
      e.trade_or_worksite_application,
      1024,
    ),
    workingEnvironmentUtility: narrowString(e.working_environment_utility, 2048),
    constructionMaterialSpec: narrowString(e.construction_material_spec, 2048),
    supplierListingUrl: narrowString(e.supplier_listing_url, 2048),
    relevanceEvidence: narrowString(e.relevance_evidence, 2048),
  };
}

/**
 * Parse a raw spec object into a safe `IndustryRelevanceRecord`.
 * Returns `EMPTY_INDUSTRY_RELEVANCE` (status `UNVERIFIED`) for any
 * invalid / absent input. Unknown statuses downgrade to `UNVERIFIED`
 * — never auto-promote.
 */
export function parseIndustryRelevance(
  spec: unknown,
): IndustryRelevanceRecord {
  if (spec === null || typeof spec !== "object") {
    return EMPTY_INDUSTRY_RELEVANCE;
  }
  const specObj = spec as Record<string, unknown>;
  const blob = specObj[INDUSTRY_RELEVANCE_SPEC_KEY];
  if (blob === null || typeof blob !== "object") {
    return EMPTY_INDUSTRY_RELEVANCE;
  }
  const b = blob as Record<string, unknown>;

  return {
    status: narrowStatus(b.status),
    evidence: parseEvidence(b.evidence),
    decidedAt: narrowString(b.decided_at, 64),
    decidedByAccountId: narrowString(b.decided_by_account_id, 64),
    notes: narrowString(b.notes, 2048),
  };
}

/**
 * True when ANY industry-relevance evidence field has recorded data.
 * Used by the HQ card to decide whether to show the "evidence present"
 * indicator vs the plain "UNVERIFIED" chip.
 */
export function hasIndustryRelevanceEvidence(
  record: IndustryRelevanceRecord,
): boolean {
  const e = record.evidence;
  return (
    e.productName !== null ||
    e.intendedProfessionalUser !== null ||
    e.tradeOrWorksiteApplication !== null ||
    e.workingEnvironmentUtility !== null ||
    e.constructionMaterialSpec !== null ||
    e.supplierListingUrl !== null ||
    e.relevanceEvidence !== null
  );
}

/**
 * True when ALL 7 mandatory evidence fields per §18.5 are present.
 * The server action enforces this before accepting a `QUALIFIED`
 * decision — the gate must not promote a product with incomplete
 * evidence to `QUALIFIED`.
 */
export function hasAllSevenEvidenceFields(
  record: IndustryRelevanceRecord,
): boolean {
  const e = record.evidence;
  return (
    e.productName !== null &&
    e.intendedProfessionalUser !== null &&
    e.tradeOrWorksiteApplication !== null &&
    e.workingEnvironmentUtility !== null &&
    e.constructionMaterialSpec !== null &&
    e.supplierListingUrl !== null &&
    e.relevanceEvidence !== null
  );
}

/**
 * Strip the admin-only industry-relevance subkey before a spec object
 * crosses to a public surface. Narrow — only removes
 * `__industry_relevance`. Clone-and-omit; input is not mutated.
 */
export function scrubIndustryRelevanceFromSpec(
  spec: Record<string, unknown> | null | undefined,
): Record<string, unknown> | null {
  if (spec === null || spec === undefined) return null;
  if (typeof spec !== "object") return null;
  if (!(INDUSTRY_RELEVANCE_SPEC_KEY in spec)) return spec;
  const clone: Record<string, unknown> = {};
  for (const key of Object.keys(spec)) {
    if (key === INDUSTRY_RELEVANCE_SPEC_KEY) continue;
    clone[key] = spec[key];
  }
  return clone;
}
