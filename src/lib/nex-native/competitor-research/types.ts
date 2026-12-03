// src/lib/nex-native/competitor-research/types.ts
//
// Owner directive · HQ product-card competitor price intelligence.
// Pure types only — no imports, safe in every runtime.
//
// Storage shape:  nex_product.spec.__competitor_research  (JSONB subkey)
// The `__`-prefix matches the existing admin-only convention used by
// `spec.__pilot` and `spec.__wholesale`. These keys must be stripped at
// the public page / public API boundary — see `parse.ts`
// `scrubCompetitorResearchFromSpec`.
//
// 2026-12-02 rulebook update · widened from 2 → 4 channels (Amazon,
// eBay, Shopee Mall, Tokopedia) and added seller / rating / review /
// sales fields per rulebook Parts 2 + 4 + 10. New schema is backwards-
// compatible: existing JSONB without the extra channels or fields
// resolves to `EMPTY_ENTRY` placeholders via `parse.ts`.
//
// 2026-12-02 Cycle 6 update (owner-sealed) · the single-listing-per-
// channel shape is extended with:
//   · `candidates[]` on each `CompetitorEntry` — multiple verified
//     candidate listings per channel, so the admin can see the shortlist
//     the research agent considered, not just the picked cheapest.
//   · `fx` on `CompetitorResearch` — recorded daily IDR→GBP rate with
//     source + ISO timestamp, so Shopee Mall / Tokopedia IDR prices can
//     be shown with a trusted GBP-equivalent bracket delta.
// Both fields are additive and default to empty · old blobs still parse.

export type CompetitorChannel =
  | "ebay"
  | "amazon"
  | "shopee_mall"
  | "tokopedia";

export type CompetitorDeliveryMode = "included" | "additional" | "unknown";

export type CompetitorMatchQuality =
  | "verified"
  | "approximate"
  | "no_match"
  | "not_researched";

/* Owner directive 2026-12-02 Cycle 6+ · four-way match classification.
 *
 *   · EXACT_MATCH              — every critical spec populated AND agrees
 *                                with our product. Only exact_match
 *                                candidates may set the UK benchmark.
 *   · COMPARABLE_ALTERNATIVE   — close enough to inform pricing but NOT
 *                                an exact replacement (e.g. same size +
 *                                pack but different brand model, or same
 *                                brand but non-critical material variant).
 *                                Displayed; NEVER sets the benchmark.
 *   · INSUFFICIENT_EVIDENCE    — one or more critical fields are NULL
 *                                (unknown). Admin must capture more
 *                                evidence before classifying.
 *   · CONFLICTING_SPECIFICATIONS — critical fields present but disagree
 *                                with our product (e.g. different pack
 *                                size, different EN388 glove rating).
 *                                Candidate kept for context; never
 *                                benchmarked, never upgraded silently.
 *
 * `matchQuality` is retained for legacy data compatibility (existing
 * rows carry only verified/approximate/no_match). New research writes
 * `matchClassification` too; the parser treats a missing classification
 * as null and `inferMatchClassification` recommends one from the
 * populated evidence + any recorded conflictingFields. */
export type MatchClassification =
  | "exact_match"
  | "comparable_alternative"
  | "insufficient_evidence"
  | "conflicting_specifications";

export const MATCH_CLASSIFICATION_LABEL: Record<MatchClassification, string> = {
  exact_match: "Exact match",
  comparable_alternative: "Comparable alternative",
  insufficient_evidence: "Insufficient evidence",
  conflicting_specifications: "Conflicting specifications",
};

/* Owner-sealed 2026-12-02 · derived-measurement rule.
 *
 * A physical measurement attached to a candidate / product may come
 * from four kinds of source. The provenance type is MANDATORY whenever
 * a measurement is populated — never a bare number without a source.
 *
 *   · seller       — recorded on this specific marketplace listing by
 *                    the vendor who sells it.
 *   · manufacturer — the brand's / OEM's official spec sheet.
 *   · estimated    — admin's considered estimate (not derived, not
 *                    observed); e.g. category typical for a planning
 *                    placeholder. Clearly labelled "estimated" in UI.
 *   · derived      — fallback copy from a DIFFERENT marketplace
 *                    listing (Amazon UK / eBay UK) because the primary
 *                    Indonesian supplier listing did not surface the
 *                    field. Guardrails in doctrine:
 *                    feedback_xrated_derived_measurement_rule_2026_12_02.
 */
