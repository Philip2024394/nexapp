import { describe, expect, it } from "vitest";
import { computeMultiBuyQuote, selectTierForQuantity } from "../compute";
import {
  MARKUP_BPS_BUY_1,
  MARKUP_BPS_BUY_10,
  MARKUP_BPS_BUY_3,
  MULTI_BUY_STATUS,
  TIER_BUY_1,
  TIER_BUY_10,
  TIER_BUY_3,
  TIER_ORDER,
} from "../types";

const FIXED_NOW = new Date("2026-12-03T00:00:00.000Z");

describe("computeMultiBuyQuote · doctrine sealed 2026-12-03", () => {
  describe("canonical owner-sealed example · cost £10.00", () => {
    const q = computeMultiBuyQuote(1000, FIXED_NOW);

    it("returns READY with 3 tiers in canonical order", () => {
      expect(q.status).toBe(MULTI_BUY_STATUS.READY);
      expect(q.tiers).toHaveLength(3);
      expect(q.tiers.map((t) => t.quantity)).toEqual([
        TIER_BUY_1,
        TIER_BUY_3,
        TIER_BUY_10,
      ]);
    });

    it("Buy 1 = £15.00 (1500p) · 50 % markup · £5 profit", () => {
      const t = q.tiers[0];
      expect(t.markupBps).toBe(MARKUP_BPS_BUY_1);
      expect(t.unitPricePence).toBe(1500);
      expect(t.totalPricePence).toBe(1500);
      expect(t.grossProfitPerUnitPence).toBe(500);
      expect(t.grossProfitTotalPence).toBe(500);
      expect(t.savingVsBuy1Pence).toBe(0);
      expect(t.savingVsBuy1Bps).toBe(0);
    });

    it("Buy 3 = £14.00/ea · £42.00 total · save £3.00 vs Buy 1", () => {
      const t = q.tiers[1];
      expect(t.markupBps).toBe(MARKUP_BPS_BUY_3);
      expect(t.unitPricePence).toBe(1400);
      expect(t.totalPricePence).toBe(4200);
      expect(t.grossProfitPerUnitPence).toBe(400);
      expect(t.grossProfitTotalPence).toBe(1200);
      expect(t.savingVsBuy1Pence).toBe(300);
    });

    it("Buy 10 = £13.00/ea · £130.00 total · save £20.00 vs Buy 1", () => {
      const t = q.tiers[2];
      expect(t.markupBps).toBe(MARKUP_BPS_BUY_10);
      expect(t.unitPricePence).toBe(1300);
      expect(t.totalPricePence).toBe(13000);
      expect(t.grossProfitPerUnitPence).toBe(300);
      expect(t.grossProfitTotalPence).toBe(3000);
      expect(t.savingVsBuy1Pence).toBe(2000);
    });

    it("gross margin bps on Buy 1 ≈ 3333 (≈ 33.33 % on £15 sell)", () => {
      const t = q.tiers[0];
      // (1500 − 1000) / 1500 = 33.33%
      expect(t.grossMarginBps).toBe(3333);
    });
  });

  describe("ceiling rounding preserves the markup FLOOR", () => {
    it("cost 333p · Buy 3 unit = 467p (ceil) not 466p (round)", () => {
      // 333 × 1.4 = 466.2 → ceil → 467 → effective markup 40.24 %
      const q = computeMultiBuyQuote(333, FIXED_NOW);
      const buy3 = q.tiers[1];
      expect(buy3.unitPricePence).toBe(467);
      // Effective markup must be ≥ sealed floor (4000 bps).
      const effBps = ((467 - 333) / 333) * 10000;
      expect(effBps).toBeGreaterThanOrEqual(4000);
    });

    it("cost 777p · Buy 10 unit = 1011p · effective ≥ 30 % floor", () => {
      // 777 × 1.3 = 1010.1 → ceil → 1011
      const q = computeMultiBuyQuote(777, FIXED_NOW);
      const buy10 = q.tiers[2];
      expect(buy10.unitPricePence).toBe(1011);
      const effBps = ((1011 - 777) / 777) * 10000;
      expect(effBps).toBeGreaterThanOrEqual(3000);
    });

    it("every tier's realised markup is ≥ sealed floor across a sweep", () => {
      for (let cost = 1; cost <= 5000; cost++) {
        const quote = computeMultiBuyQuote(cost, FIXED_NOW);
        for (const tier of quote.tiers) {
          const realisedBps = ((tier.unitPricePence - cost) / cost) * 10000;
          expect(realisedBps).toBeGreaterThanOrEqual(tier.markupBps);
        }
      }
    });
  });

  describe("COST_PENDING branch · never invent prices", () => {
    it.each([
      ["null", null],
      ["zero", 0],
      ["negative", -100],
      ["NaN", Number.NaN],
      ["Infinity", Number.POSITIVE_INFINITY],
      ["non-integer 100.5", 100.5],
    ])("%s cost → status COST_PENDING, tiers empty", (_label, input) => {
      const q = computeMultiBuyQuote(input as number | null, FIXED_NOW);
      expect(q.status).toBe(MULTI_BUY_STATUS.COST_PENDING);
      expect(q.approvedUnitCostPence).toBeNull();
      expect(q.tiers).toHaveLength(0);
    });
  });

  describe("savingVsBuy1 math", () => {
    it("Buy 3 saves (buy1 × 3 − buy3Total) pence exactly", () => {
      const q = computeMultiBuyQuote(1000, FIXED_NOW);
      const buy1 = q.tiers[0];
      const buy3 = q.tiers[1];
      expect(buy3.savingVsBuy1Pence).toBe(
        buy1.unitPricePence * 3 - buy3.totalPricePence,
      );
    });

    it("Buy 10 saving bps ≈ 1333 (~13.33 % off Buy 1 × 10)", () => {
      const q = computeMultiBuyQuote(1000, FIXED_NOW);
      const buy10 = q.tiers[2];
      // (15000 − 13000) / 15000 = 13.33 %
      expect(buy10.savingVsBuy1Bps).toBe(1333);
    });
  });

  it("stamps computedAt from the injected clock", () => {
    const q = computeMultiBuyQuote(1000, FIXED_NOW);
    expect(q.computedAt).toBe("2026-12-03T00:00:00.000Z");
  });

  it("TIER_ORDER is frozen-order 1, 3, 10", () => {
    expect(TIER_ORDER).toEqual([1, 3, 10]);
  });
});

describe("selectTierForQuantity", () => {
  const quote = computeMultiBuyQuote(1000, FIXED_NOW);

  it.each([
    [1, TIER_BUY_1],
    [2, TIER_BUY_1],
    [3, TIER_BUY_3],
    [4, TIER_BUY_3],
    [9, TIER_BUY_3],
    [10, TIER_BUY_10],
    [25, TIER_BUY_10],
  ])("q=%i → tier %i", (chosen, expected) => {
    const t = selectTierForQuantity(quote, chosen);
    expect(t?.quantity).toBe(expected);
  });

  it("floors fractional quantities", () => {
    expect(selectTierForQuantity(quote, 3.9)?.quantity).toBe(TIER_BUY_3);
  });

  it("returns null for q < 1", () => {
    expect(selectTierForQuantity(quote, 0)).toBeNull();
    expect(selectTierForQuantity(quote, -5)).toBeNull();
  });

  it("returns null when quote is COST_PENDING", () => {
    const pending = computeMultiBuyQuote(null, FIXED_NOW);
    expect(selectTierForQuantity(pending, 10)).toBeNull();
  });

  it("returns null for NaN quantity", () => {
    expect(selectTierForQuantity(quote, Number.NaN)).toBeNull();
  });
});
