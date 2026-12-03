// src/lib/nex-native/multi-buy/public.ts
//
// Owner-sealed 2026-12-03 · X-Rated UNIVERSAL MULTI-BUY PRICING DOCTRINE.
//
// Public-boundary scrubber. The raw `MultiBuyQuote` carries the
// approved unit cost (pence) · that number is admin-only and MUST NOT
// cross to a customer-facing surface. This module emits a shape safe
// for the storefront product page / card: tier quantity, markup bps,
// unit price, total price, gross-margin bps, saving-vs-Buy1.
//
// Gross profit per unit / total is also stripped · a customer does
// not need to see how much the shop made on the line.

import { MULTI_BUY_STATUS, type MultiBuyQuote, type MultiBuyStatus } from "./types";

export interface PublicMultiBuyTier {
  readonly quantity: 1 | 3 | 10;
  readonly markupBps: number;
  readonly unitPricePence: number;
  readonly totalPricePence: number;
  readonly grossMarginBps: number;
  readonly savingVsBuy1Pence: number;
  readonly savingVsBuy1Bps: number;
}

export interface PublicMultiBuyQuote {
  readonly status: MultiBuyStatus;
  readonly tiers: readonly PublicMultiBuyTier[];
  readonly computedAt: string;
}

/**
 * Drop the raw approved cost + per-unit / per-line gross-profit fields
 * from a multi-buy quote so it can be serialised into a client page
 * prop or a public API response without leaking admin-only numbers.
 *
 * When status is COST_PENDING the result is still emitted (with an
 * empty `tiers`) so the storefront can render a "COST PENDING" chip
 * instead of silently hiding the row.
 */
export function toPublicMultiBuyQuote(
  quote: MultiBuyQuote,
): PublicMultiBuyQuote {
  return {
    status: quote.status,
    computedAt: quote.computedAt,
    tiers: quote.tiers.map((t) => ({
      quantity: t.quantity,
      markupBps: t.markupBps,
      unitPricePence: t.unitPricePence,
      totalPricePence: t.totalPricePence,
      grossMarginBps: t.grossMarginBps,
      savingVsBuy1Pence: t.savingVsBuy1Pence,
      savingVsBuy1Bps: t.savingVsBuy1Bps,
    })),
  };
}

/**
 * Tier selector for the storefront client. Same rule as
 * `selectTierForQuantity` on the raw quote: q∈[1,2]→Buy1,
 * q∈[3,9]→Buy3, q≥10→Buy10. Returns null when the quote is
 * COST_PENDING / RELEVANCE_PENDING or the chosen quantity is < 1.
 *
 * Owner re-sealed 2026-12-03 (second pass): q > 10 continues to
 * resolve to the Buy 10 tier. The product page line total is then
 * `tier.unitPricePence × quantity` with NO additional discount above
 * ten units · see the `_product-page-client.tsx` MultiBuyTierPanel
 * and the server-side `verifyMultiBuyLine` in `verify.ts` which
 * re-derives the same authoritative result from the approved cost.
 */
export function selectPublicTierForQuantity(
  quote: PublicMultiBuyQuote,
  chosenQuantity: number,
): PublicMultiBuyTier | null {
  if (quote.status !== MULTI_BUY_STATUS.READY) return null;
  if (!Number.isFinite(chosenQuantity) || chosenQuantity < 1) return null;
  const q = Math.floor(chosenQuantity);
  let selected: PublicMultiBuyTier | null = null;
  for (const tier of quote.tiers) {
    if (tier.quantity <= q) selected = tier;
  }
  return selected;
}
