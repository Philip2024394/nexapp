import { describe, expect, it } from "vitest";
import {
  hasLandedCostData,
  parseLandedCost,
  scrubLandedCostFromSpec,
} from "../parse";
import {
  DEFAULT_MARKUP_PCT,
  EMPTY_LANDED_COST,
  LANDED_COST_SPEC_KEY,
} from "../types";

describe("parseLandedCost", () => {
  it("returns EMPTY_LANDED_COST for null / non-object spec", () => {
    expect(parseLandedCost(null)).toEqual(EMPTY_LANDED_COST);
    expect(parseLandedCost(undefined)).toEqual(EMPTY_LANDED_COST);
    expect(parseLandedCost("nope" as unknown)).toEqual(EMPTY_LANDED_COST);
  });

  it("returns EMPTY_LANDED_COST when subkey absent", () => {
    expect(parseLandedCost({ unrelated: "stuff" })).toEqual(EMPTY_LANDED_COST);
  });

  it("returns EMPTY_LANDED_COST when subkey is null / non-object", () => {
    expect(parseLandedCost({ [LANDED_COST_SPEC_KEY]: null })).toEqual(
      EMPTY_LANDED_COST,
    );
    expect(parseLandedCost({ [LANDED_COST_SPEC_KEY]: "blob" })).toEqual(
      EMPTY_LANDED_COST,
    );
  });

  it("narrows a well-formed blob and recomputes totals", () => {
    const spec = {
      [LANDED_COST_SPEC_KEY]: {
        supplier_cost_pence: 10_000,
        supplier_cost_idr: 2_000_000,
        freight_pence: 500,
        duty_vat_pence: 400,
        handling_pence: 100,
        other_pence: 50,
        markup_pct: 45,
        actual_price_pence_at_record: 15_995,
        is_provisional: false,
        notes: "test note",
        updated_at: "2026-12-02T12:00:00Z",
        updated_by_account_id: "abc-123",
      },
    };
    const r = parseLandedCost(spec);
    expect(r.supplierCostPence).toBe(10_000);
    expect(r.supplierCostIdr).toBe(2_000_000);
    expect(r.landedUnitCostPence).toBe(11_050);
    expect(r.recommendedPricePence).toBe(16_023);
    expect(r.markupPct).toBe(45);
    expect(r.actualPricePenceAtRecord).toBe(15_995);
    expect(r.isProvisional).toBe(false);
    expect(r.notes).toBe("test note");
  });

  it("defaults markupPct to DEFAULT_MARKUP_PCT for invalid values", () => {
    const spec = {
      [LANDED_COST_SPEC_KEY]: { markup_pct: "not a number" },
    };
    expect(parseLandedCost(spec).markupPct).toBe(DEFAULT_MARKUP_PCT);
  });

  it("flags provisional when components are missing", () => {
    const spec = {
      [LANDED_COST_SPEC_KEY]: {
        supplier_cost_pence: 10_000,
        // freight/duty/handling/other missing
        markup_pct: 45,
      },
    };
    const r = parseLandedCost(spec);
    expect(r.isProvisional).toBe(true);
    expect(r.landedUnitCostPence).toBe(10_000);
    expect(r.recommendedPricePence).toBe(14_500);
  });

  it("rounds markup to 1 decimal place", () => {
    const spec = {
      [LANDED_COST_SPEC_KEY]: { markup_pct: 45.68 },
    };
    expect(parseLandedCost(spec).markupPct).toBe(45.7);
  });

  it("rejects negative supplier cost", () => {
    const spec = {
      [LANDED_COST_SPEC_KEY]: { supplier_cost_pence: -100 },
    };
    expect(parseLandedCost(spec).supplierCostPence).toBeNull();
  });

  it("caps IDR at ten billion", () => {
    const spec = {
      [LANDED_COST_SPEC_KEY]: { supplier_cost_idr: 10_000_000_001 },
    };
    expect(parseLandedCost(spec).supplierCostIdr).toBeNull();
  });
});

describe("hasLandedCostData", () => {
  it("is false for EMPTY_LANDED_COST", () => {
    expect(hasLandedCostData(EMPTY_LANDED_COST)).toBe(false);
  });

  it("is true when a single cost field is set", () => {
    expect(
      hasLandedCostData({ ...EMPTY_LANDED_COST, supplierCostPence: 1000 }),
    ).toBe(true);
  });

  it("is true when only IDR is set", () => {
    expect(
      hasLandedCostData({ ...EMPTY_LANDED_COST, supplierCostIdr: 200_000 }),
    ).toBe(true);
  });

  it("is true when only notes are set", () => {
    expect(
      hasLandedCostData({ ...EMPTY_LANDED_COST, notes: "supplier pending" }),
    ).toBe(true);
  });
});

describe("scrubLandedCostFromSpec", () => {
  it("returns null for nullish input", () => {
    expect(scrubLandedCostFromSpec(null)).toBeNull();
    expect(scrubLandedCostFromSpec(undefined)).toBeNull();
  });

  it("returns the same reference when subkey absent", () => {
    const spec = { material: "leather", size: "M" };
    const result = scrubLandedCostFromSpec(spec);
    expect(result).toBe(spec);
  });

  it("strips __landed_cost without mutating the input", () => {
    const spec = {
      material: "leather",
      __pilot: { note: "pilot upload" },
      __landed_cost: { supplier_cost_pence: 10_000 },
    };
    const originalKeys = Object.keys(spec);
    const result = scrubLandedCostFromSpec(spec);
    expect(result).not.toBeNull();
    expect(Object.keys(result!).sort()).toEqual(
      ["__pilot", "material"].sort(),
    );
    expect(Object.keys(spec)).toEqual(originalKeys);
    expect(
      (spec as Record<string, unknown>).__landed_cost,
    ).toBeDefined();
  });

  it("preserves other admin-only subkeys (__pilot, __wholesale, __competitor_research)", () => {
    const spec = {
      __pilot: { note: "pilot" },
      __wholesale: { tier: "A" },
      __competitor_research: { ebay: {} },
      __landed_cost: { supplier_cost_pence: 10_000 },
    };
    const result = scrubLandedCostFromSpec(spec)!;
    expect(result.__pilot).toEqual({ note: "pilot" });
    expect(result.__wholesale).toEqual({ tier: "A" });
    expect(result.__competitor_research).toEqual({ ebay: {} });
    expect("__landed_cost" in result).toBe(false);
  });
});
