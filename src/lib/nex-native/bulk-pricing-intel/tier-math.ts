// src/lib/nex-native/bulk-pricing-intel/tier-math.ts
//
// Owner Req 2 · owner-sealed 2026-12-02. Every bulk tier must surface
// SEVEN admin-facing figures so the commercial decision is never
// hidden inside the UI:
//
//   1. Quantity                       · tier.minQty
//   2. Unit selling price             · tier.sellPricePerPiecePence
//   3. Total selling price            · qty × unit sell
//   4. Unit landed cost               · tier.landedCostPerPiecePence  (or
//                                       fallback to single-item landed)
//   5. Total gross profit             · qty × (unit sell − unit landed)
//   6. Markup %                       · (unit sell − unit landed) / landed
//   7. Gross margin %                 · (unit sell − unit landed) / unit sell
//
// Owner rule: "Do not assume bulk landed-cost savings without evidence."
//   → `resolveLandedCostSource` returns `"tier_evidenced"` when the tier
//     carries its own `landedCostPerPiecePence`, and `"single_item_fallback"`
//     when we re-use the product's single-item landed cost. The UI MUST
//     label the row accordingly — never silently substitute bulk savings.
//
// Owner rule: "Preserve the standard 45 % single-item markup rule. Clearly
// identify any non-standard bulk markup."
//   → `isNonStandardMarkup` is emitted on every tier whose derived markup
//     falls outside STANDARD_MARKUP_PCT ± MARKUP_TOLERANCE_PCT.
//
// Pure functions · no I/O · safe in every runtime.

import {
  deriveGrossMarginPct,
  deriveGrossProfitPence,
  deriveMarkupPct,
} from "../landed-cost/markup";
import { isMarkupNonStandard } from "./parse";
import type { BulkPricingTierIntel } from "./types";

/** Which landed-cost source was used for a tier. */
export type LandedCostSource =
  | "tier_evidenced" // tier.landedCostPerPiecePence was present
  | "single_item_fallback" // used product-level single-item landed cost
  | "unknown"; // neither available

/**
 * Compute the effective per-piece landed cost for a tier.
 *
 *   · If the tier carries its own `landedCostPerPiecePence`, that
 *     evidenced bulk-purchase cost wins.
 *   · Otherwise we fall back to the single-item landed cost (if the
 *     caller passed one). The source is returned so the UI can label
 *     "same landed cost · no evidenced bulk discount recorded".
 *   · If neither exists, the pence value is null and source is "unknown".
 */
export function resolveTierLandedCostPence(
  tier: BulkPricingTierIntel,
  singleItemLandedCostPence: number | null,
): {
  readonly pence: number | null;
  readonly source: LandedCostSource;
} {
  if (
    tier.landedCostPerPiecePence !== null &&
    Number.isFinite(tier.landedCostPerPiecePence) &&
    tier.landedCostPerPiecePence >= 0
  ) {
    return { pence: tier.landedCostPerPiecePence, source: "tier_evidenced" };
  }
  if (
    singleItemLandedCostPence !== null &&
    Number.isFinite(singleItemLandedCostPence) &&
    singleItemLandedCostPence >= 0
  ) {
    return {
      pence: singleItemLandedCostPence,
      source: "single_item_fallback",
    };
  }
  return { pence: null, source: "unknown" };
}

/** The fully-derived figures for one tier. Every numeric field is null
 *  when an input is missing · the UI must render dash/COMPARISON PENDING
 *  rather than invent a value. */
export interface TierFigures {
  readonly minQty: number;
  readonly unitSellPence: number | null;
  readonly totalSellPence: number | null;
  readonly unitLandedPence: number | null;
  readonly landedCostSource: LandedCostSource;
  readonly totalLandedPence: number | null;
  readonly unitGrossProfitPence: number | null;
  readonly totalGrossProfitPence: number | null;
  readonly markupPct: number | null;
  readonly grossMarginPct: number | null;
  readonly isNonStandardMarkup: boolean;
}

/**
 * Compute all seven owner-mandated figures for a single tier, given the
 * product's single-item landed cost for the fallback path.
 *
 * `tier.markupPct` (recorded) wins over the derived value · this lets
 * the admin lock a non-standard discount markup against drift when
 * landed or sell prices are edited elsewhere.
 */
export function computeTierFigures(
  tier: BulkPricingTierIntel,
  singleItemLandedCostPence: number | null,
): TierFigures {
  const landed = resolveTierLandedCostPence(tier, singleItemLandedCostPence);
  const unitSell = tier.sellPricePerPiecePence;
  const unitLanded = landed.pence;

  const totalSellPence =
    unitSell !== null && Number.isFinite(unitSell)
      ? Math.round(unitSell * tier.minQty)
      : null;
  const totalLandedPence =
    unitLanded !== null && Number.isFinite(unitLanded)
      ? Math.round(unitLanded * tier.minQty)
      : null;

  const unitGrossProfitPence = deriveGrossProfitPence(unitSell, unitLanded);
  const totalGrossProfitPence =
    unitGrossProfitPence !== null
      ? unitGrossProfitPence * tier.minQty
      : null;

  const derivedMarkupPct = deriveMarkupPct(unitSell, unitLanded);
  const markupPct =
    tier.markupPct !== null && Number.isFinite(tier.markupPct)
      ? tier.markupPct
      : derivedMarkupPct;

  const grossMarginPct = deriveGrossMarginPct(unitSell, unitLanded);

  return {
    minQty: tier.minQty,
    unitSellPence: unitSell,
    totalSellPence,
    unitLandedPence: unitLanded,
    landedCostSource: landed.source,
    totalLandedPence,
    unitGrossProfitPence,
    totalGrossProfitPence,
    markupPct,
    grossMarginPct,
    isNonStandardMarkup: isMarkupNonStandard(markupPct),
  };
}

/** Compute figures for every tier. Preserves input order · callers that
 *  want sorted-by-minQty should sort the input first. */
export function computeAllTierFigures(
  tiers: readonly BulkPricingTierIntel[],
  singleItemLandedCostPence: number | null,
): readonly TierFigures[] {
  return tiers.map((t) => computeTierFigures(t, singleItemLandedCostPence));
}