export type MeasurementSourceType =
  | "seller"
  | "manufacturer"
  | "estimated"
  | "derived";

/* Owner-sealed 2026-12-02 · per-product measurement status chip.
 * Surfaces in the HQ admin card so admin can see at a glance whether
 * a product has observed weights/dims, derived estimates, or nothing. */
export type MeasurementStatus =
  | "weight_verified"
  | "dimensions_verified"
  | "estimated"
  | "not_found";

export const MEASUREMENT_STATUS_LABEL: Record<MeasurementStatus, string> = {
  weight_verified: "Weight verified",
  dimensions_verified: "Dimensions verified",
  estimated: "Estimated",
  not_found: "Not found",
};

/**
 * Physical measurements for a product or a candidate listing. All
 * numeric fields nullable so partial records are valid (e.g. weight
 * known, dimensions not).
 *
 * `source` carries the provenance — never populate any numeric field
 * without recording how the figure was obtained. For `source="derived"`,
 * `sourceCandidateUrl` + `sourceMarketplace` + `derivedAt` MUST be
 * populated (see derived-measurement doctrine).
 *
 * `disagreement` + `disagreementNote` capture the "two sources, two
 * answers" case — the owner rule is to store the range and flag, never
 * average. UI should show both numbers + a warning chip.
 */
export interface ProductMeasurements {
  readonly weightG: number | null;
  readonly lengthMm: number | null;
  readonly widthMm: number | null;
  readonly heightMm: number | null;
  readonly packageWeightG: number | null;
  readonly packageLengthMm: number | null;
  readonly packageWidthMm: number | null;
  readonly packageHeightMm: number | null;
  readonly dimensions: string | null;
  readonly source: MeasurementSourceType | null;
  readonly sourceCandidateUrl: string | null;
  readonly sourceMarketplace: CompetitorChannel | null;
  readonly derivedAt: string | null;
  readonly derivationBasis: string | null;
  readonly disagreement: boolean | null;
  readonly disagreementNote: string | null;
}

export const EMPTY_MEASUREMENTS: ProductMeasurements = {
  weightG: null,
  lengthMm: null,
  widthMm: null,
  heightMm: null,
  packageWeightG: null,
  packageLengthMm: null,
  packageWidthMm: null,
  packageHeightMm: null,
  dimensions: null,
  source: null,
  sourceCandidateUrl: null,
  sourceMarketplace: null,
  derivedAt: null,
  derivationBasis: null,
  disagreement: null,
  disagreementNote: null,
};

/**
 * One observed pack variant for a given channel. The research agent
 * captures competitor pack offers (2-pack, 4-pack, 10-pack, …) so
 * X-Rated can mirror them with its own pack offers. See doctrine:
 * feedback_xrated_multi_pack_offers_rule_2026_12_02.
 *
 * `totalPricePence` is the pack's listed total in GBP pence (IDR
 * channels are converted via `FxRecord.ratePerGbp` at write time).
 * `pricePerUnitPence` is `totalPricePence / packQuantity`, rounded.
 * `discountVsSingleBps` is basis points saved vs the same channel's
 * single-unit price (null when single is not confirmed).
 */
export interface PackOffer {
  readonly packQuantity: number;
  readonly totalPricePence: number | null;
  readonly pricePerUnitPence: number | null;
  readonly discountVsSingleBps: number | null;
  readonly currency: string | null;
  readonly listingUrl: string | null;
  readonly marketplace: CompetitorChannel | null;
  readonly sellerName: string | null;
  readonly matchClassification: MatchClassification | null;
}

/**
 * Parsed, validated per-channel competitor record used throughout the
 * HQ UI and comparison math. `matchQuality = "not_researched"` + all
 * other fields nullish = empty state (research has not been performed).
 *
 * `listingUrl` is the ADMIN-VERIFIED listing URL only (parser rejects
 * non-https). A product-specific *search* URL is built at render time
 * via `search-urls.ts` and is NEVER stored here.
 *
 * `sellerName` / `sellerStatus` / `ratingOutOf5` / `reviewCount` /
 * `salesCount` are per-rulebook Parts 2 + 4 + 10. All nullable so a
 * partial save (e.g. only Shopee Mall seller + rating captured so far)
 * does not force the admin to fabricate missing fields.
 */
