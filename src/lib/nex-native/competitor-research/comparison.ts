// src/lib/nex-native/competitor-research/comparison.ts
//
// Pure price-comparison helpers for the HQ product card.
//
// Doctrine (owner, 2026-12-02):
//   · "eBay delivered price = listing price + delivery charge, unless
//     delivery is included."
//   · "Do not calculate a misleading advantage when delivery information
//     is unknown."
//
// A `null` `competitorDeliveredPence` means "unknown delivery · refuse
// to compute a delivered total". The UI must render "DELIVERY UNKNOWN"
// in that state and MUST NOT display a false saving.

import type { CompetitorEntry } from "./types";

export type ComparisonVerdict =
  | "cheaper"
  | "more_expensive"
  | "similar"
  | "unknown";

export interface ComparisonResult {
  /** Delivered competitor total in pence, or null when delivery is
   *  unknown (refuse to compute). */
  readonly competitorDeliveredPence: number | null;
  /** Our selling price in pence (as stored on nex_product.price_pence).
   *  Our delivery is intentionally NOT added here — buyer delivery
   *  depends on destination and is shown separately. */
  readonly ourPricePence: number;
  /** `ourPrice - competitorDelivered` in pence. Negative means we are
   *  cheaper. Null when delivery is unknown. */
  readonly differencePence: number | null;
  /** `(ourPrice - competitorDelivered) / competitorDelivered * 100`.
   *  Null when delivery is unknown OR competitor is zero. */
  readonly differencePercent: number | null;
  readonly verdict: ComparisonVerdict;
  readonly deliveryKnown: boolean;
}

// "Within 2% is effectively the same price" — avoid flapping the
// verdict on rounding noise.
const SIMILAR_THRESHOLD_PERCENT = 2;

export function computeComparison(
  ourPricePence: number | null,
  entry: CompetitorEntry,
): ComparisonResult | null {
  if (
    typeof ourPricePence !== "number" ||
    !Number.isFinite(ourPricePence) ||
    ourPricePence < 0
  ) {
    return null;
  }
  const listing = entry.pricePence;
  if (listing === null) {
    return {
      competitorDeliveredPence: null,
      ourPricePence,
      differencePence: null,
      differencePercent: null,
      verdict: "unknown",
      deliveryKnown: entry.deliveryMode !== "unknown",
    };
  }
  let delivered: number | null;
  switch (entry.deliveryMode) {
    case "included":
      delivered = listing;
      break;
    case "additional":
      delivered = listing + (entry.deliveryChargePence ?? 0);
      break;
    case "unknown":
    default:
      delivered = null;
      break;
  }
  if (delivered === null) {
    return {
      competitorDeliveredPence: null,
      ourPricePence,
      differencePence: null,
      differencePercent: null,
      verdict: "unknown",
      deliveryKnown: false,
    };
  }
  const difference = ourPricePence - delivered;
  const percent = delivered > 0 ? (difference / delivered) * 100 : null;
  let verdict: ComparisonVerdict;
  if (percent === null) {
    verdict = "unknown";
  } else if (Math.abs(percent) <= SIMILAR_THRESHOLD_PERCENT) {
    verdict = "similar";
  } else if (percent < 0) {
    verdict = "cheaper";
  } else {
    verdict = "more_expensive";
  }
  return {
    competitorDeliveredPence: delivered,
    ourPricePence,
    differencePence: difference,
    differencePercent: percent,
    verdict,
    deliveryKnown: true,
  };
}

/** Format a pence value as a currency string. Falls back to `"—"` on
 *  null or missing currency. */
export function formatPence(pence: number | null, currency: string | null): string {
  if (pence === null || currency === null) return "—";
  try {
    return new Intl.NumberFormat("en-GB", {
      style: "currency",
      currency,
      maximumFractionDigits: 2,
    }).format(pence / 100);
  } catch {
    return `${currency} ${(pence / 100).toFixed(2)}`;
  }
}
