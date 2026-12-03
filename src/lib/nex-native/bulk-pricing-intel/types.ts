// src/lib/nex-native/bulk-pricing-intel/types.ts
//
// Cycle 6 · owner-sealed 2026-12-02. Admin-only bulk-pricing
// intelligence · joins buyer-facing `__wholesale.tiers[].min_qty`
// to per-tier landed cost + markup + profit figures the admin uses
// to answer the owner's core question at a glance:
//
//   "Can we sell this product at a competitive price and still make
//    the required profit?"
//
// Pure types only · no imports. Safe in every runtime.
//
// Storage shape · nex_product.spec.__bulk_pricing_intel (JSONB
// subkey). The `__`-prefix matches the existing admin-only
// convention used by `spec.__pilot`, `spec.__wholesale`,
// `spec.__landed_cost`, `spec.__competitor_research`. These keys
// must be stripped at the public boundary · see `parse.ts`
// `scrubBulkPricingIntelFromSpec`.
//
// Relationship to the existing wholesale + landed-cost layers
//
//   · Buyer-facing wholesale tiers live at `spec.__wholesale.tiers[]`
//     (see `src/lib/nex-native/catalogue/wholesale-tiers.ts`). Those
//     records carry `min_qty` + `price_per_piece_pence` for the
//     buyer. We do NOT duplicate or replace that structure.
//
//   · Single-item landed cost lives at `spec.__landed_cost` (see
//     `src/lib/nex-native/landed-cost/types.ts`). That is the
//     product's approved UK unit cost. We do NOT duplicate it.
//
//   · THIS namespace adds an admin-only overlay keyed by `minQty`
//     that mirrors the wholesale tiers' `min_qty`. For each tier:
//       · per-piece landed cost (optional · when bulk purchasing
//         actually reduces our unit cost, admin records evidence
//         and overrides the single-item landed cost here).
//       · per-piece markup percentage.
//       · derived per-piece profit.
//       · non-standard markup flag · owner rule: a bulk markup that
//         differs from the standard 45 % must be clearly flagged
//         and must NEVER silently substitute for the single-item
//         markup.
//
//   When a tier intel row has no `landedCostPerPiecePence` set, the
//   admin UI falls back to the single-item landed cost from
//   `__landed_cost`. The derived markup/profit then reflect bulk
//   SELL price against single-item LAND cost, which is explicitly
//   annotated in the UI as "same landed cost · no evidenced bulk
//   discount recorded".
//
// Hard rules (owner-sealed)
//
//   · The card may DISPLAY recommended prices. It MUST NEVER mutate
//     `nex_product.price_pence`. All price changes remain admin-
//     approved via existing edit flows.
//   · A non-standard bulk markup (anything that resolves to a %
//     outside STANDARD_MARKUP_PCT ± MARKUP_TOLERANCE_PCT) must be
//     flagged as such in the UI and must never silently stand in
//     for the single-item markup.

export const BULK_PRICING_INTEL_SPEC_KEY = "__bulk_pricing_intel" as const;

/**
 * Standard markup percentage · 45 % on landed cost per rulebook Part 10.
 * Any bulk tier whose derived markup is NOT within
 * `MARKUP_TOLERANCE_PCT` of this value is flagged as non-standard.
 */
export const STANDARD_MARKUP_PCT = 45;

/**
 * Tolerance window around STANDARD_MARKUP_PCT. Example · 44.6 % rounds
 * to standard · 44.4 % is non-standard. Chosen narrow so a lot-level
 * discount is always surfaced, never buried in float noise.
 */
export const MARKUP_TOLERANCE_PCT = 0.5;

/**
 * Per-tier admin intelligence record. Tier identity is `minQty`, which
 * joins to the buyer-facing `__wholesale.tiers[].min_qty`. A tier intel
 * row with no matching wholesale tier is still parseable (so admin can
 * draft lot-costs before the buyer-facing tier is published) · but
 * the UI labels it ORPHAN until the wholesale tier is added.
 */
export interface BulkPricingTierIntel {
  readonly minQty: number;
  /** Admin-recommended per-piece sell price in GBP pence. May duplicate
   *  the buyer-facing wholesale tier price · stored here so the admin
   *  can compare "what we sell at" against "what we cost" without
   *  reading two spec blobs. Null when no recommendation yet. */
  readonly sellPricePerPiecePence: number | null;
  /** Per-piece landed cost in GBP pence · evidenced bulk-purchase cost.
   *  Null when no evidenced bulk discount exists · UI falls back to
   *  the single-item landed cost from `__landed_cost`. */
  readonly landedCostPerPiecePence: number | null;
  /** Markup percentage · owner-recorded. When null, the UI derives it
   *  from `sellPricePerPiecePence` and the effective landed cost. */
  readonly markupPct: number | null;
  /** True when the (derived or recorded) markup falls outside
   *  `STANDARD_MARKUP_PCT ± MARKUP_TOLERANCE_PCT`. Per owner rule a
   *  non-standard markup must be flagged clearly, never silent. */
  readonly isNonStandardMarkup: boolean;
  readonly evidenceRef: string | null;
  readonly notes: string | null;
}

/**
 * Top-level admin intel record. Tiers are keyed by `minQty` · duplicate
 * `minQty` entries are rejected by the parser.
 */
export interface BulkPricingIntel {
  readonly tiers: readonly BulkPricingTierIntel[];
  readonly updatedAt: string | null;
  readonly updatedByAccountId: string | null;
}

/** Raw JSONB shape as stored. Every field optional. */
export interface BulkPricingTierIntelBlob {
  readonly min_qty?: number;
  readonly sell_price_per_piece_pence?: number;
  readonly landed_cost_per_piece_pence?: number;
  readonly markup_pct?: number;
  readonly evidence_ref?: string;
  readonly notes?: string;
}

export interface BulkPricingIntelBlob {
  readonly tiers?: readonly BulkPricingTierIntelBlob[];
  readonly updated_at?: string;
  readonly updated_by_account_id?: string;
}

export const EMPTY_BULK_PRICING_INTEL: BulkPricingIntel = {
  tiers: [],
  updatedAt: null,
  updatedByAccountId: null,
};