export interface CompetitorEntry {
  readonly pricePence: number | null;
  readonly currency: string | null;
  readonly deliveryMode: CompetitorDeliveryMode;
  readonly deliveryChargePence: number | null;
  readonly listingUrl: string | null;
  readonly matchQuality: CompetitorMatchQuality;
  readonly sellerName: string | null;
  readonly sellerStatus: string | null;
  readonly ratingOutOf5: number | null;
  readonly reviewCount: number | null;
  readonly salesCount: number | null;
  /**
   * Candidate shortlist · Cycle 6. All verified candidate listings the
   * research agent considered for this channel (same product, same
   * size/material/quantity). The parser auto-selects the cheapest
   * VERIFIED exact-match candidate and promotes its fields to the
   * top-level `pricePence` / `listingUrl` / etc. so the UI's cheapest-
   * delivered price is always the panel's displayed figure.
   *
   * Empty array = legacy single-listing shape (top-level fields are
   * authoritative) or genuinely no candidates captured yet.
   */
  readonly candidates: readonly CompetitorCandidate[];
  /* Owner-sealed 2026-12-02 · multi-pack offer rule. Pack variants
   * observed on THIS channel (2-pack, 4-pack, 10-pack, …). Empty
   * array = single-unit only or pack research not yet done. The
   * single-unit price is still the top-level `pricePence`; pack
   * offers are always secondary. */
  readonly packOffers: readonly PackOffer[];
}

/**
 * A single candidate listing in the per-channel shortlist. Same shape
 * as the top-level `CompetitorEntry` fields minus `candidates` itself,
 * plus `evidenceRef` + `notes` so the admin can trace WHY a candidate
 * was included or excluded.
 */
export interface CompetitorCandidate {
  readonly pricePence: number | null;
  readonly currency: string | null;
  readonly deliveryMode: CompetitorDeliveryMode;
  readonly deliveryChargePence: number | null;
  readonly listingUrl: string | null;
  readonly matchQuality: CompetitorMatchQuality;
  readonly sellerName: string | null;
  readonly sellerStatus: string | null;
  readonly ratingOutOf5: number | null;
  readonly reviewCount: number | null;
  readonly salesCount: number | null;
  readonly evidenceRef: string | null;
  readonly notes: string | null;
  /* Cycle 6+ · owner-sealed 2026-12-02 · five final improvements.
   *
   * Exact-match evidence (improvement 1) · the five fields the admin
   * must compare before a candidate counts as `verified`. All
   * nullable so partial research is parse-safe · the admin UI shows
   * which fields are still outstanding and labels the chip
   * accordingly ("✓ Exact match" / "≈ Alternative"). */
  readonly brandModel: string | null;
  readonly dimensions: string | null;
  readonly material: string | null;
  readonly packQuantity: number | null;
  readonly qualitySpec: string | null;
  /* Freshness evidence (improvement 4) · when the listing was last
   * verified AND the state of the listing at that check. Stale
   * candidates may linger in the shortlist but NEVER set the UK
   * benchmark. */
  readonly checkedAt: string | null;
  readonly lastVerifiedPricePence: number | null;
  readonly isAvailable: boolean | null;
  readonly deliveryConfirmed: boolean | null;
  /* Promotion evidence (improvement 3) · a time-limited promo must
   * NOT become the ongoing benchmark. Carry both the flag and the
   * end-date so the verdict can be labelled "promo vs floor price".
   */
  readonly isPromotion: boolean | null;
  readonly promotionEndsAt: string | null;
  /* Phase F2-6 · owner-sealed 2026-12-02 F2 refinement. A short
   * human-recorded sentence capturing WHY this listing was classified
   * "verified exact match" (e.g. "same Stanley 10-pack · 150mm blades
   * · bi-metal · UK delivery confirmed"). Three populated evidence
   * fields alone do not prove a match when critical attributes
   * disagree · the admin records the reasoning so the decision engine
   * and the HQ card both show it. Null = not yet captured. */
  readonly matchClassificationReason: string | null;
  /* Owner directive 2026-12-02 · four-way match classification. Admin-
   * recorded verdict after inspecting all five evidence fields against
   * our product. Null = not yet classified · the UI calls
   * `inferMatchClassification` to recommend one. Only `exact_match` may
   * set the UK benchmark. */
  readonly matchClassification: MatchClassification | null;
  /* Owner directive 2026-12-02 · which critical attributes disagree
   * with our product. Listed by field name (`"packQuantity"`,
   * `"material"`, `"qualitySpec"`, `"dimensions"`, `"brandModel"`).
   * Any non-empty value forces CONFLICTING_SPECIFICATIONS and
   * disqualifies the candidate from the benchmark. Empty array = no
   * recorded conflicts. */
  readonly conflictingFields: readonly string[];
  /* Owner directive 2026-12-02 · criticality flags. Material and
   * quality specification are NOT universally critical (a plain hand
   * tool's steel grade may be aesthetic; a glove's EN388 cut rating is
   * safety-critical). When `true`, a null value in the corresponding
   * field forces INSUFFICIENT_EVIDENCE and a conflict forces
   * CONFLICTING_SPECIFICATIONS. `null` = admin has not decided yet; the
   * conservative default is "critical if the candidate's field is
   * populated" (see `inferMatchClassification`). */
  readonly materialIsCritical: boolean | null;
  readonly qualitySpecIsCritical: boolean | null;
  /* Owner-sealed 2026-12-02 · derived-measurement rule. Observed
   * physical measurements for THIS specific listing (never
   * cross-listing data — that goes in `CompetitorResearch
   * .derivedMeasurements`). `source` must be populated when any
   * numeric field is. `null` = measurement research not yet done
   * for this candidate. */
  readonly measurements: ProductMeasurements | null;
}

