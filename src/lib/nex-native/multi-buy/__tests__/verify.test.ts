import { describe, expect, it } from "vitest";
import { verifyMultiBuyLine } from "../verify";

const NOW = new Date("2026-12-03T00:00:00.000Z");

describe("verifyMultiBuyLine · owner-sealed 2026-12-03", () => {
  describe("happy path · £10 approved cost", () => {
    it("quantity 1 → Buy 1 tier · £15.00 unit · £15.00 total", () => {
      const r = verifyMultiBuyLine(
        1000,
        {
          quantity: 1,
          tierQuantity: 1,
          markupBps: 5000,
          unitPricePence: 1500,
          totalPricePence: 1500,
        },
        NOW,
      );
      expect(r.ok).toBe(true);
      if (r.ok) {
        expect(r.authoritativeTier.quantity).toBe(1);
        expect(r.unitPricePence).toBe(1500);
        expect(r.totalPricePence).toBe(1500);
      }
    });

    it("quantity 5 (Buy 3 range) → £14.00/ea · £70.00 total", () => {
      const r = verifyMultiBuyLine(
        1000,
        { quantity: 5, tierQuantity: 3, unitPricePence: 1400 },
        NOW,
      );
      expect(r.ok).toBe(true);
      if (r.ok) {
        expect(r.authoritativeTier.quantity).toBe(3);
        expect(r.unitPricePence).toBe(1400);
        expect(r.totalPricePence).toBe(7000);
      }
    });

    it("quantity 25 → Buy 10 tier · £13.00/ea · £325.00 total", () => {
      const r = verifyMultiBuyLine(1000, { quantity: 25 }, NOW);
      expect(r.ok).toBe(true);
      if (r.ok) {
        expect(r.authoritativeTier.quantity).toBe(10);
        expect(r.totalPricePence).toBe(25 * 1300);
      }
    });
  });

  describe("tier boundary rule · 1-2 → Buy1, 3-9 → Buy3, 10+ → Buy10", () => {
    it.each([
      [1, 1],
      [2, 1],
      [3, 3],
      [4, 3],
      [9, 3],
      [10, 10],
      [11, 10],
      [100, 10],
    ])("q=%i picks tier %i", (q, expectedTier) => {
      const r = verifyMultiBuyLine(1000, { quantity: q }, NOW);
      expect(r.ok).toBe(true);
      if (r.ok) expect(r.authoritativeTier.quantity).toBe(expectedTier);
    });
  });

  describe("tampering detection", () => {
    it("client claims Buy 10 price for 1 unit → TIER_MISMATCH", () => {
      const r = verifyMultiBuyLine(
        1000,
        {
          quantity: 1,
          tierQuantity: 10,
          unitPricePence: 1300,
          totalPricePence: 1300,
        },
        NOW,
      );
      expect(r.ok).toBe(false);
      if (!r.ok) {
        expect(r.reason).toBe("TIER_MISMATCH");
        expect(r.authoritative?.tierQuantity).toBe(1);
        expect(r.authoritative?.unitPricePence).toBe(1500);
      }
    });

    it("client lowers unit price (1500→1000) → UNIT_PRICE_MISMATCH", () => {
      const r = verifyMultiBuyLine(
        1000,
        { quantity: 1, unitPricePence: 1000 },
        NOW,
      );
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.reason).toBe("UNIT_PRICE_MISMATCH");
    });

    it("client lowers total (1500→1200) → TOTAL_PRICE_MISMATCH", () => {
      const r = verifyMultiBuyLine(
        1000,
        { quantity: 1, totalPricePence: 1200 },
        NOW,
      );
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.reason).toBe("TOTAL_PRICE_MISMATCH");
    });

    it("client sends wrong markup (5000→3000) → MARKUP_MISMATCH", () => {
      const r = verifyMultiBuyLine(
        1000,
        { quantity: 1, markupBps: 3000 },
        NOW,
      );
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.reason).toBe("MARKUP_MISMATCH");
    });
  });

  describe("COST_PENDING branch", () => {
    it("null cost → COST_PENDING regardless of claim", () => {
      const r = verifyMultiBuyLine(
        null,
        { quantity: 1, unitPricePence: 1500 },
        NOW,
      );
      expect(r.ok).toBe(false);
      if (!r.ok) {
        expect(r.reason).toBe("COST_PENDING");
        expect(r.authoritative).toBeNull();
      }
    });

    it("zero cost → COST_PENDING", () => {
      const r = verifyMultiBuyLine(0, { quantity: 1 }, NOW);
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.reason).toBe("COST_PENDING");
    });
  });

  describe("invalid quantity", () => {
    it.each([0, -1, Number.NaN, Number.POSITIVE_INFINITY])(
      "q=%s → INVALID_QUANTITY",
      (q) => {
        const r = verifyMultiBuyLine(1000, { quantity: q as number }, NOW);
        expect(r.ok).toBe(false);
        if (!r.ok) expect(r.reason).toBe("INVALID_QUANTITY");
      },
    );
  });

  describe("partial-claim doctrine · client only sends qty", () => {
    it("qty-only claim verifies and returns authoritative tier", () => {
      const r = verifyMultiBuyLine(1000, { quantity: 7 }, NOW);
      expect(r.ok).toBe(true);
      if (r.ok) {
        expect(r.authoritativeTier.quantity).toBe(3);
        expect(r.unitPricePence).toBe(1400);
        expect(r.totalPricePence).toBe(9800);
      }
    });
  });

  describe("price snapshot immutability · cost change after order", () => {
    it("original cost 1000 agreed total 1500 · new cost 2000 does not retroactively change the verified total when the same claim is re-verified against the OLD cost", () => {
      // This simulates the invariant: the order record keeps a frozen
      // price. If we ever re-check that stored line against the SAME
      // cost it was approved under (whether via audit or re-send), we
      // get the same number · 1500. Order records themselves are
      // persisted outside this function; this test documents that the
      // pure verifier is stable given stable inputs.
      const first = verifyMultiBuyLine(
        1000,
        { quantity: 1, unitPricePence: 1500, totalPricePence: 1500 },
        NOW,
      );
      const second = verifyMultiBuyLine(
        1000,
        { quantity: 1, unitPricePence: 1500, totalPricePence: 1500 },
        new Date("2027-05-01T00:00:00.000Z"),
      );
      expect(first.ok).toBe(true);
      expect(second.ok).toBe(true);
      if (first.ok && second.ok) {
        expect(first.totalPricePence).toBe(second.totalPricePence);
      }
    });
  });
});
