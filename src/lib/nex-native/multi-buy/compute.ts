// src/lib/nex-native/multi-buy/compute.ts
//
// Owner-sealed 2026-12-03 · X-Rated UNIVERSAL MULTI-BUY PRICING DOCTRINE.
//
//   Buy  1  →  cost × 1.50   (50 % markup floor)
//   Buy  3  →  cost × 1.40   (40 % markup floor)
//   Buy 10  →  cost × 1.30   (30 % markup floor)
//
// Pure function · no I/O · deterministic · safe in every runtime.
// Reuses `deriveGrossMarginPct` from `../landed-cost/markup` to stay
// single-source-of-truth for margin math (doctrine: "Do not create a
// disconnected second pricing system").
//
// Rounding: Math.ceil on the unit price. This guarantees the effective
// markup after integer-pence coercion is AT LEAST the sealed floor.
// Rounding half-to-even / round-to-nearest would occasionally drop the
// realised markup below the floor (e.g. cost 333p · round → 466p →
// realised 39.94 %, below the 40 % floor). Ceiling costs the buyer
// pennies in rare cases; the owner's sealed floor is preserved every
// time.

import { deriveGrossMarginPct } from "../landed-cost/markup";
import {
  isIndustryRelevanceQualified,
  type IndustryRelevanceStatus,
} from "../industry-relevance/types";
import {
  MULTI_BUY_STATUS,
  TIER_BUY_1,
  TIER_MARKUP_BPS,
  TIER_ORDER,
  type MultiBuyQuote,
  type MultiBuyTier,
  type MultiBuyTierQuantity,
} from "./types";

function isValidCost(cost: number | null): cost is number {
  return (
    typeof cost === "number" &&
    Number.isFinite(cost) &&
    cost > 0 &&
    Number.isInteger(cost)
  );
}

/**
 * Compute the per-tier unit price in pence. Pure integer math except
 * for the markup division, which is immediately ceiled to integer
 * pence. The markup floor (bps / 10 000) is preserved exactly.
 */
function tierUnitPricePence(
  approvedUnitCostPence: number,
  markupBps: number,
): number {
  // price = cost + cost × markupBps / 10000
  // Do the division last so intermediate math stays in integer space.
  const markupPence = (approvedUnitCostPence * markupBps) / 10000;
  return Math.ceil(approvedUnitCostPence + markupPence);
}

/**
 * Build the three-tier quote for one product.
 *
 *  - When `industryRelevanceStatus` is provided and is NOT `QUALIFIED`
 *    (per Master Rulebook Part 18, added 2026-12-03): returns
 *    `{ status: "RELEVANCE_PENDING", tiers: [] }`. This gate takes
 *    PRECEDENCE over cost — a product that hasn't passed the
 *    industry-relevance test MUST NOT have multi-buy tiers computed
 *    even if the landed cost is approved.
 *  - When `approvedUnitCostPence` is null, zero, negative, non-finite,
 *    or not an integer: returns `{ status: "COST_PENDING", tiers: [] }`.
 *    The UI MUST surface "COST PENDING" rather than inventing prices.
 *  - Otherwise: returns `{ status: "READY", tiers: [buy1, buy3, buy10] }`
 *    in canonical TIER_ORDER.
 *
 * `industryRelevanceStatus` is OPTIONAL to preserve backwards
 * compatibility with existing call sites + unit tests that pre-date
 * the gate. When omitted, the function behaves exactly as before
 * (cost-only gating). Call sites that render on customer-facing
 * surfaces MUST pass the status to enforce the gate.
 *
 * `now` is injectable for deterministic tests. In production, callers
 * pass `new Date()` or let it default.
 */
