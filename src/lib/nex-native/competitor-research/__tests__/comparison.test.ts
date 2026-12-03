import { describe, expect, it } from "vitest";
import { computeComparison, formatPence } from "../comparison";
import { EMPTY_ENTRY, type CompetitorEntry } from "../types";

function entry(partial: Partial<CompetitorEntry>): CompetitorEntry {
  return { ...EMPTY_ENTRY, ...partial };
}

describe("computeComparison", () => {
  it("returns null for invalid our-price", () => {
    expect(computeComparison(null, EMPTY_ENTRY)).toBeNull();
    expect(computeComparison(Number.NaN, EMPTY_ENTRY)).toBeNull();
    expect(computeComparison(-1, EMPTY_ENTRY)).toBeNull();
  });

  it("returns unknown when competitor listing price is null", () => {
    const r = computeComparison(2499, entry({ pricePence: null }))!;
    expect(r.verdict).toBe("unknown");
    expect(r.competitorDeliveredPence).toBeNull();
    expect(r.differencePence).toBeNull();
    expect(r.differencePercent).toBeNull();
  });

  it("refuses to compute delivered total when delivery is unknown", () => {
    const r = computeComparison(
      2499,
      entry({ pricePence: 2199, deliveryMode: "unknown" }),
    )!;
    expect(r.verdict).toBe("unknown");
    expect(r.competitorDeliveredPence).toBeNull();
    expect(r.differencePence).toBeNull();
    expect(r.differencePercent).toBeNull();
    expect(r.deliveryKnown).toBe(false);
  });

  it("uses listing price directly when delivery is included", () => {
    const r = computeComparison(
      2499,
      entry({ pricePence: 2599, deliveryMode: "included" }),
    )!;
    expect(r.competitorDeliveredPence).toBe(2599);
    expect(r.differencePence).toBe(-100);
    expect(r.verdict).toBe("cheaper");
    expect(r.deliveryKnown).toBe(true);
  });

  it("adds delivery charge when mode = additional", () => {
    const r = computeComparison(
      2499,
      entry({
        pricePence: 2199,
        deliveryMode: "additional",
        deliveryChargePence: 399,
      }),
    )!;
    expect(r.competitorDeliveredPence).toBe(2598);
    expect(r.differencePence).toBe(-99);
    expect(r.verdict).toBe("cheaper");
  });

  it("treats missing delivery charge as zero when mode = additional", () => {
    const r = computeComparison(
      2499,
      entry({
        pricePence: 2199,
        deliveryMode: "additional",
        deliveryChargePence: null,
      }),
    )!;
    expect(r.competitorDeliveredPence).toBe(2199);
    expect(r.differencePence).toBe(300);
    expect(r.verdict).toBe("more_expensive");
  });

  it("verdict = similar when within ±2%", () => {
    const r = computeComparison(
      2499,
      entry({ pricePence: 2500, deliveryMode: "included" }),
    )!;
    expect(r.verdict).toBe("similar");
  });

  it("verdict = more_expensive above threshold", () => {
    const r = computeComparison(
      2800,
      entry({ pricePence: 2500, deliveryMode: "included" }),
    )!;
    expect(r.verdict).toBe("more_expensive");
  });

  it("returns null percent when delivered is zero", () => {
    const r = computeComparison(
      2499,
      entry({ pricePence: 0, deliveryMode: "included" }),
    )!;
    expect(r.differencePercent).toBeNull();
    expect(r.verdict).toBe("unknown");
  });
});

describe("formatPence", () => {
  it("returns em-dash for null inputs", () => {
    expect(formatPence(null, "GBP")).toBe("—");
    expect(formatPence(2499, null)).toBe("—");
  });

  it("formats GBP", () => {
    expect(formatPence(2499, "GBP")).toContain("24.99");
  });

  it("falls back on unknown currency codes", () => {
    const out = formatPence(2499, "ZZZ");
    expect(out).toContain("24.99");
  });
});
