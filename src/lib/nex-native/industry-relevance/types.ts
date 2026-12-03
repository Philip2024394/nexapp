// src/lib/nex-native/industry-relevance/types.ts
//
// Owner-sealed 2026-12-03 · X-Rated Master Rulebook Part 18 · Industry
// Relevance Gate. X-Rated is a specialist working-industry / trade-
// products retailer; every candidate must pass a 7-field relevance test
// before supplier verification, sampling, commercial scoring, listing
// approval or Universal Multi-Buy Pricing may advance.
//
// Storage shape: nex_product.spec.__industry_relevance (JSONB subkey,
// admin-only, stripped at the public boundary by
// `scrubIndustryRelevanceFromSpec`).
//
// Design rules (rulebook Part 18):
//   · Membership in the approved category guide A–L is NECESSARY but
//     NOT SUFFICIENT — a dedicated relevance decision is required.
//   · Ambiguous-use products (owner's canonical example: microfibre
//     cloth) default to `UNVERIFIED` — never auto-accept.
//   · Automatic rejects (kitchen cloths, household decor, fashion,
//     toys) must be captured as `REJECTED` with evidence.
//   · 7 mandatory fields: product name · intended professional user ·
//     specific trade / worksite application · why useful · relevant
//     construction / material / technical spec · direct supplier listing
//     URL · industry relevance evidence.
//   · Four approved marketplaces only: Shopee Mall ID · Tokopedia ·
//     Amazon UK · eBay UK. `evidenceUrl` must reference one of these
//     or an owner-authorised source.
//   · This gate is REPORT-ONLY for existing catalogue audits · it must
//     never silently delete a live listing or mutate `price_pence`.
//
// Pure types + constants · no imports · safe in every runtime.

export const INDUSTRY_RELEVANCE_SPEC_KEY = "__industry_relevance" as const;

/**
 * Owner-sealed display statuses. `UNVERIFIED` is the ambiguous-use
 * default; `PENDING` is a mid-research state (fields incomplete);
 * `QUALIFIED` is the only state that unblocks supplier verification,
 * sampling, commercial scoring, listing approval and Universal Multi-
 * Buy Pricing; `REJECTED` is terminal and does not advance.
 */
export const INDUSTRY_RELEVANCE_STATUS = {
  QUALIFIED: "QUALIFIED",
  PENDING: "PENDING",
  UNVERIFIED: "UNVERIFIED",
  REJECTED: "REJECTED",
} as const;

export type IndustryRelevanceStatus =
  (typeof INDUSTRY_RELEVANCE_STATUS)[keyof typeof INDUSTRY_RELEVANCE_STATUS];

export const ALL_INDUSTRY_RELEVANCE_STATUSES: readonly IndustryRelevanceStatus[] =
  [
    INDUSTRY_RELEVANCE_STATUS.QUALIFIED,
    INDUSTRY_RELEVANCE_STATUS.PENDING,
    INDUSTRY_RELEVANCE_STATUS.UNVERIFIED,
    INDUSTRY_RELEVANCE_STATUS.REJECTED,
  ];

/**
 * The 7 mandatory evidence fields per Master Rulebook Part 18 §18.5.
 * All strings are nullable so a partially-captured assessment can be
 * persisted and visibly reported as `PENDING` without silently
 * promoting to `QUALIFIED`.
 */
export interface IndustryRelevanceEvidence {
  /** 18.5.1 Product name (free-text as recorded by admin). */
  readonly productName: string | null;
  /** 18.5.2 Intended professional user (scaffolder, electrician, …). */
  readonly intendedProfessionalUser: string | null;
  /** 18.5.3 Specific trade or worksite application. */
  readonly tradeOrWorksiteApplication: string | null;
  /** 18.5.4 Why this product is useful in that working environment. */
  readonly workingEnvironmentUtility: string | null;
  /** 18.5.5 Relevant construction / material / technical specification. */
  readonly constructionMaterialSpec: string | null;
  /** 18.5.6 Direct individual supplier listing URL (not a search URL). */
  readonly supplierListingUrl: string | null;
  /** 18.5.7 Industry relevance evidence (short justification paragraph). */
  readonly relevanceEvidence: string | null;
}

/**
 * Parsed, type-safe industry-relevance record. The storage blob (below)
 * uses snake_case to match the JSONB storage convention; this record is
 * camelCase for TS code.
 */
export interface IndustryRelevanceRecord {
  readonly status: IndustryRelevanceStatus;
  readonly evidence: IndustryRelevanceEvidence;
  /** ISO timestamp of the last decision set by an HQ admin. */
  readonly decidedAt: string | null;
  /** Account id of the HQ admin who set the decision. */
  readonly decidedByAccountId: string | null;
  /** Optional admin-facing note / rejection reason (≤ 2048 chars). */
  readonly notes: string | null;
}

/** JSONB storage shape · snake_case to match the rest of spec.__*. */
export interface IndustryRelevanceBlob {
  readonly status?: string;
  readonly evidence?: {
    readonly product_name?: string;
    readonly intended_professional_user?: string;
    readonly trade_or_worksite_application?: string;
    readonly working_environment_utility?: string;
    readonly construction_material_spec?: string;
    readonly supplier_listing_url?: string;
    readonly relevance_evidence?: string;
  };
  readonly decided_at?: string;
  readonly decided_by_account_id?: string;
  readonly notes?: string;
}

export const EMPTY_INDUSTRY_RELEVANCE_EVIDENCE: IndustryRelevanceEvidence = {
  productName: null,
  intendedProfessionalUser: null,
  tradeOrWorksiteApplication: null,
  workingEnvironmentUtility: null,
  constructionMaterialSpec: null,
  supplierListingUrl: null,
  relevanceEvidence: null,
};

/**
 * Default when a product has never been assessed. Status is
 * `UNVERIFIED` · the ambiguous-use default per §18.4. A product in
 * this state MUST NOT have multi-buy tiers computed or receive
 * COMMERCIALLY_APPROVED / LISTING_APPROVED / PUBLISHED progression.
 */
export const EMPTY_INDUSTRY_RELEVANCE: IndustryRelevanceRecord = {
  status: INDUSTRY_RELEVANCE_STATUS.UNVERIFIED,
  evidence: EMPTY_INDUSTRY_RELEVANCE_EVIDENCE,
  decidedAt: null,
  decidedByAccountId: null,
  notes: null,
};

/**
 * Human-readable display labels. Keep separate from the raw status
 * value so copy can be tuned without touching persistence.
 */
export const INDUSTRY_RELEVANCE_LABEL: Readonly<
  Record<IndustryRelevanceStatus, string>
> = {
  QUALIFIED: "INDUSTRY RELEVANCE QUALIFIED",
  PENDING: "INDUSTRY RELEVANCE PENDING",
  UNVERIFIED: "INDUSTRY RELEVANCE UNVERIFIED",
  REJECTED: "INDUSTRY RELEVANCE REJECTED",
};

/**
 * Downstream gate predicate · Universal Multi-Buy Pricing doctrine,
 * supplier sampling, commercial scoring, listing approval and
 * publication must ALL check this. QUALIFIED is the single YES; every
 * other status blocks advancement.
 */
export function isIndustryRelevanceQualified(
  status: IndustryRelevanceStatus,
): boolean {
  return status === INDUSTRY_RELEVANCE_STATUS.QUALIFIED;
}
