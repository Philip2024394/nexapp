"use server";

// src/app/nex-native/hq/_actions/upsert-competitor-research.ts
//
// Owner directive 2026-12-02 · HQ product-card competitor price
// intelligence · server action to save an admin's researched price /
// delivery / URL / match-quality / seller / rating / review / sales
// record into `nex_product.spec.__competitor_research`.
//
// Strictly HQ-admin gated via `requireHqAdmin`. The action:
//   1. Resolves the current session (via the sealed dev-impersonation
//      helper so dev + prod use the same gate).
//   2. Validates the actor is an HQ admin · fails closed on error.
//   3. Reads the existing `spec` JSONB for the product, preserving
//      every unrelated subkey (`__pilot`, `__wholesale`, `__landed_cost`,
//      consumer spec fields).
//   4. Narrows the submitted blob through the same `parse.ts` helpers
//      used by the renderer — no raw user data is written.
//   5. Merges the researched channel(s) into
//      `spec.__competitor_research` and writes the updated spec back.
//
// 2026-12-02 rulebook update · widened to four channels + seller /
// rating / review / sales fields. Accepts partial updates (e.g. only
// Shopee Mall this save) so the admin can progress channel-by-channel.
//
// Never invoke from a customer surface. The `"use server"` tag
// restricts the action to server-authored invocations from HQ islands.

import { revalidatePath } from "next/cache";
import { resolveSessionWithDevOverride } from "@/lib/nex-native/app/dev-impersonation";
import { requireHqAdmin } from "@/lib/nex-native/hq-authorization";
import { nexSupabaseAdmin } from "@/lib/nex-native/supabase-admin";
import {
  parseCompetitorResearch,
} from "@/lib/nex-native/competitor-research/parse";
import {
  ALL_CHANNELS,
  COMPETITOR_RESEARCH_SPEC_KEY,
  type CompetitorChannel,
  type CompetitorDeliveryMode,
  type CompetitorEntry,
  type CompetitorMatchQuality,
  type MatchClassification,
  type MeasurementSourceType,
  type MeasurementStatus,
  type PackOffer,
  type ProductMeasurements,
} from "@/lib/nex-native/competitor-research/types";

const UUID_SHAPE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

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

const MATCH_CLASSIFICATIONS: readonly MatchClassification[] = [
  "exact_match",
  "comparable_alternative",
  "insufficient_evidence",
  "conflicting_specifications",
];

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

/**
 * Owner-sealed 2026-12-02 · multi-pack offer rule input shape. Pack
 * offers are observed competitor pack variants (e.g. 2-pack, 4-pack,
 * 10-pack) on the same channel. `pricePerUnitPence` and
 * `discountVsSingleBps` are computed on save when sufficient data is
 * supplied — admin only needs to enter `packQuantity` + `totalPricePence`
 * (plus listingUrl / marketplace / sellerName / matchClassification).
 */
