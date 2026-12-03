// Phase F2-4 · decision-summary unit tests.
//
// Owner-sealed 2026-12-02 F2 review:
//   · Standard 45 % markup produces ~31.03 % gross margin and MUST
//     qualify the BUYING_OPPORTUNITY margin floor.
//   · BUYING_OPPORTUNITY requires POSITIVE evidence on every gate
//     (supplier / quality / compliance / trademark / sample · all `true`)
//     AND landed cost ≥ 25 % below a STRONG exact-match benchmark
//     (≥ 3 of 5 evidence fields populated).
//   · Null / unknown values NEVER promote · they only downgrade.

import { describe, expect, it } from "vitest";
import {
  BUYING_OPPORTUNITY_LANDED_BELOW_BENCHMARK_PCT,
  BUYING_OPPORTUNITY_MIN_BENCHMARK_STRENGTH,
  BUYING_OPPORTUNITY_MIN_MARGIN_PCT,
  computeDecisionSummary,
  type DecisionInputs,
  type QualityGateState,
} from "../compute";
import {
  EMPTY_ENTRY,
  EMPTY_FX,
  EMPTY_RESEARCH,
  type CompetitorCandidate,
  type CompetitorEntry,
  type CompetitorResearch,
} from "@/lib/nex-native/competitor-research/types";

/* -------------------------------------------------------------------- */
/* Fixture builders                                                      */
/* -------------------------------------------------------------------- */

const FIXED_NOW = new Date("2026-12-02T12:00:00Z");
const FRESH_CHECKED_AT = "2026-12-01T12:00:00Z";

function candidate(
  overrides: Partial<CompetitorCandidate> = {},
): CompetitorCandidate {
  return {
    pricePence: 2000,
    currency: "GBP",
    deliveryMode: "included",
    deliveryChargePence: null,
    listingUrl: "https://example.com/listing",
    matchQuality: "verified",
    sellerName: "Test Seller",
    sellerStatus: null,
    ratingOutOf5: null,
    reviewCount: null,
    salesCount: null,
    evidenceRef: null,
    notes: null,
    brandModel: "Test Brand X-1",
    dimensions: "100mm",
    material: "steel",
    packQuantity: 1,
    qualitySpec: "EN388",
    checkedAt: FRESH_CHECKED_AT,
    lastVerifiedPricePence: 2000,
    isAvailable: true,
    deliveryConfirmed: true,
    isPromotion: false,
    promotionEndsAt: null,
    matchClassificationReason:
      "same Stanley 10-pack · 150mm · bi-metal · UK delivery confirmed",
    // Owner Req 1 · four-way classification + criticality flags.
    // Defaults left null so `inferMatchClassification` recommends from
    // the populated evidence (base fixture has all critical fields →
    // infers EXACT_MATCH).
    matchClassification: null,
    conflictingFields: [],
    materialIsCritical: null,
    qualitySpecIsCritical: null,
    ...overrides,
  };
}

function entry(overrides: Partial<CompetitorEntry> = {}): CompetitorEntry {
  return {
    ...EMPTY_ENTRY,
    ...overrides,
  };
}

function researchWithAmazonBenchmark(
  benchmarkCandidate: CompetitorCandidate,
): CompetitorResearch {
  return {
    ...EMPTY_RESEARCH,
    amazon: entry({
      pricePence: benchmarkCandidate.pricePence,
      currency: "GBP",
      deliveryMode: benchmarkCandidate.deliveryMode,
      matchQuality: "verified",
      candidates: [benchmarkCandidate],
    }),
    fx: EMPTY_FX,
  };
}

function baseInputs(
  overrides: Partial<DecisionInputs> = {},
): DecisionInputs {
  // Default happy-path inputs:
  //   landed £10 · recommended £14.50 (45 % markup, 31.03 % margin)
  //   benchmark £20 on Amazon · landed is 50 % below benchmark
  //   all evidence gates = true
  return {
    landedCostPence: 1000,
    isLandedProvisional: false,
    recommendedPricePence: 1450,
    research: researchWithAmazonBenchmark(candidate({ pricePence: 2000 })),
    qualityGate: "pass" as QualityGateState,
    complianceCleared: true,
    trademarkCleared: true,
    sampleTested: true,
    supplierVerified: true,
    now: FIXED_NOW,
    ...overrides,
  };
}

/* -------------------------------------------------------------------- */
/* F2-1 · markup vs margin                                               */
/* -------------------------------------------------------------------- */

