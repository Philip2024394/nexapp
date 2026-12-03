// src/lib/nex-native/multi-buy/types.ts
//
// Owner-sealed 2026-12-03 · X-Rated UNIVERSAL MULTI-BUY PRICING DOCTRINE.
//
// Every X-Rated product offers three fixed purchase tiers computed from
// the approved unit cost (landed cost · spec.__landed_cost.landedUnitCostPence):
//
//   Buy  1  →  cost × 1.50   (50 % markup on cost · ~33.33 % gross margin)
//   Buy  3  →  cost × 1.40   (40 % markup on cost · ~28.57 % gross margin)
//   Buy 10  →  cost × 1.30   (30 % markup on cost · ~23.08 % gross margin)
//
// These are FLOOR markups. Rounding uses Math.ceil so the effective
// markup can never drop below the sealed percentage — if cost = 333p,
// Buy 3 unit price = ceil(333 × 1.4) = 467p (not 466p), preserving the
// 40 % floor even after integer-pence coercion.
//
// Markup is expressed internally in basis points (bps) to keep the math
// integer-exact. 10 000 bps = 100 %. 5 000 bps = 50 %.
//
// COST_PENDING state: when the approved unit cost is null, zero, or
// non-finite, the quote carries `status = "COST_PENDING"` and NO tier
// prices. The HQ UI and the storefront show "COST PENDING" instead of
// inventing numbers (doctrine: never auto-mutate live prices).
//
// Owner re-sealed 2026-12-03 (second pass · explicit storefront UX):
//
//   Storefront quantity → tier mapping (also owner-sealed):
//     q ∈ [1, 2]   → Buy 1  unit price
//     q ∈ [3, 9]   → Buy 3  unit price
//     q = 10       → Buy 10 unit price
//     q > 10       → Buy 10 unit price (no further discount above 10)
//
//   The storefront product page renders THREE selectable chips —
//   Buy 1 / Buy 3 / Buy 10 — that drive the quantity selector. The
//   +/− controls follow the same tier mapping. The line total above
//   10 is simply `Buy 10 unit price × quantity`: each incremental
//   unit past the tenth charges the same per-unit price as the tenth.
//
//   Server authority is unchanged. The verify.ts module re-derives
//   the tier from the approved unit cost held server-side · it is the
//   authoritative price written to the order record. The chips, the
//   +/− controls and the panel only RENDER prices sourced from the
//   server-generated PublicMultiBuyQuote · the browser never computes
//   a tier price locally and never submits a client-chosen price.
//
// Pure types + constants only · no imports · safe in every runtime.

export const MULTI_BUY_DOCTRINE_SEALED_AT = "2026-12-03" as const;

/** Tier purchase quantities · doctrine-sealed, do not edit. */
export const TIER_BUY_1 = 1 as const;
export const TIER_BUY_3 = 3 as const;
export const TIER_BUY_10 = 10 as const;

export type MultiBuyTierQuantity =
  | typeof TIER_BUY_1
  | typeof TIER_BUY_3
  | typeof TIER_BUY_10;

/**
 * Markup floor expressed in basis points. 5 000 bps = 50 %.
 * Doctrine-sealed · do not edit without owner approval.
 */
export const MARKUP_BPS_BUY_1 = 5000 as const; //  50 %
export const MARKUP_BPS_BUY_3 = 4000 as const; //  40 %
export const MARKUP_BPS_BUY_10 = 3000 as const; // 30 %

export const TIER_MARKUP_BPS: Readonly<Record<MultiBuyTierQuantity, number>> = {
  [TIER_BUY_1]: MARKUP_BPS_BUY_1,
  [TIER_BUY_3]: MARKUP_BPS_BUY_3,
  [TIER_BUY_10]: MARKUP_BPS_BUY_10,
};

/** Canonical tier order used everywhere the three tiers are rendered. */
export const TIER_ORDER: readonly MultiBuyTierQuantity[] = [
  TIER_BUY_1,
  TIER_BUY_3,
  TIER_BUY_10,
];

export const MULTI_BUY_STATUS = {
  READY: "READY",
  COST_PENDING: "COST_PENDING",
  /**
   * Added 2026-12-03 per Master Rulebook Part 18. Industry-relevance
   * gate has not returned `QUALIFIED` for this product · multi-buy
   * tiers MUST NOT be computed. UI surfaces "RELEVANCE PENDING"
   * instead of inventing prices for a non-qualified SKU.
   */
  RELEVANCE_PENDING: "RELEVANCE_PENDING",
} as const;
export type MultiBuyStatus =
  (typeof MULTI_BUY_STATUS)[keyof typeof MULTI_BUY_STATUS];

/**
 * A single tier line. All monetary values in pence. `savingVsBuy1Pence`
 * is `(unitPriceBuy1 × quantity) − totalPricePence` · 0 for the Buy 1
 * tier itself. `grossMarginBps` is bps-form of the gross margin on the
 * selling price · for Buy 1 at 50 % markup = 3 333 bps (≈ 33.33 %).
 */
export interface MultiBuyTier {
  readonly quantity: MultiBuyTierQuantity;
  readonly markupBps: number;
  readonly unitPricePence: number;
  readonly totalPricePence: number;
  readonly grossProfitPerUnitPence: number;
  readonly grossProfitTotalPence: number;
  readonly grossMarginBps: number;
  readonly savingVsBuy1Pence: number;
  readonly savingVsBuy1Bps: number;
}

/**
 * Multi-buy quote for one product. `tiers` is always empty when
 * `status === "COST_PENDING"` — the UI MUST NOT fabricate tier prices
 * in that branch. When `status === "READY"`, `tiers.length === 3` in
 * canonical TIER_ORDER.
 */
export interface MultiBuyQuote {
  readonly status: MultiBuyStatus;
  readonly approvedUnitCostPence: number | null;
  readonly tiers: readonly MultiBuyTier[];
  readonly computedAt: string;
}
