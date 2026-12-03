// src/lib/nex-native/competitor-research/parse.ts
//
// Parse + scrub helpers for the admin-only competitor research blob
// stored at `nex_product.spec.__competitor_research`.
//
// - `parseCompetitorResearch` narrows raw JSONB into a safe
//   `CompetitorResearch` with `EMPTY_ENTRY` placeholders for missing
//   channels and defensive validation on every field.
// - `scrubCompetitorResearchFromSpec` strips the admin-only subkey
//   before public rendering. That guard prevents competitor research
//   from leaking via the public product page or API.
//
// 2026-12-02 rulebook update — now narrows four channels (Amazon, eBay,
// Shopee Mall, Tokopedia) plus seller / rating / review / sales fields.
// Backwards compatible: JSONB written by the old 2-channel schema
// (ebay + amazon only) still parses correctly — missing channels
// resolve to `EMPTY_ENTRY`.

import {
  COMPETITOR_RESEARCH_SPEC_KEY,
  EMPTY_ENTRY,
  EMPTY_FX,
  EMPTY_RESEARCH,
  type CompetitorChannel,
  type CompetitorCandidate,
  type CompetitorDeliveryMode,
  type CompetitorEntry,
  type CompetitorMatchQuality,
  type CompetitorResearch,
  type FxRecord,
  type MatchClassification,
  type MeasurementSourceType,
  type MeasurementStatus,
  type PackOffer,
  type ProductMeasurements,
} from "./types";

const MEASUREMENT_SOURCES: readonly MeasurementSourceType[] = [
  "seller",
  "manufacturer",
  "estimated",
  "derived",
];

const MEASUREMENT_STATUSES: readonly MeasurementStatus[] = [
  "weight_verified",
  "dimensions_verified",
  "estimated",
  "not_found",
];

const CHANNELS: readonly CompetitorChannel[] = [
  "ebay",
  "amazon",
  "shopee_mall",
  "tokopedia",
];

function narrowChannel(raw: unknown): CompetitorChannel | null {
  if (typeof raw !== "string") return null;
  return (CHANNELS as readonly string[]).includes(raw)
    ? (raw as CompetitorChannel)
    : null;
}

function narrowMeasurementSource(raw: unknown): MeasurementSourceType | null {
  if (typeof raw !== "string") return null;
  return (MEASUREMENT_SOURCES as readonly string[]).includes(raw)
    ? (raw as MeasurementSourceType)
    : null;
}

function narrowMeasurementStatus(raw: unknown): MeasurementStatus {
  if (typeof raw === "string" && (MEASUREMENT_STATUSES as readonly string[]).includes(raw)) {
    return raw as MeasurementStatus;
  }
  return "not_found";
}

function narrowPositiveFiniteNumber(raw: unknown, max: number): number | null {
  if (typeof raw !== "number" || !Number.isFinite(raw)) return null;
  if (raw <= 0 || raw > max) return null;
  return raw;
}