describe("computeDecisionSummary · Phase F2-1 markup vs margin", () => {
  it("a standard 45 % markup (31.03 % margin) qualifies BUYING_OPPORTUNITY margin floor", () => {
    // landed £10 · recommended £14.50 → exactly the owner-sealed example.
    const r = computeDecisionSummary(baseInputs());
    expect(r.recommendation).toBe("buying_opportunity");
    expect(r.grossMarginPct).toBeCloseTo(31.03, 1);
  });

  it("margin floor is 30 %, not 35 %, so the standard markup never silently fails", () => {
    // Explicit threshold assertion so future drift is caught.
    expect(BUYING_OPPORTUNITY_MIN_MARGIN_PCT).toBe(30);
  });

  it("a product with margin just below 30 % drops to COMPETITIVE_READY_FOR_REVIEW", () => {
    // landed £10 · recommended £14.00 → margin (400/1400) = 28.57 %.
    // Landed is still 30 % below £20 benchmark so landedBelowPct passes.
    const r = computeDecisionSummary(
      baseInputs({ recommendedPricePence: 1400 }),
    );
    expect(r.recommendation).toBe("competitive_ready_for_review");
  });
});

/* -------------------------------------------------------------------- */
/* F2-2 · positive evidence required                                     */
/* -------------------------------------------------------------------- */

describe("computeDecisionSummary · Phase F2-2 positive evidence", () => {
  it("null supplierVerified → RESEARCH_INCOMPLETE (never BUYING_OPPORTUNITY)", () => {
    const r = computeDecisionSummary(
      baseInputs({ supplierVerified: null }),
    );
    expect(r.recommendation).toBe("research_incomplete");
  });

  it("false supplierVerified → RESEARCH_INCOMPLETE with failure reason", () => {
    const r = computeDecisionSummary(
      baseInputs({ supplierVerified: false }),
    );
    expect(r.recommendation).toBe("research_incomplete");
    expect(r.reason).toMatch(/supplier research failed/i);
  });

  it("null sampleTested → GOOD_SUPPLIER_SAMPLE_REQUIRED", () => {
    const r = computeDecisionSummary(
      baseInputs({ sampleTested: null }),
    );
    expect(r.recommendation).toBe("good_supplier_sample_required");
  });

  it("null qualityGate → QUALITY_CHECK_REQUIRED", () => {
    const r = computeDecisionSummary(
      baseInputs({ qualityGate: null }),
    );
    expect(r.recommendation).toBe("quality_check_required");
  });

  it("qualityGate requires_review → QUALITY_CHECK_REQUIRED", () => {
    const r = computeDecisionSummary(
      baseInputs({ qualityGate: "requires_review" }),
    );
    expect(r.recommendation).toBe("quality_check_required");
  });

  it("false complianceCleared → QUALITY_CHECK_REQUIRED", () => {
    const r = computeDecisionSummary(
      baseInputs({ complianceCleared: false }),
    );
    expect(r.recommendation).toBe("quality_check_required");
    expect(r.reason).toMatch(/compliance/i);
  });

  it("null trademarkCleared → QUALITY_CHECK_REQUIRED", () => {
    const r = computeDecisionSummary(
      baseInputs({ trademarkCleared: null }),
    );
    expect(r.recommendation).toBe("quality_check_required");
    expect(r.reason).toMatch(/trademark/i);
  });
});

/* -------------------------------------------------------------------- */
/* F2-3 · exact-match comparability                                      */
/* -------------------------------------------------------------------- */

