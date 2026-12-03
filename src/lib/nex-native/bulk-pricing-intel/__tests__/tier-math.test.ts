// src/lib/nex-native/bulk-pricing-intel/__tests__/tier-math.test.ts
//
// Owner Req 2 · owner-sealed 2026-12-02. Seven figures per tier ·
// NEVER assume bulk landed-cost savings without evidence · flag
// non-standard markup clearly · standard 45 % markup preserved.

import { describe, expect, it } from "vitest";
import {
  computeAllTierFigures,
  computeTierFigures,
  resolveTierLandedCostPence,
} from "../tier-math";
import type { BulkPricingTierIntel } from "../types";

function tier(
  overrides: Partial<BulkPricingTierIntel> = {},
): BulkPricingTierIntel {
  return {
    minQty: 10,
    sellPricePerPiecePence: 1450, // £14.50
    landedCostPerPiecePence: null,
    markupPct: null,
    isNonStandardMarkup: false,
    evidenceRef: null,
    notes: null,
    ...overrides,
  };
}

/* -------------------------------------------------------------------- */
/* resolveTierLandedCostPence                                            */
/* -------------------------------------------------------------------- */

describe("resolveTierLandedCostPence", () => {
  it("uses the tier's own evidenced landed cost when present", () => {
    const r = resolveTierLandedCostPence(
      tier({ landedCostPerPiecePence: 900 }),
      1000,
    );
    expect(r).toEqual({ pence: 900, source: "tier_evidenced" });
  });

  it("falls back to the single-item landed cost when tier has none", () => {
    const r = resolveTierLandedCostPence(tier(), 1000);
    expect(r).toEqual({ pence: 1000, source: "single_item_fallback" });
  });

  it("owner rule · never assumes bulk savings without evidence", () => {
    // No tier landed, no single-item fallback → UNKNOWN. UI must show
    // dash / COMPARISON PENDING rather than invent a figure.
    const r = resolveTierLandedCostPence(tier(), null);
    expect(r).toEqual({ pence: null, source: "unknown" });
  });

  it("rejects negative tier landed costs and falls back", () => {
    const r = resolveTierLandedCostPence(
      tier({ landedCostPerPiecePence: -5 as unknown as number }),
      1000,
    );
    expect(r.source).toBe("single_item_fallback");
  });
});

/* -------------------------------------------------------------------- */
/* computeTierFigures · owner Req 2 seven-field matrix                   */
/* -------------------------------------------------------------------- */

describe("computeTierFigures · standard 45 % markup example", () => {
  // Owner-sealed example: £10 landed → £14.50 sell = 45 % markup /
  // 31.03 % gross margin / £4.50 per piece profit. Qty 10 totals £145
  // sell / £45 profit.
  const t = tier({ minQty: 10, sellPricePerPiecePence: 1450 });
  const figures = computeTierFigures(t, 1000);

  it("qty is tier.minQty", () => {
    expect(figures.minQty).toBe(10);
  });
  it("unit sell is tier.sellPricePerPiecePence", () => {
    expect(figures.unitSellPence).toBe(1450);
  });
  it("total sell = qty × unit sell = 14 500 pence", () => {
    expect(figures.totalSellPence).toBe(14500);
  });
  it("unit landed falls back to single-item (£10)", () => {
    expect(figures.unitLandedPence).toBe(1000);
    expect(figures.landedCostSource).toBe("single_item_fallback");
  });
  it("total landed = qty × unit landed = 10 000 pence", () => {
    expect(figures.totalLandedPence).toBe(10000);
  });
  it("unit gross profit = 450 pence", () => {
    expect(figures.unitGrossProfitPence).toBe(450);
  });
  it("total gross profit = qty × unit profit = 4 500 pence", () => {
    expect(figures.totalGrossProfitPence).toBe(4500);
  });
  it("markup % = 45 (standard)", () => {
    expect(figures.markupPct).toBeCloseTo(45, 1);
  });
  it("gross margin % = 31.03 (owner F2-1 example)", () => {
    expect(figures.grossMarginPct).toBeCloseTo(31.03, 1);
  });
  it("standard markup is NOT flagged non-standard", () => {
    expect(figures.isNonStandardMarkup).toBe(false);
  });
});