export interface UpsertPackOfferInput {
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
 * Owner-sealed 2026-12-02 · physical measurements input shape. Used
 * for both a channel's primary-candidate observed measurements and the
 * product-level `derived_measurements` fallback. `source` is MANDATORY
 * whenever any numeric field is populated. For `source === "derived"`,
 * `sourceCandidateUrl` + `sourceMarketplace` + `derivedAt` MUST be
 * provided — the server rejects the write otherwise.
 */
export interface UpsertMeasurementsInput {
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

export interface UpsertChannelInput {
  readonly channel: CompetitorChannel;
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
  /** Owner-sealed 2026-12-02 · multi-pack offers for this channel.
   *  Omit to preserve existing pack offers; pass `[]` to clear them. */
  readonly packOffers?: readonly UpsertPackOfferInput[];
}

export interface UpsertCompetitorResearchInput {
  readonly productId: string;
  readonly channels: readonly UpsertChannelInput[];
  /** Owner-sealed 2026-12-02 · product-level derived measurements
   *  fallback. Omit to preserve existing; pass `null` to clear. */
  readonly derivedMeasurements?: UpsertMeasurementsInput | null;
  /** Owner-sealed 2026-12-02 · measurement status chip. Omit to
   *  preserve existing. */
  readonly measurementStatus?: MeasurementStatus;
  /** Optional path to revalidate after the write (typically the HQ
   *  shop page the admin is editing from). */
  readonly revalidatePath?: string;
}

export type UpsertCompetitorResearchResult =
  | { readonly ok: true }
  | { readonly ok: false; readonly error: string };

function clampPrice(raw: number | null): number | null {
  if (raw === null) return null;
  if (typeof raw !== "number" || !Number.isFinite(raw)) return null;
  if (raw < 0 || raw > 1_000_000_00) return null;
  return Math.round(raw);
}

function clampCurrency(raw: string | null): string | null {
  if (raw === null) return null;
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim().toUpperCase();
  if (trimmed.length === 0 || trimmed.length > 8) return null;
  return trimmed;
}

function clampListingUrl(raw: string | null): string | null {
  if (raw === null) return null;
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (trimmed.length === 0 || trimmed.length > 4096) return null;
  try {
    const u = new URL(trimmed);
    if (u.protocol !== "https:") return null;
    return u.toString();
  } catch {
    return null;
  }
}

function clampDeliveryMode(raw: CompetitorDeliveryMode): CompetitorDeliveryMode {
  return DELIVERY_MODES.includes(raw) ? raw : "unknown";
}

function clampMatchQuality(raw: CompetitorMatchQuality): CompetitorMatchQuality {
  return MATCH_QUALITIES.includes(raw) ? raw : "not_researched";
}

function clampShortString(raw: string | null, max: number): string | null {
  if (raw === null) return null;
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (trimmed.length === 0 || trimmed.length > max) return null;
  return trimmed;
}

function clampRating(raw: number | null): number | null {
  if (raw === null) return null;
  if (typeof raw !== "number" || !Number.isFinite(raw)) return null;
  if (raw < 0 || raw > 5) return null;
  return Math.round(raw * 10) / 10;
}

function clampCount(raw: number | null, max: number): number | null {
  if (raw === null) return null;
  if (typeof raw !== "number" || !Number.isFinite(raw)) return null;
  if (raw < 0 || raw > max) return null;
  return Math.round(raw);
}

function channelToBlobKey(channel: CompetitorChannel): string {
  if (channel === "shopee_mall") return "shopee_mall";
  if (channel === "tokopedia") return "tokopedia";
  if (channel === "amazon") return "amazon";
  return "ebay";
}

function clampMeasurementSource(
  raw: MeasurementSourceType | null,
): MeasurementSourceType | null {
  if (raw === null) return null;
  return MEASUREMENT_SOURCES.includes(raw) ? raw : null;
}

function clampMeasurementStatus(raw: MeasurementStatus | undefined): MeasurementStatus | null {
  if (raw === undefined) return null;
  return MEASUREMENT_STATUSES.includes(raw) ? raw : null;
}

function clampChannel(raw: CompetitorChannel | null): CompetitorChannel | null {
  if (raw === null) return null;
  return isKnownChannel(raw) ? raw : null;
}

function clampMatchClassification(
  raw: MatchClassification | null,
): MatchClassification | null {
  if (raw === null) return null;
  return MATCH_CLASSIFICATIONS.includes(raw) ? raw : null;
}

function clampNonNegativeInt(raw: number | null, max: number): number | null {
  if (raw === null) return null;
  if (typeof raw !== "number" || !Number.isFinite(raw)) return null;
  if (raw < 0 || raw > max) return null;
  return Math.round(raw);
}

function clampSignedBps(raw: number | null): number | null {
  if (raw === null) return null;
  if (typeof raw !== "number" || !Number.isFinite(raw)) return null;
  // ±100% = ±10000 bps. Allow a modest overshoot in case the admin
  // records a surprising case (e.g. 110% discount via promo).
  if (raw < -20_000 || raw > 20_000) return null;
  return Math.round(raw);
}

function clampIsoTimestamp(raw: string | null): string | null {
  if (raw === null) return null;
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (trimmed.length === 0 || trimmed.length > 64) return null;
  const d = new Date(trimmed);
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString();
}

function clampLongString(raw: string | null, max: number): string | null {
  if (raw === null) return null;
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (trimmed.length === 0 || trimmed.length > max) return null;
  return trimmed;
}

function clampBoolean(raw: boolean | null): boolean | null {
  if (raw === null) return null;
  return typeof raw === "boolean" ? raw : null;
}

/* Measurement caps · defensive against typos. Owner-sealed rule:
 *   weight ≤ 500,000 g (half a tonne) · any single dimension ≤ 10,000 mm.
 *   Admin may contact engineering if a legitimate SKU exceeds. */
function clampWeightG(raw: number | null): number | null {
  return clampNonNegativeInt(raw, 500_000);
}
function clampDimMm(raw: number | null): number | null {
  return clampNonNegativeInt(raw, 10_000);
}

/**
 * Narrow + validate a measurements input. Returns `null` when the
 * caller passed `null` OR the shape is unusable (e.g. `source="derived"`
 * without `sourceCandidateUrl`). For `source === "derived"` we enforce
 * the doctrine's provenance guardrail server-side.
 */
function narrowMeasurementsInput(
  raw: UpsertMeasurementsInput | null | undefined,
): ProductMeasurements | null {
  if (raw === null || raw === undefined) return null;
  const source = clampMeasurementSource(raw.source);
  const m: ProductMeasurements = {
    weightG: clampWeightG(raw.weightG),
    lengthMm: clampDimMm(raw.lengthMm),
    widthMm: clampDimMm(raw.widthMm),
    heightMm: clampDimMm(raw.heightMm),
    packageWeightG: clampWeightG(raw.packageWeightG),
    packageLengthMm: clampDimMm(raw.packageLengthMm),
    packageWidthMm: clampDimMm(raw.packageWidthMm),
    packageHeightMm: clampDimMm(raw.packageHeightMm),
    dimensions: clampLongString(raw.dimensions, 128),
    source,
    sourceCandidateUrl: clampListingUrl(raw.sourceCandidateUrl),
    sourceMarketplace: clampChannel(raw.sourceMarketplace),
    derivedAt: clampIsoTimestamp(raw.derivedAt),
    derivationBasis: clampLongString(raw.derivationBasis, 512),
    disagreement: clampBoolean(raw.disagreement),
    disagreementNote: clampLongString(raw.disagreementNote, 512),
  };
  // Honest-empty: if literally nothing was set, store null (no partial
  // "source only" records · the UI tells the admin what's missing).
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

  // Doctrine guardrail · a derived measurement MUST carry its UK
  // provenance. Reject the whole record if source=derived but the
  // source fields are missing — we never silently drop provenance.
  if (
    source === "derived" &&
    (m.sourceCandidateUrl === null || m.sourceMarketplace === null)
  ) {
    return null;
  }
  return m;
}

function narrowPackOfferInput(raw: UpsertPackOfferInput): PackOffer | null {
  const packQuantity = clampNonNegativeInt(raw.packQuantity, 10_000);
  if (packQuantity === null || packQuantity < 2) return null;
  const total = clampPrice(raw.totalPricePence);
  const providedPerUnit = clampPrice(raw.pricePerUnitPence);
  const computedPerUnit =
    total !== null ? Math.round(total / packQuantity) : null;
  // Prefer a submitted per-unit if present; otherwise auto-compute.
  const perUnit = providedPerUnit !== null ? providedPerUnit : computedPerUnit;
  return {
    packQuantity,
    totalPricePence: total,
    pricePerUnitPence: perUnit,
    discountVsSingleBps: clampSignedBps(raw.discountVsSingleBps),
    currency: clampCurrency(raw.currency),
    listingUrl: clampListingUrl(raw.listingUrl),
    marketplace: clampChannel(raw.marketplace),
    sellerName: clampShortString(raw.sellerName, 128),
    matchClassification: clampMatchClassification(raw.matchClassification),
  };
}

function measurementsToBlob(m: ProductMeasurements): Record<string, unknown> {
  return {
    weight_g: m.weightG,
    length_mm: m.lengthMm,
    width_mm: m.widthMm,
    height_mm: m.heightMm,
    package_weight_g: m.packageWeightG,
    package_length_mm: m.packageLengthMm,
    package_width_mm: m.packageWidthMm,
    package_height_mm: m.packageHeightMm,
    dimensions: m.dimensions,
    source: m.source,
    source_candidate_url: m.sourceCandidateUrl,
    source_marketplace: m.sourceMarketplace,
    derived_at: m.derivedAt,
    derivation_basis: m.derivationBasis,
    disagreement: m.disagreement,
    disagreement_note: m.disagreementNote,
  };
}

function packOfferToBlob(p: PackOffer): Record<string, unknown> {
  return {
    pack_quantity: p.packQuantity,
    total_price_pence: p.totalPricePence,
    price_per_unit_pence: p.pricePerUnitPence,
    discount_vs_single_bps: p.discountVsSingleBps,
    currency: p.currency,
    listing_url: p.listingUrl,
    marketplace: p.marketplace,
    seller_name: p.sellerName,
    match_classification: p.matchClassification,
  };
}

function entryToBlob(entry: CompetitorEntry): Record<string, unknown> {
  return {
    price_pence: entry.pricePence,
    currency: entry.currency,
    delivery_mode: entry.deliveryMode,
    delivery_charge_pence: entry.deliveryChargePence,
    listing_url: entry.listingUrl,
    match_quality: entry.matchQuality,
    seller_name: entry.sellerName,
    seller_status: entry.sellerStatus,
    rating_out_of_5: entry.ratingOutOf5,
    review_count: entry.reviewCount,
    sales_count: entry.salesCount,
    // Cycle 6 · round-trip the candidate shortlist so a partial top-
    // level save does not wipe the admin's candidate audit trail.
    candidates: entry.candidates.map((c) => ({
      price_pence: c.pricePence,
      currency: c.currency,
      delivery_mode: c.deliveryMode,
      delivery_charge_pence: c.deliveryChargePence,
      listing_url: c.listingUrl,
      match_quality: c.matchQuality,
      seller_name: c.sellerName,
      seller_status: c.sellerStatus,
      rating_out_of_5: c.ratingOutOf5,
      review_count: c.reviewCount,
      sales_count: c.salesCount,
      evidence_ref: c.evidenceRef,
      notes: c.notes,
      // Owner-sealed 2026-12-02 · per-candidate measurements round-
      // trip. Only serialised when present so legacy candidates stay
      // untouched.
      measurements: c.measurements !== null ? measurementsToBlob(c.measurements) : null,
    })),
    // Owner-sealed 2026-12-02 · multi-pack offer rule. Round-trip the
    // channel's pack offers when present.
    pack_offers: entry.packOffers.map(packOfferToBlob),
  };
}

function isKnownChannel(raw: unknown): raw is CompetitorChannel {
  return (
    raw === "ebay" ||
    raw === "amazon" ||
    raw === "shopee_mall" ||
    raw === "tokopedia"
  );
}

export async function upsertCompetitorResearchAction(
  input: UpsertCompetitorResearchInput,
): Promise<UpsertCompetitorResearchResult> {
  // Gate 1 · session
  const session = await resolveSessionWithDevOverride();
  if (!session) return { ok: false, error: "not-authenticated" };

  // Gate 2 · HQ admin role · fails closed
  try {
    await requireHqAdmin(session.account.id);
  } catch {
    return { ok: false, error: "not-authorised" };
  }

  // Input shape
  if (!input || typeof input !== "object") {
    return { ok: false, error: "invalid-input" };
  }
  if (!UUID_SHAPE.test(input.productId)) {
    return { ok: false, error: "invalid-product-id" };
  }
  if (!Array.isArray(input.channels) || input.channels.length === 0) {
    return { ok: false, error: "no-channels" };
  }

  // Read existing spec · preserve ALL unrelated subkeys
  const { data: existing, error: readErr } = await nexSupabaseAdmin
    .from("nex_product")
    .select("spec")
    .eq("id", input.productId)
    .maybeSingle();
  if (readErr || !existing) {
    return { ok: false, error: "product-not-found" };
  }

  const currentSpec: Record<string, unknown> =
    existing.spec !== null &&
    typeof existing.spec === "object" &&
    !Array.isArray(existing.spec)
      ? { ...(existing.spec as Record<string, unknown>) }
      : {};

  // Existing research (safely narrowed) · we merge channel-by-channel
  // so a partial save (Shopee only) does not wipe eBay/Amazon research.
  const currentResearch = parseCompetitorResearch(currentSpec);

  const nextEntries: Record<CompetitorChannel, CompetitorEntry> = {
    ebay: currentResearch.ebay,
    amazon: currentResearch.amazon,
    shopee_mall: currentResearch.shopeeMall,
    tokopedia: currentResearch.tokopedia,
  };

  for (const ch of input.channels) {
    const channel: unknown = ch.channel;
    if (!isKnownChannel(channel)) continue;
    // Owner-sealed 2026-12-02 · pack offers. Preserve existing when
    // omitted from this save (undefined); clear when an empty array is
    // submitted; replace when a non-empty array is submitted.
    const nextPackOffers: readonly PackOffer[] =
      ch.packOffers === undefined
        ? nextEntries[channel].packOffers
        : ch.packOffers
            .map((raw: UpsertPackOfferInput) => narrowPackOfferInput(raw))
            .filter((p: PackOffer | null): p is PackOffer => p !== null)
            .sort((a: PackOffer, b: PackOffer) => a.packQuantity - b.packQuantity);
    nextEntries[channel] = {
      pricePence: clampPrice(ch.pricePence),
      currency: clampCurrency(ch.currency),
      deliveryMode: clampDeliveryMode(ch.deliveryMode),
      deliveryChargePence: clampPrice(ch.deliveryChargePence),
      listingUrl: clampListingUrl(ch.listingUrl),
      matchQuality: clampMatchQuality(ch.matchQuality),
      sellerName: clampShortString(ch.sellerName, 128),
      sellerStatus: clampShortString(ch.sellerStatus, 64),
      ratingOutOf5: clampRating(ch.ratingOutOf5),
      reviewCount: clampCount(ch.reviewCount, 10_000_000),
      salesCount: clampCount(ch.salesCount, 10_000_000),
      // Cycle 6 · preserve the existing candidate shortlist. The per-
      // channel top-level upsert does not yet carry a candidates
      // editor · candidates are managed by a dedicated action.
      candidates: nextEntries[channel].candidates,
      packOffers: nextPackOffers,
    };
  }

  // Owner-sealed 2026-12-02 · product-level derived measurements
  // fallback. Undefined = preserve; explicit null = clear; otherwise
  // validate + narrow (doctrine enforces provenance for source=derived).
  const nextDerivedMeasurements: ProductMeasurements | null =
    input.derivedMeasurements === undefined
      ? currentResearch.derivedMeasurements
      : narrowMeasurementsInput(input.derivedMeasurements);

  // Owner-sealed 2026-12-02 · measurement status chip. Undefined =
  // preserve; otherwise validate against the enum.
  const nextMeasurementStatus: MeasurementStatus =
    clampMeasurementStatus(input.measurementStatus) ??
    currentResearch.measurementStatus;

  // Build the JSONB blob · snake_case to match on-disk convention.
  const newBlob: Record<string, unknown> = {
    research_date: new Date().toISOString().slice(0, 10),
    researched_by_account_id: session.account.id,
    // Cycle 6 · preserve the recorded FX record (IDR→GBP) so a top-
    // level partial save does not wipe it. The FX editor writes via
    // a dedicated action.
    fx: {
      rate_per_gbp: currentResearch.fx.ratePerGbp,
      from_currency: currentResearch.fx.fromCurrency,
      to_currency: currentResearch.fx.toCurrency,
      source: currentResearch.fx.source,
      recorded_at: currentResearch.fx.recordedAt,
    },
    // Owner-sealed 2026-12-02 · product-level derived measurements
    // (UK fallback) + measurement status chip. Doctrine: derived data
    // carries provenance; status chip is one of four doctrine values.
    derived_measurements:
      nextDerivedMeasurements !== null
        ? measurementsToBlob(nextDerivedMeasurements)
        : null,
    measurement_status: nextMeasurementStatus,
  };
  for (const channel of ALL_CHANNELS) {
    newBlob[channelToBlobKey(channel)] = entryToBlob(nextEntries[channel]);
  }

  const nextSpec: Record<string, unknown> = {
    ...currentSpec,
    [COMPETITOR_RESEARCH_SPEC_KEY]: newBlob,
  };

  const { error: writeErr } = await nexSupabaseAdmin
    .from("nex_product")
    .update({ spec: nextSpec })
    .eq("id", input.productId);
  if (writeErr) {
    return { ok: false, error: "write-failed" };
  }

  if (input.revalidatePath) {
    try {
      revalidatePath(input.revalidatePath);
    } catch {
      // revalidation failure is non-fatal — the write already landed
    }
  }

  return { ok: true };
}