/**
 * Recorded daily FX rate used to render GBP-equivalents for IDR-priced
 * Shopee Mall / Tokopedia listings. Cycle 6 · owner-sealed 2026-12-02.
 *
 * `ratePerGbp` is "how many IDR = 1 GBP" so GBP = IDR / ratePerGbp.
 * `source` is the human-readable origin (e.g. "xe.com", "bi.go.id").
 * `recordedAt` is an ISO-8601 timestamp.
 *
 * All fields nullable · UI MUST refuse to convert when ratePerGbp is
 * null (COMPARISON PENDING) · never silently substitute an old rate.
 */
export interface FxRecord {
  readonly ratePerGbp: number | null;
  readonly fromCurrency: string;
  readonly toCurrency: string;
  readonly source: string | null;
  readonly recordedAt: string | null;
}

/**
 * Per-product competitor research. Always present with all four
 * channels (parser returns an `EMPTY_ENTRY` placeholder when a channel
 * has no data) so the UI never has to branch on existence.
 */
export interface CompetitorResearch {
  readonly ebay: CompetitorEntry;
  readonly amazon: CompetitorEntry;
  readonly shopeeMall: CompetitorEntry;
  readonly tokopedia: CompetitorEntry;
  readonly researchDate: string | null;
  readonly researchedByAccountId: string | null;
  /** Cycle 6 · recorded FX rate for IDR→GBP conversion of Shopee /
   *  Tokopedia prices. Null `ratePerGbp` → COMPARISON PENDING in UI. */
  readonly fx: FxRecord;
  /* Owner-sealed 2026-12-02 · derived-measurement rule.
   *
   * `derivedMeasurements` is the fallback record applied at the
   * PRODUCT level when no Indonesian supplier listing surfaced the
   * physical measurements. `source === "derived"` guarantees a UK
   * candidate URL in `sourceCandidateUrl`. Null = no derivation
   * attempted (observed data exists, OR nothing suitable to derive
   * from). */
  readonly derivedMeasurements: ProductMeasurements | null;
  /* Measurement status chip surfaced on the HQ admin card.
   * Owner-required per the derived-measurement rule. */
  readonly measurementStatus: MeasurementStatus;
}

export const EMPTY_ENTRY: CompetitorEntry = {
  pricePence: null,
  currency: null,
  deliveryMode: "unknown",
  deliveryChargePence: null,
  listingUrl: null,
  matchQuality: "not_researched",
  sellerName: null,
  sellerStatus: null,
  ratingOutOf5: null,
  reviewCount: null,
  salesCount: null,
  candidates: [],
  packOffers: [],
};

export const EMPTY_FX: FxRecord = {
  ratePerGbp: null,
  fromCurrency: "IDR",
  toCurrency: "GBP",
  source: null,
  recordedAt: null,
};

export const EMPTY_RESEARCH: CompetitorResearch = {
  ebay: EMPTY_ENTRY,
  amazon: EMPTY_ENTRY,
  shopeeMall: EMPTY_ENTRY,
  tokopedia: EMPTY_ENTRY,
  researchDate: null,
  researchedByAccountId: null,
  fx: EMPTY_FX,
  derivedMeasurements: null,
  measurementStatus: "not_found",
};

/**
 * Raw JSONB shape as stored. Every field optional — we accept partial
 * writes from the editor (e.g. only Shopee Mall filled in so far).
 */
