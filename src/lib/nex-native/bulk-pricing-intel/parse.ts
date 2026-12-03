// src/lib/nex-native/bulk-pricing-intel/parse.ts
//
// Cycle 6 · owner-sealed 2026-12-02. Parse + scrub helpers for the
// admin-only bulk-pricing intelligence blob stored at
// `nex_product.spec.__bulk_pricing_intel`.
//
// Pure functions · no I/O · safe in every runtime.
//
// This module exposes:
//   · parseBulkPricingIntel(spec)         — narrow raw JSONB → safe
//     `BulkPricingIntel` with duplicate `minQty` entries dropped and
//     every field defensively validated.
//   · scrubBulkPricingIntelFromSpec(spec) — strip the admin-only
//     subkey before public rendering.
//   · deriveTierMarkupPct(sellPricePence, landedCostPence) — safe
//     markup derivation. Returns null when inputs are not usable.
//   · deriveTierProfitPencePerPiece(sell, landed) — safe per-piece
//     profit derivation. Returns null when inputs are not usable.
//   · isMarkupNonStandard(pct) — true when outside the standard-±-
//     tolerance window.
//
// Non-standard markup is flagged in two places:
//   · `BulkPricingTierIntel.isNonStandardMarkup` carries the decision
//     the parser made from whatever markup was recorded or derivable.
//   · UI code calls `isMarkupNonStandard()` directly when the
//     effective markup must be re-derived at render time (e.g. when
//     the admin edits sell price without yet saving).

import {
  BULK_PRICING_INTEL_SPEC_KEY,
  EMPTY_BULK_PRICING_INTEL,
  MARKUP_TOLERANCE_PCT,
  STANDARD_MARKUP_PCT,
  type BulkPricingIntel,
  type BulkPricingTierIntel,
} from "./types";

function narrowPositiveInt(raw: unknown): number | null {
  if (typeof raw !== "number" || !Number.isFinite(raw)) return null;
  if (raw <= 0 || raw > 1_000_000) return null;
  return Math.round(raw);
}

function narrowNonNegativePencePence(raw: unknown): number | null {
  if (typeof raw !== "number" || !Number.isFinite(raw)) return null;
  if (raw < 0 || raw > 1_000_000_00) return null; // cap at £1,000,000 / piece
  return Math.round(raw);
}

function narrowMarkupPct(raw: unknown): number | null {
  if (typeof raw !== "number" || !Number.isFinite(raw)) return null;
  // Allow negative markups to be surfaced (admin may be selling at a
  // loss during a clearance). Cap at ±1000 % to guard against obvious
  // garbage without hiding a real sentinel.
  if (raw < -100 || raw > 1000) return null;
  return Math.round(raw * 10) / 10;
}

function narrowString(raw: unknown, max = 1024): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (trimmed.length === 0 || trimmed.length > max) return null;
  return trimmed;
}

/**
 * Derive markup percentage from sell + landed. Null when either input
 * is null or when landed is 0 (dividing by zero · meaningless).
 * Returns a number rounded to 1 decimal.
 */
export function deriveTierMarkupPct(
  sellPricePence: number | null,
  landedCostPence: number | null,
): number | null {
  if (sellPricePence === null || landedCostPence === null) return null;
  if (!Number.isFinite(sellPricePence) || !Number.isFinite(landedCostPence)) {
    return null;
  }
  if (landedCostPence <= 0) return null;
  const raw = ((sellPricePence - landedCostPence) / landedCostPence) * 100;
  return Math.round(raw * 10) / 10;
}

/**
 * Per-piece profit in pence (sell − landed). Null when either input is
 * null or non-finite. Negative values are preserved · a loss-leading
 * bulk tier is still visible to the admin.
 */
export function deriveTierProfitPencePerPiece(
  sellPricePence: number | null,
  landedCostPence: number | null,
): number | null {
  if (sellPricePence === null || landedCostPence === null) return null;
  if (!Number.isFinite(sellPricePence) || !Number.isFinite(landedCostPence)) {
    return null;
  }
  return sellPricePence - landedCostPence;
}