describe("computeDecisionSummary · Phase F2-3 benchmark comparability", () => {
  it("weak benchmark (strength 1) drops BUYING_OPPORTUNITY to COMPETITIVE_READY_FOR_REVIEW", () => {
    const weak = candidate({
      pricePence: 2000,
      brandModel: null,
      dimensions: null,
      material: null,
      packQuantity: null,
      qualitySpec: "EN388", // 1/5
    });
    const r = computeDecisionSummary(
      baseInputs({ research: researchWithAmazonBenchmark(weak) }),
    );
    expect(r.recommendation).toBe("competitive_ready_for_review");
  });

  it("strength threshold is 3", () => {
    expect(BUYING_OPPORTUNITY_MIN_BENCHMARK_STRENGTH).toBe(3);
  });

  it("strength 3 with all CRITICAL attributes populated promotes BUYING_OPPORTUNITY", () => {
    // Critical fields = brandModel + dimensions + packQuantity.
    // Material + qualitySpec can be null · strength = 3 / 5.
    const mid = candidate({
      pricePence: 2000,
      brandModel: "X-1",
      dimensions: "100mm",
      material: null,
      packQuantity: 1,
      qualitySpec: null, // 3/5, critical passes
    });
    const r = computeDecisionSummary(
      baseInputs({ research: researchWithAmazonBenchmark(mid) }),
    );
    expect(r.recommendation).toBe("buying_opportunity");
  });

  it("strength 3 WITHOUT packQuantity (critical missing) drops to COMPETITIVE", () => {
    // F2-6 · owner pack-size example: material + brandModel +
    // dimensions is still three fields but packQuantity is null.
    // This must NOT promote to BUYING_OPPORTUNITY.
    const mid = candidate({
      pricePence: 2000,
      brandModel: "X-1",
      dimensions: "100mm",
      material: "steel",
      packQuantity: null, // critical missing
      qualitySpec: null,
    });
    const r = computeDecisionSummary(
      baseInputs({ research: researchWithAmazonBenchmark(mid) }),
    );
    expect(r.recommendation).toBe("competitive_ready_for_review");
    expect(r.reason).toMatch(/critical attributes not fully recorded/i);
  });

  it("deliveryConfirmed=false forces strength 0 even with all fields populated", () => {
    const strongButUndelivered = candidate({
      pricePence: 2000,
      deliveryConfirmed: false, // hard disqualifier
    });
    const r = computeDecisionSummary(
      baseInputs({
        research: researchWithAmazonBenchmark(strongButUndelivered),
      }),
    );
    // deliveryConfirmed=false also hits the benchmark picker's
    // unavailable path upstream · we expect research_incomplete OR a
    // downgrade to review, but NEVER buying_opportunity.
    expect(r.recommendation).not.toBe("buying_opportunity");
  });

  it("landed only 20 % below benchmark (below 25 % threshold) drops to COMPETITIVE_READY_FOR_REVIEW", () => {
    // landed £10 · benchmark £12.50 → landedBelowPct = 20 %.
    // recommended still £14.50 for comparability.
    const r = computeDecisionSummary(
      baseInputs({
        research: researchWithAmazonBenchmark(
          candidate({ pricePence: 1250 }),
        ),
        recommendedPricePence: 1200, // under benchmark so verdict stays competitive
      }),
    );
    expect(r.recommendation).toBe("competitive_ready_for_review");
  });

  it("landed-below-benchmark threshold is 25 %", () => {
    expect(BUYING_OPPORTUNITY_LANDED_BELOW_BENCHMARK_PCT).toBe(25);
  });
});

/* -------------------------------------------------------------------- */
/* F2-5 · BUYING_OPPORTUNITY vs COMPETITIVE separation + positive tone   */
/* -------------------------------------------------------------------- */

describe("computeDecisionSummary · Phase F2-5 commercially viable positive tone", () => {
  it("commercially viable + below 25 % floor → COMPETITIVE with positive-tone reason naming the specific missing condition", () => {
    // landed £10 · benchmark £12.50 → landedBelowPct = 20 %.
    // All other gates still true. Verdict stays competitive because
    // recommended £12 is under benchmark £12.50.
    const r = computeDecisionSummary(
      baseInputs({
        research: researchWithAmazonBenchmark(
          candidate({ pricePence: 1250 }),
        ),
        recommendedPricePence: 1200,
      }),
    );
    expect(r.recommendation).toBe("competitive_ready_for_review");
    expect(r.reason).toMatch(/commercially viable/i);
    expect(r.reason).toMatch(/exceptional-sourcing/i);
    expect(r.reason).toMatch(/20\.0 % below benchmark/);
  });

  it("COMPETITIVE reason does NOT use rejection-tone language", () => {
    const r = computeDecisionSummary(
      baseInputs({
        research: researchWithAmazonBenchmark(
          candidate({ pricePence: 1250 }),
        ),
        recommendedPricePence: 1200,
      }),
    );
    expect(r.reason).not.toMatch(/\breject/i);
    expect(r.reason).not.toMatch(/unprofitable/i);
    expect(r.reason).not.toMatch(/\bfail/i);
  });

  it("happy-path BUYING_OPPORTUNITY uses the 'exceptional sourcing' tone", () => {
    const r = computeDecisionSummary(baseInputs());
    expect(r.recommendation).toBe("buying_opportunity");
    expect(r.reason).toMatch(/exceptional sourcing/i);
  });

  it("critical-attribute gap on COMPETITIVE reason lists the critical-attributes condition", () => {
    const r = computeDecisionSummary(
      baseInputs({
        research: researchWithAmazonBenchmark(
          candidate({
            pricePence: 2000,
            packQuantity: null, // critical missing
          }),
        ),
      }),
    );
    expect(r.recommendation).toBe("competitive_ready_for_review");
    expect(r.reason).toMatch(/pack quantity/i);
  });
});

/* -------------------------------------------------------------------- */
/* F2-6 · critical-attributes gate on BUYING_OPPORTUNITY                 */
/* -------------------------------------------------------------------- */