export function computeMultiBuyQuote(
  approvedUnitCostPence: number | null,
  now: Date = new Date(),
  industryRelevanceStatus?: IndustryRelevanceStatus,
): MultiBuyQuote {
  const computedAt = now.toISOString();

  // Industry-relevance gate FIRST · doctrine Part 18 §18.6. If the
  // status is provided and not QUALIFIED, do not compute tiers even
  // if cost is approved. If the status is NOT provided (legacy call
  // site), fall through to the cost gate to preserve existing
  // behaviour · the enforcement is additive, not a breaking change.
  if (
    industryRelevanceStatus !== undefined &&
    !isIndustryRelevanceQualified(industryRelevanceStatus)
  ) {
    return {
      status: MULTI_BUY_STATUS.RELEVANCE_PENDING,
      approvedUnitCostPence: isValidCost(approvedUnitCostPence)
        ? approvedUnitCostPence
        : null,
      tiers: [],
      computedAt,
    };
  }

  if (!isValidCost(approvedUnitCostPence)) {
    return {
      status: MULTI_BUY_STATUS.COST_PENDING,
      approvedUnitCostPence: null,
      tiers: [],
      computedAt,
    };
  }

  const cost = approvedUnitCostPence;

  // Pre-compute the Buy 1 unit price · needed for savingVsBuy1 on the
  // other tiers.
  const buy1UnitPrice = tierUnitPricePence(cost, TIER_MARKUP_BPS[TIER_BUY_1]);

  const tiers: MultiBuyTier[] = TIER_ORDER.map(
    (quantity: MultiBuyTierQuantity): MultiBuyTier => {
      const markupBps = TIER_MARKUP_BPS[quantity];
      const unitPricePence = tierUnitPricePence(cost, markupBps);
      const totalPricePence = unitPricePence * quantity;
      const grossProfitPerUnitPence = unitPricePence - cost;
      const grossProfitTotalPence = grossProfitPerUnitPence * quantity;

      // Reuse landed-cost margin math for single source of truth.
      const marginPct = deriveGrossMarginPct(unitPricePence, cost);
      // marginPct is rounded to 2 decimals in pct form · convert to bps.
      const grossMarginBps =
        marginPct === null ? 0 : Math.round(marginPct * 100);

      const buy1EquivalentTotal = buy1UnitPrice * quantity;
      const savingVsBuy1Pence = buy1EquivalentTotal - totalPricePence;
      const savingVsBuy1Bps =
        buy1EquivalentTotal > 0
          ? Math.round((savingVsBuy1Pence / buy1EquivalentTotal) * 10000)
          : 0;

      return {
        quantity,
        markupBps,
        unitPricePence,
        totalPricePence,
        grossProfitPerUnitPence,
        grossProfitTotalPence,
        grossMarginBps,
        savingVsBuy1Pence,
        savingVsBuy1Bps,
      };
    },
  );

  return {
    status: MULTI_BUY_STATUS.READY,
    approvedUnitCostPence: cost,
    tiers,
    computedAt,
  };
}

/**
 * Find the tier that applies to a chosen order quantity. Doctrine:
 * the chosen tier is the LARGEST tier whose `quantity <= chosen`. So
 * q=1 → Buy 1, q=2 → Buy 1, q=3..9 → Buy 3, q=10+ → Buy 10.
 * Returns null when the quote is COST_PENDING or the chosen quantity
 * is < 1.
 *
 * Owner re-sealed 2026-12-03 (second pass): for any q > 10 the applied
 * tier is Buy 10 and the resulting line total is
 * `Buy 10 unit price × quantity` · see `verify.ts`. No further discount
 * is applied beyond ten units. The storefront +/− controls and the
 * three Buy 1 / Buy 3 / Buy 10 chips both route through this selector
 * so the UX and the server verifier agree exactly.
 */
export function selectTierForQuantity(
  quote: MultiBuyQuote,
  chosenQuantity: number,
): MultiBuyTier | null {
  if (quote.status !== MULTI_BUY_STATUS.READY) return null;
  if (!Number.isFinite(chosenQuantity) || chosenQuantity < 1) return null;
  const q = Math.floor(chosenQuantity);
  let selected: MultiBuyTier | null = null;
  for (const tier of quote.tiers) {
    if (tier.quantity <= q) selected = tier;
  }
  return selected;
}
