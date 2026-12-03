// src/lib/nex-native/approved-cost/__tests__/get.test.ts
//
// Tests for the approved-cost reader. No DB, no network. Pure.

import { describe, expect, it } from "vitest";
import {
  approvedUnitCostSource,
  getApprovedUnitCostPence,
  hasApprovedUnitCost,
} from "../get";

describe("getApprovedUnitCostPence", () => {
  it("returns null for null/undefined spec", () => {
    expect(getApprovedUnitCostPence(null)).toBeNull();
    expect(getApprovedUnitCostPence(undefined)).toBeNull();
  });

  it("returns null for empty spec", () => {
    expect(getApprovedUnitCostPence({})).toBeNull();
  });

  it("reads approved_unit_cost_pence from new __approved_cost slot", () => {
    const spec = {
      __approved_cost: { approved_unit_cost_pence: 1234 },
    };
    expect(getApprovedUnitCostPence(spec)).toBe(1234);
  });

  it("falls back to landed_unit_cost_pence from legacy __landed_cost slot", () => {
    const spec = {
      __landed_cost: { landed_unit_cost_pence: 999 },
    };
    expect(getApprovedUnitCostPence(spec)).toBe(999);
  });

  it("prefers new slot when both are present", () => {
    const spec = {
      __approved_cost: { approved_unit_cost_pence: 500 },
      __landed_cost: { landed_unit_cost_pence: 999 },
    };
    expect(getApprovedUnitCostPence(spec)).toBe(500);
  });

  it("falls back to legacy when new slot has invalid value", () => {
    const spec = {
      __approved_cost: { approved_unit_cost_pence: 0 },
      __landed_cost: { landed_unit_cost_pence: 777 },
    };
    expect(getApprovedUnitCostPence(spec)).toBe(777);
  });

  it("rejects zero, negative, float, non-finite, non-number", () => {
    const invalid = [0, -1, 100.5, Infinity, -Infinity, NaN, "500", null];
    for (const bad of invalid) {
      const spec = { __approved_cost: { approved_unit_cost_pence: bad } };
      expect(getApprovedUnitCostPence(spec)).toBeNull();
    }
  });

  it("ignores non-object blobs defensively", () => {
    expect(
      getApprovedUnitCostPence({ __approved_cost: "nope" as unknown as object }),
    ).toBeNull();
    expect(
      getApprovedUnitCostPence({
        __landed_cost: 123 as unknown as object,
      }),
    ).toBeNull();
  });
});

describe("hasApprovedUnitCost", () => {
  it("is true when either slot resolves", () => {
    expect(
      hasApprovedUnitCost({
        __approved_cost: { approved_unit_cost_pence: 1 },
      }),
    ).toBe(true);
    expect(
      hasApprovedUnitCost({
        __landed_cost: { landed_unit_cost_pence: 1 },
      }),
    ).toBe(true);
  });

  it("is false when neither slot resolves", () => {
    expect(hasApprovedUnitCost(null)).toBe(false);
    expect(hasApprovedUnitCost({})).toBe(false);
    expect(
      hasApprovedUnitCost({
        __approved_cost: { approved_unit_cost_pence: 0 },
      }),
    ).toBe(false);
  });
});

describe("approvedUnitCostSource", () => {
  it("reports 'new' when new slot is valid", () => {
    expect(
      approvedUnitCostSource({
        __approved_cost: { approved_unit_cost_pence: 100 },
      }),
    ).toBe("new");
  });

  it("reports 'legacy' when only legacy slot is valid", () => {
    expect(
      approvedUnitCostSource({
        __landed_cost: { landed_unit_cost_pence: 100 },
      }),
    ).toBe("legacy");
  });

  it("reports 'none' when neither resolves", () => {
    expect(approvedUnitCostSource({})).toBe("none");
    expect(approvedUnitCostSource(null)).toBe("none");
  });

  it("'new' takes precedence over 'legacy'", () => {
    expect(
      approvedUnitCostSource({
        __approved_cost: { approved_unit_cost_pence: 100 },
        __landed_cost: { landed_unit_cost_pence: 200 },
      }),
    ).toBe("new");
  });
});
