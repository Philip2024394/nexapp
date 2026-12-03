import { describe, expect, it } from "vitest";
import {
  applyMarkupPence,
  computeLandedAndRecommended,
  sumLandedCostPence,
} from "../markup";

describe("sumLandedCostPence", () => {
  it("returns null+incomplete when every component is null", () => {
    const r = sumLandedCostPence({
      supplierCostPence: null,
      freightPence: null,
      dutyVatPence: null,
      handlingPence: null,
      otherPence: null,
    });
    expect(r.totalPence).toBeNull();
    expect(r.isComplete).toBe(false);
  });

  it("sums all five components when all present", () => {
    const r = sumLandedCostPence({
      supplierCostPence: 1000,
      freightPence: 200,
      dutyVatPence: 150,
      handlingPence: 50,
      otherPence: 25,
    });
    expect(r.totalPence).toBe(1425);
    expect(r.isComplete).toBe(true);
  });

  it("treats missing components as zero but flags incomplete", () => {
    const r = sumLandedCostPence({
      supplierCostPence: 1000,
      freightPence: null,
      dutyVatPence: 150,
      handlingPence: null,
      otherPence: null,
    });
    expect(r.totalPence).toBe(1150);
    expect(r.isComplete).toBe(false);
  });

  it("rejects negative components as missing", () => {
    const r = sumLandedCostPence({
      supplierCostPence: 1000,
      freightPence: -5,
      dutyVatPence: 150,
      handlingPence: 50,
      otherPence: 25,
    });
    expect(r.totalPence).toBe(1225);
    expect(r.isComplete).toBe(false);
  });
});

describe("applyMarkupPence", () => {
  it("applies a 45 % markup correctly", () => {
    // £100.00 × 1.45 = £145.00
    expect(applyMarkupPence(10_000, 45)).toBe(14_500);
  });

  it("applies a 0 % markup as identity", () => {
    expect(applyMarkupPence(2499, 0)).toBe(2499);
  });

  it("rounds half-pence to nearest whole pence", () => {
    // 1001 × 1.45 = 1451.45 → round to 1451
    expect(applyMarkupPence(1001, 45)).toBe(1451);
  });

  it("returns null when input landed cost is null", () => {
    expect(applyMarkupPence(null, 45)).toBeNull();
  });

  it("returns null when markup is negative", () => {
    // Negative markup would produce a recommended price below cost by
    // accident · rulebook Part 8 "never generate a recommendation below
    // landed cost". Guard rail.
    expect(applyMarkupPence(1000, -5)).toBeNull();
  });

  it("returns null for non-finite landed cost", () => {
    expect(applyMarkupPence(Number.NaN, 45)).toBeNull();
    expect(applyMarkupPence(Infinity, 45)).toBeNull();
  });
});

describe("computeLandedAndRecommended", () => {
  it("marks incomplete input as provisional and still returns a partial total", () => {
    const r = computeLandedAndRecommended(
      {
        supplierCostPence: 10_000,
        freightPence: null,
        dutyVatPence: null,
        handlingPence: null,
        otherPence: null,
      },
      45,
    );
    expect(r.landedUnitCostPence).toBe(10_000);
    expect(r.recommendedPricePence).toBe(14_500);
    expect(r.isProvisional).toBe(true);
  });

  it("marks fully-populated input as non-provisional", () => {
    const r = computeLandedAndRecommended(
      {
        supplierCostPence: 10_000,
        freightPence: 500,
        dutyVatPence: 400,
        handlingPence: 100,
        otherPence: 50,
      },
      45,
    );
    expect(r.landedUnitCostPence).toBe(11_050);
    // 11_050 × 1.45 = 16022.5 → round to 16023
    expect(r.recommendedPricePence).toBe(16_023);
    expect(r.isProvisional).toBe(false);
  });

  it("returns null totals and provisional=true for all-null input", () => {
    const r = computeLandedAndRecommended(
      {
        supplierCostPence: null,
        freightPence: null,
        dutyVatPence: null,
        handlingPence: null,
        otherPence: null,
      },
      45,
    );
    expect(r.landedUnitCostPence).toBeNull();
    expect(r.recommendedPricePence).toBeNull();
    expect(r.isProvisional).toBe(true);
  });
});