describe("computeTierFigures · evidenced bulk landed cost (£8 at qty 50)", () => {
  // Admin has supplier quote: £8 landed per piece at 50+ qty, sells
  // £14.50 each → 81.25 % markup / 44.83 % margin · £6.50 per piece
  // profit · qty 50 totals £725 sell / £400 landed / £325 profit.
  // 81.25 % is OUTSIDE standard 45 % · must be flagged.
  const t = tier({
    minQty: 50,
    sellPricePerPiecePence: 1450,
    landedCostPerPiecePence: 800,
  });
  const f = computeTierFigures(t, 1000);

  it("uses evidenced bulk landed, not single-item fallback", () => {
    expect(f.unitLandedPence).toBe(800);
    expect(f.landedCostSource).toBe("tier_evidenced");
  });
  it("totals scale with the bulk qty", () => {
    expect(f.totalSellPence).toBe(72500);
    expect(f.totalLandedPence).toBe(40000);
    expect(f.totalGrossProfitPence).toBe(32500);
  });
  it("non-standard bulk markup is flagged clearly", () => {
    expect(f.markupPct).toBeCloseTo(81.25, 1);
    expect(f.isNonStandardMarkup).toBe(true);
  });
});

describe("computeTierFigures · owner rule · no evidenced bulk savings", () => {
  // Admin left tier landed null AND no single-item landed exists. We
  // MUST NOT invent a figure or assume a bulk discount.
  const f = computeTierFigures(tier(), null);

  it("unit landed is null", () => {
    expect(f.unitLandedPence).toBeNull();
    expect(f.landedCostSource).toBe("unknown");
  });
  it("total landed is null", () => {
    expect(f.totalLandedPence).toBeNull();
  });
  it("profit / markup / margin are all null", () => {
    expect(f.unitGrossProfitPence).toBeNull();
    expect(f.totalGrossProfitPence).toBeNull();
    expect(f.markupPct).toBeNull();
    expect(f.grossMarginPct).toBeNull();
  });
  it("total sell still computed (we know the sell side)", () => {
    expect(f.totalSellPence).toBe(14500);
  });
  it("null markup is NOT flagged non-standard (it is unknown)", () => {
    expect(f.isNonStandardMarkup).toBe(false);
  });
});

describe("computeTierFigures · recorded markup wins over derived", () => {
  it("uses tier.markupPct when set, flags non-standard when outside tolerance", () => {
    // Admin has recorded a locked 40 % markup. Even if sell/landed
    // would derive a different number, the recorded value wins so a
    // drift in landed cost doesn't silently change the shown markup.
    const t = tier({
      sellPricePerPiecePence: 1450,
      landedCostPerPiecePence: 1000,
      markupPct: 40, // recorded · non-standard
    });
    const f = computeTierFigures(t, null);
    expect(f.markupPct).toBe(40);
    expect(f.isNonStandardMarkup).toBe(true);
  });
});

describe("computeTierFigures · null sell price", () => {
  const f = computeTierFigures(
    tier({ sellPricePerPiecePence: null }),
    1000,
  );
  it("unit sell / total sell both null", () => {
    expect(f.unitSellPence).toBeNull();
    expect(f.totalSellPence).toBeNull();
  });
  it("profit / markup / margin null even though landed is known", () => {
    expect(f.unitGrossProfitPence).toBeNull();
    expect(f.markupPct).toBeNull();
    expect(f.grossMarginPct).toBeNull();
  });
  it("total landed still computed (we know the landed side)", () => {
    expect(f.totalLandedPence).toBe(10000);
  });
});

/* -------------------------------------------------------------------- */
/* computeAllTierFigures                                                 */
/* -------------------------------------------------------------------- */

describe("computeAllTierFigures", () => {
  it("preserves input order and computes figures for each tier", () => {
    const tiers = [
      tier({ minQty: 10, sellPricePerPiecePence: 1450 }),
      tier({
        minQty: 50,
        sellPricePerPiecePence: 1300,
        landedCostPerPiecePence: 800,
      }),
    ];
    const rows = computeAllTierFigures(tiers, 1000);
    expect(rows).toHaveLength(2);
    expect(rows[0]?.minQty).toBe(10);
    expect(rows[1]?.minQty).toBe(50);
    expect(rows[0]?.landedCostSource).toBe("single_item_fallback");
    expect(rows[1]?.landedCostSource).toBe("tier_evidenced");
  });
});
