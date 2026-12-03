// src/lib/nex-native/landed-cost/markup.ts
//
// Owner directive 2026-12-02 rulebook Part 8 · 45 % markup calculator.
// Pure function · no I/O · deterministic · safe in every runtime.
//
//   X-Rated target price = approved landed unit cost × (1 + markup/100)
//
// Default markup = 45 (percent). `markupPct` is explicit so the admin
// can override if a category justifies it — the UI defaults to 45 and
// never silently substitutes a different value.
//
// The function is PROVISIONAL-aware: if any landed-cost component is
// missing, the caller is responsible for tagging the recommendation
// `isProvisional = true`. This function just does the arithmetic.

export interface LandedCostBreakdown {
  readonly supplierCostPence: number | null;
  readonly freightPence: number | null;
  readonly dutyVatPence: number | null;
  readonly handlingPence: number | null;
  readonly otherPence: number | null;
}

/**
 * Sum the landed-cost breakdown. Missing components contribute 0 and
 * flip `isComplete` to `false`. Returns `null` when every component is
 * null (no data recorded).
 */
export function sumLandedCostPence(parts: LandedCostBreakdown): {
  readonly totalPence: number | null;
  readonly isComplete: boolean;
} {
  const values: readonly (number | null)[] = [
    parts.supplierCostPence,
    parts.freightPence,
    parts.dutyVatPence,
    parts.handlingPence,
    parts.otherPence,
  ];
  const everyNull = values.every((v) => v === null);
  if (everyNull) return { totalPence: null, isComplete: false };
  let total = 0;
  let missing = false;
  for (const v of values) {
    if (v === null) {
      missing = true;
      continue;
    }
    if (!Number.isFinite(v) || v < 0) {
      missing = true;
      continue;
    }
    total += Math.round(v);
  }
  return { totalPence: total, isComplete: !missing };
}

/**
 * Apply a markup percentage to a landed-cost total (in pence).
 * Returns null when the input is null or non-finite. Negative markup
 * is rejected (returns null) so the UI cannot generate a recommended
 * price below cost by accident.
 */
export function applyMarkupPence(
  landedUnitCostPence: number | null,
  markupPct: number,
): number | null {
  if (landedUnitCostPence === null) return null;
  if (!Number.isFinite(landedUnitCostPence) || landedUnitCostPence < 0) {
    return null;
  }
  if (!Number.isFinite(markupPct) || markupPct < 0) return null;
  return Math.round(landedUnitCostPence * (1 + markupPct / 100));
}

/**
 * Convenience wrapper: given a breakdown + markup, return the
 * computed `{ landedUnitCostPence, recommendedPricePence,
 * isProvisional }` triplet used throughout the HQ UI. `isProvisional`
 * is true whenever the breakdown is incomplete (missing any
 * component) OR the total is null.
 */
export function computeLandedAndRecommended(
  parts: LandedCostBreakdown,
  markupPct: number,
): {
  readonly landedUnitCostPence: number | null;
  readonly recommendedPricePence: number | null;
  readonly isProvisional: boolean;
} {
  const { totalPence, isComplete } = sumLandedCostPence(parts);
  const recommendedPricePence = applyMarkupPence(totalPence, markupPct);
  return {
    landedUnitCostPence: totalPence,
    recommendedPricePence,
    isProvisional: !isComplete || totalPence === null,
  };
}

/* --------------------------------------------------------------------- */
/* Cycle 6+ · owner-sealed 2026-12-02 · improvement 2:                   */
/* "Show the real profit, not just markup. A 45% markup is NOT a 45%    */
/* gross margin."                                                        */
/*                                                                       */
/* Example (owner-sealed):                                               */
/*   landed  £10.00  · sell  £14.50                                      */
/*   gross profit £4.50  · markup 45 %  · gross margin 31.03 %           */
/*                                                                       */
/* All helpers below are pure and null-safe. A null anywhere propagates */
/* to null, and the UI shows "—".                                        */
/* --------------------------------------------------------------------- */

/** Gross profit per piece · sell − landed (pence). Null when either
 *  input is null / non-finite. Negative preserved (loss-leader). */
export function deriveGrossProfitPence(
  sellPricePence: number | null,
  landedCostPence: number | null,
): number | null {
  if (sellPricePence === null || landedCostPence === null) return null;
  if (!Number.isFinite(sellPricePence) || !Number.isFinite(landedCostPence)) {
    return null;
  }
  return sellPricePence - landedCostPence;
}

/** Markup % · (sell − landed) / landed × 100. Null when landed ≤ 0
 *  (dividing by zero · meaningless). Rounded to 1 decimal. */
export function deriveMarkupPct(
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

/** Gross margin % · (sell − landed) / sell × 100. Null when sell ≤ 0.
 *  Rounded to 2 decimals so the admin can see sub-percent distinctions
 *  on thin margins. */
export function deriveGrossMarginPct(
  sellPricePence: number | null,
  landedCostPence: number | null,
): number | null {
  if (sellPricePence === null || landedCostPence === null) return null;
  if (!Number.isFinite(sellPricePence) || !Number.isFinite(landedCostPence)) {
    return null;
  }
  if (sellPricePence <= 0) return null;
  const raw = ((sellPricePence - landedCostPence) / sellPricePence) * 100;
  return Math.round(raw * 100) / 100;
}

/**
 * Compute all three figures at once · admin UI's Financial Summary.
 * Returns null fields for any arithmetic that would divide by zero or
 * carry non-finite input.
 */
export function computeProfitFigures(
  sellPricePence: number | null,
  landedCostPence: number | null,
): {
  readonly grossProfitPence: number | null;
  readonly markupPct: number | null;
  readonly grossMarginPct: number | null;
} {
  return {
    grossProfitPence: deriveGrossProfitPence(sellPricePence, landedCostPence),
    markupPct: deriveMarkupPct(sellPricePence, landedCostPence),
    grossMarginPct: deriveGrossMarginPct(sellPricePence, landedCostPence),
  };
}

/* --------------------------------------------------------------------- */
/* Cycle 6+ · improvement 3 · "Unprofitable" verdict floor.              */
/*                                                                       */
/* The admin's "do we race the competitor down" floor. If matching the  */
/* cheapest competitor would push the sell price below                   */
/*   landed × (1 + APPROVED_MIN_RETURN_PCT / 100)                        */
/* the verdict is UNPROFITABLE · do not race.                            */
/*                                                                       */
/* Default floor = 15 % markup (owner-configurable). This is the        */
/* minimum return X-Rated will accept before saying "walk away".        */
/* --------------------------------------------------------------------- */

export const APPROVED_MIN_RETURN_PCT = 15;

/**
 * Compute the floor sell price for a landed cost · pence. Below this
 * price, the verdict is UNPROFITABLE regardless of competitor action.
 * Returns null when landed is null · caller renders "—" (no fabrication).
 */
export function floorSellPricePence(
  landedCostPence: number | null,
  minReturnPct: number = APPROVED_MIN_RETURN_PCT,
): number | null {
  return applyMarkupPence(landedCostPence, minReturnPct);
}
