// src/lib/nex-native/competitor-research/__tests__/benchmark-classification.test.ts
//
// Owner Req 1 · four-way match classification + material/quality
// criticality. Locks down the picker rules so a future refactor cannot
// silently regress to "three populated fields = exact match".

import { describe, expect, it } from "vitest";
import {
  effectiveMatchClassification,
  inferMatchClassification,
  pickChannelBenchmarkCandidate,
} from "../benchmark";
import {
  EMPTY_ENTRY,
  type CompetitorCandidate,
  type CompetitorEntry,
} from "../types";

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
    brandModel: "Stanley X-1",
    dimensions: "150mm",
    material: "steel",
    packQuantity: 10,
    qualitySpec: "EN388",
    checkedAt: FRESH_CHECKED_AT,
    lastVerifiedPricePence: 2000,
    isAvailable: true,
    deliveryConfirmed: true,
    isPromotion: false,
    promotionEndsAt: null,
    matchClassificationReason: null,
    matchClassification: null,
    conflictingFields: [],
    materialIsCritical: null,
    qualitySpecIsCritical: null,
    measurements: null,
    ...overrides,
  };
}

function entryWith(cs: readonly CompetitorCandidate[]): CompetitorEntry {
  return { ...EMPTY_ENTRY, matchQuality: "verified", candidates: cs };
}

/* -------------------------------------------------------------------- */
/* inferMatchClassification                                              */
/* -------------------------------------------------------------------- */

describe("inferMatchClassification", () => {
  it("returns EXACT_MATCH when all critical fields populated and no conflicts", () => {
    expect(inferMatchClassification(candidate())).toBe("exact_match");
  });

  it("returns CONFLICTING_SPECIFICATIONS when conflictingFields is non-empty", () => {
    const c = candidate({ conflictingFields: ["packQuantity"] });
    expect(inferMatchClassification(c)).toBe("conflicting_specifications");
  });

  it("conflicts win over all other rules", () => {
    // Even with pristine evidence, a recorded conflict dominates.
    const c = candidate({ conflictingFields: ["qualitySpec"] });
    expect(inferMatchClassification(c)).toBe("conflicting_specifications");
  });

  it("returns INSUFFICIENT_EVIDENCE when brandModel is null", () => {
    expect(
      inferMatchClassification(candidate({ brandModel: null })),
    ).toBe("insufficient_evidence");
  });

  it("returns INSUFFICIENT_EVIDENCE when dimensions is null", () => {
    expect(
      inferMatchClassification(candidate({ dimensions: null })),
    ).toBe("insufficient_evidence");
  });

  it("returns INSUFFICIENT_EVIDENCE when packQuantity is null (owner pack-size rule)", () => {
    expect(
      inferMatchClassification(candidate({ packQuantity: null })),
    ).toBe("insufficient_evidence");
  });

  it("returns INSUFFICIENT_EVIDENCE when materialIsCritical=true AND material=null", () => {
    const c = candidate({ material: null, materialIsCritical: true });
    expect(inferMatchClassification(c)).toBe("insufficient_evidence");
  });

  it("returns INSUFFICIENT_EVIDENCE when qualitySpecIsCritical=true AND qualitySpec=null (glove rating example)", () => {
    const c = candidate({ qualitySpec: null, qualitySpecIsCritical: true });
    expect(inferMatchClassification(c)).toBe("insufficient_evidence");
  });

  it("returns EXACT_MATCH when materialIsCritical=true AND material is populated", () => {
    const c = candidate({ material: "nitrile", materialIsCritical: true });
    expect(inferMatchClassification(c)).toBe("exact_match");
  });

  it("returns EXACT_MATCH when material is null but materialIsCritical is explicitly FALSE", () => {
    // Admin has said "material is aesthetic here, null is acceptable".
    const c = candidate({ material: null, materialIsCritical: false });
    expect(inferMatchClassification(c)).toBe("exact_match");
  });

  it("returns EXACT_MATCH when qualitySpec is null and criticality is null (no recorded concern)", () => {
    // Admin has not flagged quality-spec as critical · we don't invent
    // criticality. Compute.test asserts this case promotes BUYING_OPPORTUNITY.
    const c = candidate({ qualitySpec: null });
    expect(inferMatchClassification(c)).toBe("exact_match");
  });

  it("empty-string critical fields are treated as missing", () => {
    expect(
      inferMatchClassification(candidate({ brandModel: "   " })),
    ).toBe("insufficient_evidence");
    expect(
      inferMatchClassification(candidate({ dimensions: "" })),
    ).toBe("insufficient_evidence");
  });

  it("empty-string material with materialIsCritical=true is INSUFFICIENT", () => {
    const c = candidate({ material: "   ", materialIsCritical: true });
    expect(inferMatchClassification(c)).toBe("insufficient_evidence");
  });
});

