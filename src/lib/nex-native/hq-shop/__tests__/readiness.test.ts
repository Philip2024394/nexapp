// src/lib/nex-native/hq-shop/__tests__/readiness.test.ts
//
// Pure unit tests for computeProductReadiness. No DB, no network.

import { describe, expect, it } from "vitest";
import {
  classifyWeightState,
  computeProductReadiness,
  isProductReady,
  type ReadinessInput,
  type ReadinessProductInput,
} from "../readiness";

// Admin-only slot keys (__industry_relevance, __approved_cost,
// __landed_cost) are not declared on NexProductSpec — they're
// defensively parsed at runtime. Cast through unknown so the tests
// can supply the slots without the type-checker refusing excess
// property keys on the structured spec shape.
type TestSpec = Record<string, unknown>;
const BASE_SPEC: TestSpec = {
  __industry_relevance: { status: "QUALIFIED" },
  __approved_cost: { approved_unit_cost_pence: 500 },
  weight: { value: 710, unit: "g" as const },
};

const READY_PRODUCT: ReadinessProductInput = {
  id: "00000000-0000-4000-8000-000000000001",
  name: "Test product",
  description: "A real description.",
  sku: "TEST-001",
  image_url: "https://example.com/img.png",
  spec: BASE_SPEC,
};

const READY_INPUT: ReadinessInput = {
  product: READY_PRODUCT,
  supplierEvidenceStatus: "VERIFIED",
};

describe("computeProductReadiness · happy path", () => {
  it("returns READY with score 100 and no blockers", () => {
    const r = computeProductReadiness(READY_INPUT);
    expect(r.status).toBe("READY");
    expect(r.score).toBe(100);
    expect(r.blockers).toHaveLength(0);
    expect(r.checks).toEqual({
      industryRelevance: true,
      approvedCost: true,
      supplierEvidence: true,
      mainImage: true,
      description: true,
      sku: true,
      weight: true,
    });
  });

  it("isProductReady returns true for a READY product", () => {
    expect(isProductReady(READY_INPUT)).toBe(true);
  });
});

describe("computeProductReadiness · individual blockers", () => {
  it("blocks when Industry Relevance is PENDING", () => {
    const r = computeProductReadiness({
      ...READY_INPUT,
      product: {
        ...READY_PRODUCT,
        spec: { ...BASE_SPEC, __industry_relevance: { status: "PENDING" } },
      },
    });
    expect(r.status).toBe("BLOCKED");
    expect(r.blockers.map((b) => b.key)).toContain(
      "INDUSTRY_RELEVANCE_NOT_QUALIFIED",
    );
    expect(r.checks.industryRelevance).toBe(false);
  });

  it("blocks when Industry Relevance record is absent", () => {
    const r = computeProductReadiness({
      ...READY_INPUT,
      product: {
        ...READY_PRODUCT,
        spec: { ...BASE_SPEC, __industry_relevance: undefined },
      },
    });
    expect(r.blockers.map((b) => b.key)).toContain(
      "INDUSTRY_RELEVANCE_NOT_QUALIFIED",
    );
  });

  it("blocks when approved cost is missing from both slots", () => {
    const r = computeProductReadiness({
      ...READY_INPUT,
      product: {
        ...READY_PRODUCT,
        spec: { ...BASE_SPEC, __approved_cost: undefined },
      },
    });
    expect(r.blockers.map((b) => b.key)).toContain("APPROVED_COST_MISSING");
  });

  it("accepts approved cost from legacy __landed_cost slot", () => {
    const r = computeProductReadiness({
      ...READY_INPUT,
      product: {
        ...READY_PRODUCT,
        spec: {
          ...BASE_SPEC,
          __approved_cost: undefined,
          __landed_cost: { landed_unit_cost_pence: 300 },
        },
      },
    });
    expect(r.checks.approvedCost).toBe(true);
    expect(r.status).toBe("READY");
  });

  it("blocks when supplier evidence is not VERIFIED", () => {
    for (const bad of ["MISSING", "DEAD", "UNKNOWN", null] as const) {
      const r = computeProductReadiness({
        ...READY_INPUT,
        supplierEvidenceStatus: bad,
      });
      expect(r.blockers.map((b) => b.key)).toContain(
        "SUPPLIER_EVIDENCE_NOT_VERIFIED",
      );
    }
  });

  it("blocks when main image is missing or blank", () => {
    for (const bad of [null, "", "   "]) {
      const r = computeProductReadiness({
        ...READY_INPUT,
        product: { ...READY_PRODUCT, image_url: bad },
      });
      expect(r.blockers.map((b) => b.key)).toContain("MAIN_IMAGE_MISSING");
    }
  });

  it("blocks when description is missing or whitespace-only", () => {
    for (const bad of [null, "", "   "]) {
      const r = computeProductReadiness({
        ...READY_INPUT,
        product: { ...READY_PRODUCT, description: bad },
      });
      expect(r.blockers.map((b) => b.key)).toContain("DESCRIPTION_MISSING");
    }
  });

  it("blocks when SKU is missing", () => {
    const r = computeProductReadiness({
      ...READY_INPUT,
      product: { ...READY_PRODUCT, sku: null },
    });
    expect(r.blockers.map((b) => b.key)).toContain("SKU_MISSING");
  });
});

