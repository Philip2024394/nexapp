// src/lib/nex-native/multi-buy/verify.ts
//
// Owner-sealed 2026-12-03 · X-Rated UNIVERSAL MULTI-BUY PRICING DOCTRINE.
//
// Server-side validator. Pure function · no I/O. The caller fetches
// the product's approved unit cost (parseLandedCost → landedUnitCostPence
// when !isProvisional) and feeds it here together with the claim the
// customer's basket is sending over the wire. We re-derive the tier
// from the approved cost and compare to the claim.
//
// DOCTRINE: never trust a client-supplied price. The result of this
// function is the authoritative price that must be written to the
// order record. If the claim disagrees with the derivation, the
// response is a rejection — the order submit path must refuse the
// line and never fall back to the client's number.

import { computeMultiBuyQuote, selectTierForQuantity } from "./compute";
import { MULTI_BUY_STATUS, type MultiBuyTier } from "./types";

export interface MultiBuyLineClaim {
  readonly quantity: number;
  readonly tierQuantity?: 1 | 3 | 10;
  readonly markupBps?: number;
  readonly unitPricePence?: number;
  readonly totalPricePence?: number;
}

export type MultiBuyVerifyResult =
  | {
      readonly ok: true;
      readonly authoritativeTier: MultiBuyTier;
      readonly quantity: number;
      readonly unitPricePence: number;
      readonly totalPricePence: number;
    }
  | {
      readonly ok: false;
      readonly reason:
        | "COST_PENDING"
        | "INVALID_QUANTITY"
        | "NO_TIER_FOR_QUANTITY"
        | "TIER_MISMATCH"
        | "MARKUP_MISMATCH"
        | "UNIT_PRICE_MISMATCH"
        | "TOTAL_PRICE_MISMATCH";
      readonly authoritative: null | {
        readonly tierQuantity: 1 | 3 | 10;
        readonly unitPricePence: number;
        readonly totalPricePence: number;
        readonly markupBps: number;
      };
    };

/**
 * Verify a customer-supplied multi-buy claim against the approved unit
 * cost held server-side. All comparisons are exact integer equality on
 * pence / bps values — the client runs the same pure function on the
 * same inputs, so any mismatch is either tampering or a cost that was
 * updated between add-to-cart and submit.
 *
 * `approvedUnitCostPence` MUST be the parsed, non-provisional landed
 * cost from the DB row · NEVER a client-supplied value.
 */
export function verifyMultiBuyLine(
  approvedUnitCostPence: number | null,
  claim: MultiBuyLineClaim,
  now: Date = new Date(),
): MultiBuyVerifyResult {
  if (!Number.isFinite(claim.quantity) || claim.quantity < 1) {
    return { ok: false, reason: "INVALID_QUANTITY", authoritative: null };
  }
  const quantity = Math.floor(claim.quantity);

  const quote = computeMultiBuyQuote(approvedUnitCostPence, now);
  if (quote.status !== MULTI_BUY_STATUS.READY) {
    return { ok: false, reason: "COST_PENDING", authoritative: null };
  }

  const authoritativeTier = selectTierForQuantity(quote, quantity);
  if (authoritativeTier === null) {
    return { ok: false, reason: "NO_TIER_FOR_QUANTITY", authoritative: null };
  }

  const authoritativeTotal = authoritativeTier.unitPricePence * quantity;
  const authoritative = {
    tierQuantity: authoritativeTier.quantity,
    unitPricePence: authoritativeTier.unitPricePence,
    totalPricePence: authoritativeTotal,
    markupBps: authoritativeTier.markupBps,
  };

  // Each claim field is OPTIONAL · only check what the client sent.
  // The doctrine is: the authoritative result stands regardless · we
  // only reject when the client DID send a value and it disagrees,
  // which is the tampering signal we want to raise loudly.
  if (
    claim.tierQuantity !== undefined &&
    claim.tierQuantity !== authoritativeTier.quantity
  ) {
    return { ok: false, reason: "TIER_MISMATCH", authoritative };
  }
  if (
    claim.markupBps !== undefined &&
    claim.markupBps !== authoritativeTier.markupBps
  ) {
    return { ok: false, reason: "MARKUP_MISMATCH", authoritative };
  }
  if (
    claim.unitPricePence !== undefined &&
    claim.unitPricePence !== authoritativeTier.unitPricePence
  ) {
    return { ok: false, reason: "UNIT_PRICE_MISMATCH", authoritative };
  }
  if (
    claim.totalPricePence !== undefined &&
    claim.totalPricePence !== authoritativeTotal
  ) {
    return { ok: false, reason: "TOTAL_PRICE_MISMATCH", authoritative };
  }

  return {
    ok: true,
    authoritativeTier,
    quantity,
    unitPricePence: authoritativeTier.unitPricePence,
    totalPricePence: authoritativeTotal,
  };
}