/**
 * True when the markup is outside STANDARD_MARKUP_PCT ±
 * MARKUP_TOLERANCE_PCT. Null markup is NOT non-standard (it's unknown);
 * the caller decides whether to render a warning for unknown markup.
 */
export function isMarkupNonStandard(markupPct: number | null): boolean {
  if (markupPct === null) return false;
  return Math.abs(markupPct - STANDARD_MARKUP_PCT) > MARKUP_TOLERANCE_PCT;
}

function narrowTier(raw: unknown): BulkPricingTierIntel | null {
  if (raw === null || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;

  const minQty = narrowPositiveInt(obj.min_qty);
  if (minQty === null) return null; // tier identity is mandatory

  const sellPricePerPiecePence = narrowNonNegativePencePence(
    obj.sell_price_per_piece_pence,
  );
  const landedCostPerPiecePence = narrowNonNegativePencePence(
    obj.landed_cost_per_piece_pence,
  );

  // Recorded markup wins · fallback to derivation when both prices
  // are present.
  const recordedMarkup = narrowMarkupPct(obj.markup_pct);
  const derivedMarkup =
    recordedMarkup === null
      ? deriveTierMarkupPct(sellPricePerPiecePence, landedCostPerPiecePence)
      : null;
  const effectiveMarkup = recordedMarkup ?? derivedMarkup;

  return {
    minQty,
    sellPricePerPiecePence,
    landedCostPerPiecePence,
    markupPct: effectiveMarkup,
    isNonStandardMarkup: isMarkupNonStandard(effectiveMarkup),
    evidenceRef: narrowString(obj.evidence_ref, 256),
    notes: narrowString(obj.notes, 1024),
  };
}

/**
 * Narrow a raw spec object into a safe `BulkPricingIntel`. Returns
 * `EMPTY_BULK_PRICING_INTEL` for any invalid input so callers never
 * need to branch on malformed data.
 *
 * Duplicate `minQty` entries are DROPPED (first occurrence wins) ·
 * matches the wholesale tier parser's behaviour.
 */
export function parseBulkPricingIntel(spec: unknown): BulkPricingIntel {
  if (spec === null || typeof spec !== "object") {
    return EMPTY_BULK_PRICING_INTEL;
  }
  const specObj = spec as Record<string, unknown>;
  const blob = specObj[BULK_PRICING_INTEL_SPEC_KEY];
  if (blob === null || typeof blob !== "object") {
    return EMPTY_BULK_PRICING_INTEL;
  }
  const b = blob as Record<string, unknown>;

  const seenMinQty = new Set<number>();
  const tiers: BulkPricingTierIntel[] = [];
  const rawTiers = b.tiers;
  if (Array.isArray(rawTiers)) {
    for (const entry of rawTiers) {
      const tier = narrowTier(entry);
      if (tier === null) continue;
      if (seenMinQty.has(tier.minQty)) continue;
      seenMinQty.add(tier.minQty);
      tiers.push(tier);
    }
  }

  // Ascending by minQty · deterministic display order.
  tiers.sort((a, b) => a.minQty - b.minQty);

  return {
    tiers,
    updatedAt: narrowString(b.updated_at, 64),
    updatedByAccountId: narrowString(b.updated_by_account_id, 64),
  };
}

/**
 * Strip the admin-only bulk-pricing-intel subkey before a spec object
 * crosses to a public surface. Narrow: only removes
 * `__bulk_pricing_intel`. Returns a shallow clone · input never
 * mutated.
 */
export function scrubBulkPricingIntelFromSpec(
  spec: Record<string, unknown> | null | undefined,
): Record<string, unknown> | null {
  if (spec === null || spec === undefined) return null;
  if (typeof spec !== "object") return null;
  if (!(BULK_PRICING_INTEL_SPEC_KEY in spec)) return spec;
  const clone: Record<string, unknown> = {};
  for (const key of Object.keys(spec)) {
    if (key === BULK_PRICING_INTEL_SPEC_KEY) continue;
    clone[key] = spec[key];
  }
  return clone;
}