/* -------------------------------------------------------------------- */
/* effectiveMatchClassification                                          */
/* -------------------------------------------------------------------- */

describe("effectiveMatchClassification", () => {
  it("admin-recorded classification overrides the inferred one", () => {
    // Pristine evidence would infer EXACT · admin downgrades to COMPARABLE.
    const c = candidate({ matchClassification: "comparable_alternative" });
    expect(effectiveMatchClassification(c)).toBe("comparable_alternative");
  });

  it("admin CONFLICTING override wins even with no recorded conflictingFields", () => {
    const c = candidate({ matchClassification: "conflicting_specifications" });
    expect(effectiveMatchClassification(c)).toBe("conflicting_specifications");
  });

  it("falls back to inferred when admin classification is null", () => {
    expect(effectiveMatchClassification(candidate())).toBe("exact_match");
  });
});

/* -------------------------------------------------------------------- */
/* pickChannelBenchmarkCandidate · classification filter                 */
/* -------------------------------------------------------------------- */

describe("pickChannelBenchmarkCandidate · Req 1 filter", () => {
  it("picks an EXACT_MATCH candidate", () => {
    const c = candidate({ pricePence: 1500 });
    const picked = pickChannelBenchmarkCandidate(entryWith([c]), FIXED_NOW);
    expect(picked).toBe(c);
  });

  it("skips a COMPARABLE_ALTERNATIVE even when it is cheaper", () => {
    const cheaperComparable = candidate({
      pricePence: 1000,
      matchClassification: "comparable_alternative",
    });
    const pricierExact = candidate({ pricePence: 2000 });
    const picked = pickChannelBenchmarkCandidate(
      entryWith([cheaperComparable, pricierExact]),
      FIXED_NOW,
    );
    expect(picked).toBe(pricierExact);
  });

  it("skips a CONFLICTING_SPECIFICATIONS even when cheaper (owner pack-size example)", () => {
    const cheaperConflict = candidate({
      pricePence: 1000,
      conflictingFields: ["packQuantity"], // our 10-pack vs their 25-pack
    });
    const pricierExact = candidate({ pricePence: 2000 });
    const picked = pickChannelBenchmarkCandidate(
      entryWith([cheaperConflict, pricierExact]),
      FIXED_NOW,
    );
    expect(picked).toBe(pricierExact);
  });

  it("still picks an INSUFFICIENT_EVIDENCE candidate · downstream critical-attributes gate demotes product", () => {
    // Owner Req 1 is about classification labelling, not blocking the
    // benchmark math. The decision engine's strength gate handles the
    // "we don't have enough evidence to recommend BUY" case separately.
    const insufficient = candidate({
      pricePence: 1500,
      packQuantity: null, // → insufficient_evidence
    });
    const picked = pickChannelBenchmarkCandidate(
      entryWith([insufficient]),
      FIXED_NOW,
    );
    expect(picked).toBe(insufficient);
  });

  it("returns null when ALL candidates are comparable/conflicting", () => {
    const comparable = candidate({
      pricePence: 1000,
      matchClassification: "comparable_alternative",
    });
    const conflicting = candidate({
      pricePence: 1200,
      conflictingFields: ["dimensions"],
    });
    const picked = pickChannelBenchmarkCandidate(
      entryWith([comparable, conflicting]),
      FIXED_NOW,
    );
    expect(picked).toBeNull();
  });
});