function narrowMeasurements(raw: unknown): ProductMeasurements | null {
  if (raw === null || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  const m: ProductMeasurements = {
    // 500 kg cap · we are not shipping horses.
    weightG: narrowPositiveFiniteNumber(obj.weight_g, 500_000),
    // 10 m cap · we are not shipping ladders.
    lengthMm: narrowPositiveFiniteNumber(obj.length_mm, 10_000),
    widthMm: narrowPositiveFiniteNumber(obj.width_mm, 10_000),
    heightMm: narrowPositiveFiniteNumber(obj.height_mm, 10_000),
    packageWeightG: narrowPositiveFiniteNumber(obj.package_weight_g, 500_000),
    packageLengthMm: narrowPositiveFiniteNumber(obj.package_length_mm, 10_000),
    packageWidthMm: narrowPositiveFiniteNumber(obj.package_width_mm, 10_000),
    packageHeightMm: narrowPositiveFiniteNumber(obj.package_height_mm, 10_000),
    dimensions: narrowString(obj.dimensions, 256),
    source: narrowMeasurementSource(obj.source),
    sourceCandidateUrl: narrowListingUrl(obj.source_candidate_url),
    sourceMarketplace: narrowChannel(obj.source_marketplace),
    derivedAt: narrowString(obj.derived_at, 64),
    derivationBasis: narrowString(obj.derivation_basis, 512),
    disagreement: narrowBoolean(obj.disagreement),
    disagreementNote: narrowString(obj.disagreement_note, 512),
  };
  // Measurement record is only meaningful when SOMETHING is populated.
  const anyNumeric =
    m.weightG !== null ||
    m.lengthMm !== null ||
    m.widthMm !== null ||
    m.heightMm !== null ||
    m.packageWeightG !== null ||
    m.packageLengthMm !== null ||
    m.packageWidthMm !== null ||
    m.packageHeightMm !== null ||
    m.dimensions !== null;
  if (!anyNumeric) return null;
  return m;
}

function narrowPackOffer(raw: unknown): PackOffer | null {
  if (raw === null || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  const packQuantity = narrowPackQuantity(obj.pack_quantity);
  if (packQuantity === null) return null;
  return {
    packQuantity,
    totalPricePence: narrowNonNegativeInt(obj.total_price_pence),
    pricePerUnitPence: narrowNonNegativeInt(obj.price_per_unit_pence),
    discountVsSingleBps: narrowNonNegativeInt(obj.discount_vs_single_bps),
    currency: narrowString(obj.currency, 8),
    listingUrl: narrowListingUrl(obj.listing_url),
    marketplace: narrowChannel(obj.marketplace),
    sellerName: narrowString(obj.seller_name, 128),
    matchClassification: narrowMatchClassification(obj.match_classification),
  };
}

const MATCH_CLASSIFICATIONS: readonly MatchClassification[] = [
  "exact_match",
  "comparable_alternative",
  "insufficient_evidence",
  "conflicting_specifications",
];

function narrowMatchClassification(raw: unknown): MatchClassification | null {
  if (typeof raw !== "string") return null;
  return MATCH_CLASSIFICATIONS.includes(raw as MatchClassification)
    ? (raw as MatchClassification)
    : null;
}

const KNOWN_CONFLICT_FIELDS = new Set([
  "brandModel",
  "dimensions",
  "material",
  "packQuantity",
  "qualitySpec",
]);

function narrowConflictingFields(raw: unknown): readonly string[] {
  if (!Array.isArray(raw)) return [];
  const out: string[] = [];
  const seen = new Set<string>();
  for (const v of raw) {
    if (typeof v !== "string") continue;
    const trimmed = v.trim();
    if (!KNOWN_CONFLICT_FIELDS.has(trimmed)) continue;
    if (seen.has(trimmed)) continue;
    seen.add(trimmed);
    out.push(trimmed);
  }
  return out;
}

const DELIVERY_MODES: readonly CompetitorDeliveryMode[] = [
  "included",
  "additional",
  "unknown",
];
const MATCH_QUALITIES: readonly CompetitorMatchQuality[] = [
  "verified",
  "approximate",
  "no_match",
  "not_researched",
];

function narrowString(raw: unknown, max = 2048): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (trimmed.length === 0 || trimmed.length > max) return null;
  return trimmed;
}

function narrowNonNegativeInt(raw: unknown): number | null {
  if (typeof raw !== "number" || !Number.isFinite(raw)) return null;
  if (raw < 0 || raw > 1_000_000_00) return null; // cap at £1,000,000
  return Math.round(raw);
}

function narrowReviewOrSalesCount(raw: unknown): number | null {
  if (typeof raw !== "number" || !Number.isFinite(raw)) return null;
  if (raw < 0 || raw > 10_000_000) return null; // 10 M cap
  return Math.round(raw);
}

function narrowRating(raw: unknown): number | null {
  if (typeof raw !== "number" || !Number.isFinite(raw)) return null;
  if (raw < 0 || raw > 5) return null;
  // Round to 1 decimal to avoid float noise.
  return Math.round(raw * 10) / 10;
}

/**
 * Narrow a listing URL. Only `https://` is accepted and only well-formed
 * URLs — malformed or non-HTTPS → null so the UI renders "research
 * pending" instead of a broken link.
 */
function narrowListingUrl(raw: unknown): string | null {
  const s = narrowString(raw, 4096);
  if (s === null) return null;
  try {
    const u = new URL(s);
    if (u.protocol !== "https:") return null;
    return u.toString();
  } catch {
    return null;
  }
}

function narrowDeliveryMode(raw: unknown): CompetitorDeliveryMode {
  if (typeof raw === "string" && (DELIVERY_MODES as readonly string[]).includes(raw)) {
    return raw as CompetitorDeliveryMode;
  }
  return "unknown";
}

function narrowMatchQuality(raw: unknown): CompetitorMatchQuality {
  if (typeof raw === "string" && (MATCH_QUALITIES as readonly string[]).includes(raw)) {
    return raw as CompetitorMatchQuality;
  }
  return "not_researched";
}

function narrowBoolean(raw: unknown): boolean | null {
  if (typeof raw === "boolean") return raw;
  return null;
}

function narrowPackQuantity(raw: unknown): number | null {
  if (typeof raw !== "number" || !Number.isFinite(raw)) return null;
  if (raw <= 0 || raw > 1_000_000) return null;
  return Math.round(raw);
}

function narrowCandidate(raw: unknown): CompetitorCandidate | null {
  if (raw === null || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  return {
    pricePence: narrowNonNegativeInt(obj.price_pence),
    currency: narrowString(obj.currency, 8),
    deliveryMode: narrowDeliveryMode(obj.delivery_mode),
    deliveryChargePence: narrowNonNegativeInt(obj.delivery_charge_pence),
    listingUrl: narrowListingUrl(obj.listing_url),
    matchQuality: narrowMatchQuality(obj.match_quality),
    sellerName: narrowString(obj.seller_name, 128),
    sellerStatus: narrowString(obj.seller_status, 64),
    ratingOutOf5: narrowRating(obj.rating_out_of_5),
    reviewCount: narrowReviewOrSalesCount(obj.review_count),
    salesCount: narrowReviewOrSalesCount(obj.sales_count),
    evidenceRef: narrowString(obj.evidence_ref, 256),
    notes: narrowString(obj.notes, 1024),
    // Cycle 6+ · exact-match evidence · all nullable.
    brandModel: narrowString(obj.brand_model, 256),
    dimensions: narrowString(obj.dimensions, 256),
    material: narrowString(obj.material, 256),
    packQuantity: narrowPackQuantity(obj.pack_quantity),
    qualitySpec: narrowString(obj.quality_spec, 512),
    // Cycle 6+ · freshness evidence.
    checkedAt: narrowString(obj.checked_at, 64),
    lastVerifiedPricePence: narrowNonNegativeInt(obj.last_verified_price_pence),
    isAvailable: narrowBoolean(obj.is_available),
    deliveryConfirmed: narrowBoolean(obj.delivery_confirmed),
    // Cycle 6+ · promotion evidence.
    isPromotion: narrowBoolean(obj.is_promotion),
    promotionEndsAt: narrowString(obj.promotion_ends_at, 64),
    // Phase F2-6 · owner-sealed 2026-12-02 · why this listing was
    // classified as a verified exact match. 1024-char cap so the
    // admin can write a brief sentence without the parser rejecting.
    matchClassificationReason: narrowString(obj.match_classification_reason, 1024),
    // Owner-sealed 2026-12-02 · four-way match classification +
    // criticality flags. `matchClassification` and `conflictingFields`
    // default to null / empty · `inferMatchClassification` recommends
    // one from the evidence when the admin has not yet classified.
    matchClassification: narrowMatchClassification(obj.match_classification),
    conflictingFields: narrowConflictingFields(obj.conflicting_fields),
    materialIsCritical: narrowBoolean(obj.material_is_critical),
    qualitySpecIsCritical: narrowBoolean(obj.quality_spec_is_critical),
    measurements: narrowMeasurements(obj.measurements),
  };
}

/**
 * Delivered price in pence for a candidate · listing + delivery when
 * known. Returns null when price is missing OR delivery is unknown
 * (owner rule: do NOT fabricate a delivered total).
 */
function candidateDeliveredPence(c: CompetitorCandidate): number | null {
  if (c.pricePence === null) return null;
  switch (c.deliveryMode) {
    case "included":
      return c.pricePence;
    case "additional":
      return c.pricePence + (c.deliveryChargePence ?? 0);
    case "unknown":
    default:
      return null;
  }
}

/**
 * Pick the cheapest VERIFIED EXACT-MATCH candidate. Non-verified
 * candidates (approximate / no_match / not_researched) are ignored —
 * the admin's benchmark must never ride on an unverified listing.
 *
 * Returns null when no candidate qualifies.
 */
function selectCheapestVerifiedCandidate(
  candidates: readonly CompetitorCandidate[],
): CompetitorCandidate | null {
  let best: CompetitorCandidate | null = null;
  let bestDelivered: number | null = null;
  for (const c of candidates) {
    if (c.matchQuality !== "verified") continue;
    const delivered = candidateDeliveredPence(c);
    if (delivered === null) continue;
    if (bestDelivered === null || delivered < bestDelivered) {
      best = c;
      bestDelivered = delivered;
    }
  }
  return best;
}

function narrowEntry(raw: unknown): CompetitorEntry {
  if (raw === null || typeof raw !== "object") return EMPTY_ENTRY;
  const obj = raw as Record<string, unknown>;

  // Parse the candidate shortlist (may be absent on legacy blobs).
  const candidates: CompetitorCandidate[] = [];
  const rawCandidates = obj.candidates;
  if (Array.isArray(rawCandidates)) {
    for (const entry of rawCandidates) {
      const c = narrowCandidate(entry);
      if (c !== null) candidates.push(c);
    }
  }

  // When the research record carries candidates, the cheapest VERIFIED
  // exact-match is the authoritative top-level view (owner rule: "the
  // card button opens the actual product listing · cheapest verified
  // exact match"). Fall back to the legacy top-level fields when no
  // candidate qualifies — preserves backward compat.
  const picked = selectCheapestVerifiedCandidate(candidates);
  const topPricePence = picked
    ? picked.pricePence
    : narrowNonNegativeInt(obj.price_pence);
  const topCurrency = picked ? picked.currency : narrowString(obj.currency, 8);
  const topDeliveryMode = picked
    ? picked.deliveryMode
    : narrowDeliveryMode(obj.delivery_mode);
  const topDeliveryCharge = picked
    ? picked.deliveryChargePence
    : narrowNonNegativeInt(obj.delivery_charge_pence);
  const topListingUrl = picked
    ? picked.listingUrl
    : narrowListingUrl(obj.listing_url);
  const topMatchQuality = picked
    ? picked.matchQuality
    : narrowMatchQuality(obj.match_quality);
  const topSellerName = picked
    ? picked.sellerName
    : narrowString(obj.seller_name, 128);
  const topSellerStatus = picked
    ? picked.sellerStatus
    : narrowString(obj.seller_status, 64);
  const topRating = picked
    ? picked.ratingOutOf5
    : narrowRating(obj.rating_out_of_5);
  const topReviews = picked
    ? picked.reviewCount
    : narrowReviewOrSalesCount(obj.review_count);
  const topSales = picked
    ? picked.salesCount
    : narrowReviewOrSalesCount(obj.sales_count);

  // Owner-sealed 2026-12-02 · multi-pack offer rule. Pack variants for
  // this channel, parsed defensively. Missing / empty = single-only.
  const packOffers: PackOffer[] = [];
  const rawPackOffers = obj.pack_offers;
  if (Array.isArray(rawPackOffers)) {
    for (const entry of rawPackOffers) {
      const p = narrowPackOffer(entry);
      if (p !== null) packOffers.push(p);
    }
  }

  return {
    pricePence: topPricePence,
    currency: topCurrency,
    deliveryMode: topDeliveryMode,
    deliveryChargePence: topDeliveryCharge,
    listingUrl: topListingUrl,
    matchQuality: topMatchQuality,
    sellerName: topSellerName,
    sellerStatus: topSellerStatus,
    ratingOutOf5: topRating,
    reviewCount: topReviews,
    salesCount: topSales,
    candidates,
    packOffers,
  };
}

/**
 * Narrow an FX record blob. `ratePerGbp` must be a positive finite
 * number · otherwise the rate is null (triggers COMPARISON PENDING).
 */
function narrowFx(raw: unknown): FxRecord {
  if (raw === null || typeof raw !== "object") return EMPTY_FX;
  const obj = raw as Record<string, unknown>;
  const rateRaw = obj.rate_per_gbp;
  const ratePerGbp =
    typeof rateRaw === "number" &&
    Number.isFinite(rateRaw) &&
    rateRaw > 0 &&
    rateRaw < 1e9
      ? rateRaw
      : null;
  const fromCurrency = narrowString(obj.from_currency, 8) ?? EMPTY_FX.fromCurrency;
  const toCurrency = narrowString(obj.to_currency, 8) ?? EMPTY_FX.toCurrency;
  return {
    ratePerGbp,
    fromCurrency,
    toCurrency,
    source: narrowString(obj.source, 128),
    recordedAt: narrowString(obj.recorded_at, 64),
  };
}

/**
 * Parse a raw spec object into a safe `CompetitorResearch`. Returns
 * `EMPTY_RESEARCH` for any invalid input so callers never have to
 * branch on malformed data.
 */
export function parseCompetitorResearch(
  spec: unknown,
): CompetitorResearch {
  if (spec === null || typeof spec !== "object") return EMPTY_RESEARCH;
  const specObj = spec as Record<string, unknown>;
  const blob = specObj[COMPETITOR_RESEARCH_SPEC_KEY];
  if (blob === null || typeof blob !== "object") return EMPTY_RESEARCH;
  const b = blob as Record<string, unknown>;
  return {
    ebay: narrowEntry(b.ebay),
    amazon: narrowEntry(b.amazon),
    shopeeMall: narrowEntry(b.shopee_mall),
    tokopedia: narrowEntry(b.tokopedia),
    researchDate: narrowString(b.research_date, 64),
    researchedByAccountId: narrowString(b.researched_by_account_id, 64),
    fx: narrowFx(b.fx),
    derivedMeasurements: narrowMeasurements(b.derived_measurements),
    measurementStatus: narrowMeasurementStatus(b.measurement_status),
  };
}

/**
 * True when any channel has any researched data. Used to drive the
 * "RESEARCHED · DD MMM" chip vs "RESEARCH NEEDED".
 */
export function hasAnyResearch(research: CompetitorResearch): boolean {
  const channels: readonly CompetitorEntry[] = [
    research.ebay,
    research.amazon,
    research.shopeeMall,
    research.tokopedia,
  ];
  return channels.some(
    (c) =>
      c.pricePence !== null ||
      c.listingUrl !== null ||
      c.matchQuality !== "not_researched" ||
      c.sellerName !== null ||
      c.ratingOutOf5 !== null ||
      c.reviewCount !== null ||
      /* Owner-sealed 2026-12-02 · multi-pack offer rule. A pack-only
       * product (e.g. ratchet straps sold as 2/4/10 packs on all UK
       * channels, no single-unit SKU) is still "researched" when
       * pack offers are captured on at least one channel. */
      c.packOffers.length > 0,
  );
}

/**
 * Strip the admin-only competitor-research subkey before a spec object
 * crosses to a public surface. Narrow: only removes
 * `__competitor_research`. Returns a shallow clone — input never mutated.
 */
export function scrubCompetitorResearchFromSpec(
  spec: Record<string, unknown> | null | undefined,
): Record<string, unknown> | null {
  if (spec === null || spec === undefined) return null;
  if (typeof spec !== "object") return null;
  if (!(COMPETITOR_RESEARCH_SPEC_KEY in spec)) return spec;
  const clone: Record<string, unknown> = {};
  for (const key of Object.keys(spec)) {
    if (key === COMPETITOR_RESEARCH_SPEC_KEY) continue;
    clone[key] = spec[key];
  }
  return clone;
}