describe("computeProductReadiness · weight rule (owner 2026-12-03)", () => {
  it("accepts positive weight as resolved", () => {
    const r = computeProductReadiness({
      ...READY_INPUT,
      product: {
        ...READY_PRODUCT,
        spec: { ...BASE_SPEC, weight: { value: 710, unit: "g" } },
      },
    });
    expect(r.checks.weight).toBe(true);
    expect(classifyWeightState(r ? READY_PRODUCT.spec : null)).not.toBe(
      "undecided",
    );
  });

  it("accepts explicit zero as resolved (owner's NOT FOUND sentinel)", () => {
    const r = computeProductReadiness({
      ...READY_INPUT,
      product: {
        ...READY_PRODUCT,
        spec: { ...BASE_SPEC, weight: { value: 0, unit: "g" } },
      },
    });
    expect(r.checks.weight).toBe(true);
    expect(r.status).toBe("READY");
    expect(
      classifyWeightState({ ...BASE_SPEC, weight: { value: 0, unit: "g" } }),
    ).toBe("explicit-zero");
  });

  it("blocks when weight is absent", () => {
    const r = computeProductReadiness({
      ...READY_INPUT,
      product: {
        ...READY_PRODUCT,
        spec: { ...BASE_SPEC, weight: undefined },
      },
    });
    expect(r.blockers.map((b) => b.key)).toContain("WEIGHT_UNDECIDED");
  });

  it("blocks when weight.value is undefined", () => {
    const r = computeProductReadiness({
      ...READY_INPUT,
      product: {
        ...READY_PRODUCT,
        spec: { ...BASE_SPEC, weight: { unit: "g" } },
      },
    });
    expect(r.blockers.map((b) => b.key)).toContain("WEIGHT_UNDECIDED");
  });

  it("classifies non-finite and negative weights as undecided", () => {
    expect(
      classifyWeightState({ ...BASE_SPEC, weight: { value: NaN } }),
    ).toBe("undecided");
    expect(
      classifyWeightState({ ...BASE_SPEC, weight: { value: -5 } }),
    ).toBe("undecided");
    expect(
      classifyWeightState({ ...BASE_SPEC, weight: { value: Infinity } }),
    ).toBe("undecided");
  });
});

describe("computeProductReadiness · score math", () => {
  it("score is 0 when all 7 checks fail", () => {
    const r = computeProductReadiness({
      product: {
        id: "x",
        name: "x",
        description: null,
        sku: null,
        image_url: null,
        spec: {},
      },
      supplierEvidenceStatus: null,
    });
    expect(r.score).toBe(0);
    expect(r.blockers).toHaveLength(7);
    expect(r.status).toBe("BLOCKED");
  });

  it("score reflects partial progress", () => {
    const r = computeProductReadiness({
      product: {
        ...READY_PRODUCT,
        spec: { ...BASE_SPEC, __industry_relevance: { status: "PENDING" } },
      },
      supplierEvidenceStatus: "VERIFIED",
    });
    // 6 of 7 pass
    expect(r.score).toBe(Math.round((6 / 7) * 100));
    expect(r.status).toBe("BLOCKED");
  });

  it("reports multiple blockers when several checks fail", () => {
    const r = computeProductReadiness({
      product: {
        id: "x",
        name: "x",
        description: null,
        sku: "SKU-X",
        image_url: null,
        spec: { __industry_relevance: { status: "QUALIFIED" } },
      },
      supplierEvidenceStatus: "MISSING",
    });
    const keys = r.blockers.map((b) => b.key);
    expect(keys).toContain("DESCRIPTION_MISSING");
    expect(keys).toContain("MAIN_IMAGE_MISSING");
    expect(keys).toContain("SUPPLIER_EVIDENCE_NOT_VERIFIED");
    expect(keys).toContain("APPROVED_COST_MISSING");
    expect(keys).toContain("WEIGHT_UNDECIDED");
  });
});
