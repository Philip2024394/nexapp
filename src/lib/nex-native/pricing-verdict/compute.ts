// src/lib/nex-native/pricing-verdict/compute.ts
//
// Cycle 6+ · owner-sealed 2026-12-02 · improvement 3.
//
// Expanded verdict taxonomy for the HQ product card. Replaces the
// four-state Phase-1 verdict (Competitive / Marginal / Priced above
// market / Insufficient data) with a sharper three-state taxonomy
// plus the preserved Insufficient-data escape:
//
//   · Competitive   · X-Rated recommended ≤ cheapest competitor.
//   · Review price  · X-Rated recommended > cheapest competitor.
//   · Unprofitable  · can't compete without falling below the
//                     approved minimum return floor.
//   · Insufficient data · no VERIFIED UK candidate captured.
//
// Also surfaces a `promotionActive` flag when the benchmark candidate
// itself is a time-limited promo · the UI must warn "promo vs floor
// price" so the admin never anchors on a disappearing deal.
//
// Pure functions · no I/O · deterministic. Reference `now` is
// injectable for testing the promotion-end-date boundary.

import {
  APPROVED_MIN_RETURN_PCT,
  floorSellPricePence,
} from "@/lib/nex-native/landed-cost/markup";
import type {
  CompetitorCandidate,
  CompetitorResearch,
} from "@/lib/nex-native/competitor-research/types";
import {
  computeUkBenchmark,
  type UkBenchmark,
} from "@/lib/nex-native/competitor-research/benchmark";

export type PricingVerdict =
  | "competitive"
  | "review_price"
  | "unprofitable"
  | "insufficient_data";

export const VERDICT_LABEL: Record<PricingVerdict, string> = {
  competitive: "Competitive",
  review_price: "Review price",
  unprofitable: "Unprofitable",
  insufficient_data: "Insufficient data",
};

export interface VerdictInputs {
  readonly landedCostPence: number | null;
  /** The X-Rated recommended sell price (landed × 1.45 by default). */
  readonly recommendedPricePence: number | null;
  readonly research: CompetitorResearch;
  /** Reference date for freshness + promotion-end comparisons. */
  readonly now?: Date;
  /** Override the default 15 % minimum-return floor if a category
   *  carries a sealed exception (none exist today, but the knob is
   *  here for future category-specific policy). */
  readonly minReturnPct?: number;
}

export interface VerdictResult {
  readonly verdict: PricingVerdict;
  /** Short human-readable reason · populated for every verdict so the
   *  admin never has to guess WHY the system chose it. */
  readonly reason: string;
  /** The UK benchmark used, or null when verdict = insufficient_data. */
  readonly benchmark: UkBenchmark | null;
  /** The floor sell price (landed × minReturnPct). Null when landed
   *  cost is null · UI renders "—". */
  readonly floorSellPricePence: number | null;
  /** True when the benchmark candidate itself is a live time-limited
   *  promotion · verdict must be labelled "promo-sensitive". */
  readonly promotionActive: boolean;
  /** ISO timestamp when the promo ends (if known) · null otherwise. */
  readonly promotionEndsAt: string | null;
}

/**
 * Is the candidate's promotion currently active? Null `isPromotion`
 * returns false · we do not assume a promo. If `promotionEndsAt` is
 * set, we compare against `now` · promos that have already ended
 * return false.
 */
function isPromotionActive(
  candidate: CompetitorCandidate | null,
  now: Date,
): boolean {
  if (candidate === null) return false;
  if (candidate.isPromotion !== true) return false;
  if (candidate.promotionEndsAt === null) return true; // promo with no end
  const ends = Date.parse(candidate.promotionEndsAt);
  if (!Number.isFinite(ends)) return true; // bad data · still treat as promo
  return ends >= now.getTime();
}

/**
 * Compute the verdict + reasoning. Pure · same inputs always produce
 * the same output for a fixed `now`.
 */
export function computePricingVerdict(
  inputs: VerdictInputs,
): VerdictResult {
  const now = inputs.now ?? new Date();
  const minReturnPct = inputs.minReturnPct ?? APPROVED_MIN_RETURN_PCT;
  const floor = floorSellPricePence(inputs.landedCostPence, minReturnPct);
  const benchmark = computeUkBenchmark(inputs.research, now);
  const promoActive = isPromotionActive(benchmark?.candidate ?? null, now);
  const promoEndsAt =
    promoActive && benchmark?.candidate?.promotionEndsAt
      ? benchmark.candidate.promotionEndsAt
      : null;

  const empty = {
    benchmark,
    floorSellPricePence: floor,
    promotionActive: promoActive,
    promotionEndsAt: promoEndsAt,
  } as const;

  if (benchmark === null) {
    return {
      verdict: "insufficient_data",
      reason:
        "No verified exact-match UK candidate · nothing to compare against.",
      ...empty,
    };
  }
  if (inputs.recommendedPricePence === null) {
    return {
      verdict: "insufficient_data",
      reason:
        "Landed cost is incomplete · recommended sell price cannot be computed.",
      ...empty,
    };
  }
  if (benchmark.deliveredPence <= 0) {
    return {
      verdict: "insufficient_data",
      reason: "Benchmark delivered price is not usable.",
      ...empty,
    };
  }

  // UNPROFITABLE · matching the competitor would push the sell price
  // below the minimum-return floor. Only fires when a floor exists
  // (landed cost is known).
  if (floor !== null && benchmark.deliveredPence < floor) {
    return {
      verdict: "unprofitable",
      reason: `${benchmark.heading} at £${(benchmark.deliveredPence / 100).toFixed(
        2,
      )} is below the ${minReturnPct}% minimum-return floor · do not race.`,
      ...empty,
    };
  }

  // COMPETITIVE · we can meet or beat the benchmark at the recommended
  // price. Note: a promo-only benchmark is flagged downstream; the
  // verdict itself does NOT weaken, but the UI shows the promo chip.
  if (inputs.recommendedPricePence <= benchmark.deliveredPence) {
    return {
      verdict: "competitive",
      reason: promoActive
        ? "Recommended price is at or below the benchmark · note benchmark is a promo."
        : "Recommended price is at or below the benchmark.",
      ...empty,
    };
  }

  // REVIEW PRICE · we are above the benchmark. Admin decides whether
  // to drop our price, accept the gap, or improve the proposition.
  return {
    verdict: "review_price",
    reason: `Recommended price exceeds ${benchmark.heading} at £${(
      benchmark.deliveredPence / 100
    ).toFixed(2)} · consider margin + proposition.`,
    ...empty,
  };
}