describe("computeDecisionSummary · Phase F2-6 critical attributes", () => {
  it("null brandModel disqualifies critical-attributes gate", () => {
    const r = computeDecisionSummary(
      baseInputs({
        research: researchWithAmazonBenchmark(
          candidate({ pricePence: 2000, brandModel: null }),
        ),
      }),
    );
    expect(r.recommendation).toBe("competitive_ready_for_review");
  });

  it("null dimensions disqualifies critical-attributes gate", () => {
    const r = computeDecisionSummary(
      baseInputs({
        research: researchWithAmazonBenchmark(
          candidate({ pricePence: 2000, dimensions: null }),
        ),
      }),
    );
    expect(r.recommendation).toBe("competitive_ready_for_review");
  });

  it("null packQuantity disqualifies critical-attributes gate (pack-size owner example)", () => {
    const r = computeDecisionSummary(
      baseInputs({
        research: researchWithAmazonBenchmark(
          candidate({ pricePence: 2000, packQuantity: null }),
        ),
      }),
    );
    expect(r.recommendation).toBe("competitive_ready_for_review");
  });

  it("null material does NOT block BUYING_OPPORTUNITY (material is not critical)", () => {
    const r = computeDecisionSummary(
      baseInputs({
        research: researchWithAmazonBenchmark(
          candidate({ pricePence: 2000, material: null }),
        ),
      }),
    );
    expect(r.recommendation).toBe("buying_opportunity");
  });

  it("null qualitySpec does NOT block BUYING_OPPORTUNITY (qualitySpec is not critical)", () => {
    const r = computeDecisionSummary(
      baseInputs({
        research: researchWithAmazonBenchmark(
          candidate({ pricePence: 2000, qualitySpec: null }),
        ),
      }),
    );
    expect(r.recommendation).toBe("buying_opportunity");
  });

  it("candidate.matchClassificationReason parses through to the DecisionResult verdict", () => {
    const r = computeDecisionSummary(baseInputs());
    expect(r.verdict.benchmark?.candidate?.matchClassificationReason).toMatch(
      /stanley/i,
    );
  });
});

/* -------------------------------------------------------------------- */
/* Walk-away states                                                      */
/* -------------------------------------------------------------------- */

describe("computeDecisionSummary · walk-away states", () => {
  it("recommended > benchmark by > 10 % → PRICE_TOO_HIGH", () => {
    // landed £10 · recommended £14.50 · benchmark £12 → gap +20.8 %.
    const r = computeDecisionSummary(
      baseInputs({
        research: researchWithAmazonBenchmark(
          candidate({ pricePence: 1200 }),
        ),
      }),
    );
    expect(r.recommendation).toBe("price_too_high");
  });

  it("verdict unprofitable → PRICE_TOO_HIGH (walk away)", () => {
    // Minimum return floor = 15 % → floor sell = £11.50 for landed £10.
    // Benchmark at £11.00 is below the floor → verdict unprofitable.
    const r = computeDecisionSummary(
      baseInputs({
        research: researchWithAmazonBenchmark(
          candidate({ pricePence: 1100 }),
        ),
      }),
    );
    expect(r.recommendation).toBe("price_too_high");
  });

  it("landed cost null → RESEARCH_INCOMPLETE", () => {
    const r = computeDecisionSummary(
      baseInputs({ landedCostPence: null }),
    );
    expect(r.recommendation).toBe("research_incomplete");
  });

  it("landed provisional → RESEARCH_INCOMPLETE", () => {
    const r = computeDecisionSummary(
      baseInputs({ isLandedProvisional: true }),
    );
    expect(r.recommendation).toBe("research_incomplete");
  });

  it("empty research (no benchmark) → RESEARCH_INCOMPLETE", () => {
    const r = computeDecisionSummary(
      baseInputs({ research: EMPTY_RESEARCH }),
    );
    expect(r.recommendation).toBe("research_incomplete");
  });
});

/* -------------------------------------------------------------------- */
/* Owner commercial-safety invariants                                    */
/* -------------------------------------------------------------------- */

describe("computeDecisionSummary · commercial safety invariants", () => {
  it("never returns an undefined recommendation", () => {
    const r = computeDecisionSummary(baseInputs());
    expect(r.recommendation).toBeTruthy();
    expect(r.label).toBeTruthy();
    expect(r.reason).toBeTruthy();
  });

  it("every state carries a human-readable reason", () => {
    const states: Array<Partial<DecisionInputs>> = [
      {},
      { supplierVerified: null },
      { qualityGate: null },
      { sampleTested: null },
      { landedCostPence: null },
      {
        research: researchWithAmazonBenchmark(candidate({ pricePence: 1100 })),
      },
    ];
    for (const override of states) {
      const r = computeDecisionSummary(baseInputs(override));
      expect(r.reason.length).toBeGreaterThan(5);
    }
  });

  it("decision result always passes through the computed gross margin", () => {
    const r = computeDecisionSummary(baseInputs());
    expect(r.grossMarginPct).not.toBeNull();
  });
});