export interface CompetitorResearchBlob {
  readonly ebay?: CompetitorEntryBlob;
  readonly amazon?: CompetitorEntryBlob;
  readonly shopee_mall?: CompetitorEntryBlob;
  readonly tokopedia?: CompetitorEntryBlob;
  readonly research_date?: string;
  readonly researched_by_account_id?: string;
  readonly fx?: FxRecordBlob;
  readonly derived_measurements?: ProductMeasurementsBlob;
  readonly measurement_status?: MeasurementStatus;
}

export interface CompetitorEntryBlob {
  readonly price_pence?: number;
  readonly currency?: string;
  readonly delivery_mode?: CompetitorDeliveryMode;
  readonly delivery_charge_pence?: number;
  readonly listing_url?: string;
  readonly match_quality?: CompetitorMatchQuality;
  readonly seller_name?: string;
  readonly seller_status?: string;
  readonly rating_out_of_5?: number;
  readonly review_count?: number;
  readonly sales_count?: number;
  readonly candidates?: readonly CompetitorCandidateBlob[];
  readonly pack_offers?: readonly PackOfferBlob[];
}

export interface PackOfferBlob {
  readonly pack_quantity?: number;
  readonly total_price_pence?: number;
  readonly price_per_unit_pence?: number;
  readonly discount_vs_single_bps?: number;
  readonly currency?: string;
  readonly listing_url?: string;
  readonly marketplace?: CompetitorChannel;
  readonly seller_name?: string;
  readonly match_classification?: MatchClassification;
}

export interface ProductMeasurementsBlob {
  readonly weight_g?: number;
  readonly length_mm?: number;
  readonly width_mm?: number;
  readonly height_mm?: number;
  readonly package_weight_g?: number;
  readonly package_length_mm?: number;
  readonly package_width_mm?: number;
  readonly package_height_mm?: number;
  readonly dimensions?: string;
  readonly source?: MeasurementSourceType;
  readonly source_candidate_url?: string;
  readonly source_marketplace?: CompetitorChannel;
  readonly derived_at?: string;
  readonly derivation_basis?: string;
  readonly disagreement?: boolean;
  readonly disagreement_note?: string;
}

export interface CompetitorCandidateBlob {
  readonly price_pence?: number;
  readonly currency?: string;
  readonly delivery_mode?: CompetitorDeliveryMode;
  readonly delivery_charge_pence?: number;
  readonly listing_url?: string;
  readonly match_quality?: CompetitorMatchQuality;
  readonly seller_name?: string;
  readonly seller_status?: string;
  readonly rating_out_of_5?: number;
  readonly review_count?: number;
  readonly sales_count?: number;
  readonly evidence_ref?: string;
  readonly notes?: string;
  /* Cycle 6+ · see CompetitorCandidate above. */
  readonly brand_model?: string;
  readonly dimensions?: string;
  readonly material?: string;
  readonly pack_quantity?: number;
  readonly quality_spec?: string;
  readonly checked_at?: string;
  readonly last_verified_price_pence?: number;
  readonly is_available?: boolean;
  readonly delivery_confirmed?: boolean;
  readonly is_promotion?: boolean;
  readonly promotion_ends_at?: string;
  /* Phase F2-6 · see CompetitorCandidate.matchClassificationReason. */
  readonly match_classification_reason?: string;
  /* Four-way match classification · owner-sealed 2026-12-02. */
  readonly match_classification?: MatchClassification;
  readonly conflicting_fields?: readonly string[];
  readonly material_is_critical?: boolean;
  readonly quality_spec_is_critical?: boolean;
  readonly measurements?: ProductMeasurementsBlob;
}

export interface FxRecordBlob {
  readonly rate_per_gbp?: number;
  readonly from_currency?: string;
  readonly to_currency?: string;
  readonly source?: string;
  readonly recorded_at?: string;
}

export const COMPETITOR_RESEARCH_SPEC_KEY = "__competitor_research" as const;

/** Channel identity helpers for UI + URL builders. */
export const ALL_CHANNELS: readonly CompetitorChannel[] = [
  "amazon",
  "ebay",
  "shopee_mall",
  "tokopedia",
];

export const CHANNEL_HEADING: Record<CompetitorChannel, string> = {
  amazon: "Amazon UK",
  ebay: "eBay UK",
  shopee_mall: "Shopee Mall",
  tokopedia: "Tokopedia",
};
