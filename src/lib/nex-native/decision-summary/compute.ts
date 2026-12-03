// src/lib/nex-native/decision-summary/compute.ts
//
// Cycle 6+ · owner-sealed 2026-12-02 · improvement 5 · Phase F2 review.
//
// Single aggregated RECOMMENDATION per product · the admin's
// quick-decision summary. Recommendations only · never automatic
// approvals (owner rule · "admin approves · supplier · price ·
// category · publication").
//
// Owner-sealed taxonomy (6 recommendations):
//
//   · BUYING_OPPORTUNITY         · landed cost SIGNIFICANTLY below
//                                   cheapest verified competitor AND
//                                   ALL positive-evidence gates pass:
//                                   supplier verified · landed approved
//                                   · verified exact-match competitor
//                                   · quality PASS · compliance · trade-
//                                   mark · sample tested. Any null/false
//                                   gate downgrades (never promotes).
//   · GOOD_SUPPLIER_SAMPLE_REQUIRED · supplier passes research but no
//                                     sample yet.
//   · COMPETITIVE_READY_FOR_REVIEW · pricing + margin + quality pass
//                                    · admin review before publish.
//   · PRICE_TOO_HIGH             · recommended price > cheapest
//                                   competitor by > 10 %, OR verdict
//                                   is unprofitable.
//   · QUALITY_CHECK_REQUIRED     · pricing OK but quality / compliance
//                                   / trademark checks outstanding.
//   · RESEARCH_INCOMPLETE        · benchmark null OR landed cost missing
//                                   OR candidates not yet verified.
//
// Phase F2 review 2026-12-02 · correctness fixes:
//
//   F2-1 · Markup ≠ margin. Standard 45 % markup produces ~31.03 %
//          gross margin — the opportunity-maker is "landed well below
//          benchmark" (new `BUYING_OPPORTUNITY_LANDED_BELOW_BENCHMARK_PCT`
//          threshold), NOT an elevated margin. The margin gate stays at
//          "at least the standard markup is achievable" so a 45 %-markup
//          product is not disqualified because 31 % < 35 %.
//
//   F2-2 · Positive evidence required. BUYING_OPPORTUNITY requires
//          `supplierVerified === true` AND `sampleTested === true` in
//          addition to the quality / compliance / trademark gates. A
//          null (unknown) value NEVER promotes — only explicit true does.
//
//   F2-3 · Exact-match comparability. Enforced upstream in
//          `pickChannelBenchmarkCandidate` via `exactMatchStrength`. A
//          weak benchmark still counts for COMPETITIVE / REVIEW price,
//          but BUYING_OPPORTUNITY requires a STRONG benchmark
//          (strength ≥ 3 / 5 evidence fields present).
//
//   F2-5 · Commercially viable products that pass all gates but do NOT
//          hit the 25 % exceptional-sourcing floor (or the strength /
//          critical-attributes checks) are NOT rejected. They route to
//          COMPETITIVE_READY_FOR_REVIEW with a positive-tone reason that
//          names the specific exceptional-sourcing condition still open.
//          Owner F2-5: "do not reject commercially viable products
//          solely because they miss the 25 % threshold."
//
//   F2-6 · Critical attributes gate. A strength of 3-of-5 is a QUANTITY
//          check (three fields populated). BUYING_OPPORTUNITY additionally
//          requires the three CRITICAL fields to be populated:
//          brandModel, dimensions and packQuantity (owner F2-6 pack-size
//          example). `matchClassificationReason` on the candidate records
//          the admin's human reasoning so the HQ card can display it.
//
// Four-distinct-decisions principle (owner F2-7, sealed 2026-12-02):
// "the system must distinguish between a good product, a good
//  supplier, a good buying opportunity and a product that is actually
//  approved to sell. Those are four different decisions. We should
//  never let Claude combine them into one green tick." The decision
// engine ONLY surfaces recommendations; it does not auto-approve
// supplier, sample, product or publication. Approvals are explicit,
// admin-driven events in separate modules.
//
// Pure functions · no I/O · deterministic. Reference `now` injectable.

import {
  deriveGrossMarginPct,
} from "@/lib/nex-native/landed-cost/markup";
import type {
  CompetitorCandidate,
  CompetitorResearch,
} from "@/lib/nex-native/competitor-research/types";
import {
  exactMatchStrength,
  hasCriticalMatchEvidence,
  pickChannelBenchmarkCandidate,
} from "@/lib/nex-native/competitor-research/benchmark";
import {
  computePricingVerdict,
  type PricingVerdict,
  type VerdictResult,
} from "@/lib/nex-native/pricing-verdict/compute";

export type DecisionRecommendation =
  | "buying_opportunity"
  | "good_supplier_sample_required"
  | "competitive_ready_for_review"
  | "price_too_high"
  | "quality_check_required"
  | "research_incomplete";

export const DECISION_LABEL: Record<DecisionRecommendation, string> = {
  buying_opportunity: "BUYING OPPORTUNITY",
  good_supplier_sample_required: "GOOD SUPPLIER — SAMPLE REQUIRED",
  competitive_ready_for_review: "COMPETITIVE — READY FOR ADMIN REVIEW",
  price_too_high: "PRICE TOO HIGH",
  quality_check_required: "QUALITY CHECK REQUIRED",
  research_incomplete: "RESEARCH INCOMPLETE",
};

/**
 * Quality gate state flowing in from `quality-gate-ribbon` + spec
 * breakdown. Null = not yet evaluated. "pass" / "requires_review" /
 * "missing" / "invalid" mirror the existing quality-gate taxonomy.
 */
export type QualityGateState =
  | "pass"
  | "requires_review"
  | "missing"
  | "invalid"
  | null;

/**
 * Compliance / trademark / sample booleans. `null` = unknown ·
 * `false` = checked and failing · `true` = checked and passing.
 * Unknown values DOWNGRADE the recommendation (never upgrade).
 */
export interface DecisionInputs {
  readonly landedCostPence: number | null;
  readonly isLandedProvisional: boolean;
  readonly recommendedPricePence: number | null;
  readonly research: CompetitorResearch;
  readonly qualityGate: QualityGateState;
  readonly complianceCleared: boolean | null;
  readonly trademarkCleared: boolean | null;
  readonly sampleTested: boolean | null;
  /** Phase F2 · Supplier research outcome. `null` = unknown, `false` =
   *  researched and failed, `true` = researched and verified. ONLY
   *  `true` permits promotion to BUYING_OPPORTUNITY. */
  readonly supplierVerified: boolean | null;
  /** Reference date · injectable for deterministic testing. */
  readonly now?: Date;
}

export interface DecisionResult {
  readonly recommendation: DecisionRecommendation;
  readonly label: string;
  /** One short sentence explaining what drove the recommendation.
   *  Admin reads this before acting. */
  readonly reason: string;
  /** The pricing-verdict + benchmark used · passed through so the UI
   *  does not need to re-compute. */
  readonly verdict: VerdictResult;
  /** Gross margin percentage at the recommended price · null when
   *  landed is missing or recommended is missing. */
  readonly grossMarginPct: number | null;
}

/** Phase F2 · the opportunity-maker. Landed cost must be at least this
 *  % BELOW the cheapest verified UK benchmark for BUYING_OPPORTUNITY to
 *  fire. Expressed as "benchmark price is at least N % above our landed
 *  cost" · i.e. (benchmark - landed) / benchmark >= N /100.
 *  Owner-sealed value: 25 % cushion between landed and benchmark. */
export const BUYING_OPPORTUNITY_LANDED_BELOW_BENCHMARK_PCT = 25;

/** Phase F2 · minimum gross margin for the recommended sell price.
 *  Owner-sealed: the STANDARD 45 % markup produces ~31.03 % gross
 *  margin, so this floor is set to 30 % · the standard markup must not
 *  disqualify a product. If future category policy requires a higher
 *  margin, override via a dedicated input rather than raising this. */
export const BUYING_OPPORTUNITY_MIN_MARGIN_PCT = 30;

/** Phase F2 · minimum exact-match evidence strength for the benchmark
 *  used by a BUYING_OPPORTUNITY recommendation. The candidate must have
 *  at least this many of the five evidence fields populated: brand/
 *  model, dimensions, material, pack quantity, quality spec. */
export const BUYING_OPPORTUNITY_MIN_BENCHMARK_STRENGTH = 3;

/** Pricing gap threshold · % by which recommended must exceed the
 *  benchmark before we call PRICE_TOO_HIGH. Matches the Phase-1
 *  MARGINAL_THRESHOLD_PCT for consistency. */
const PRICE_TOO_HIGH_GAP_PCT = 10;

function pricingGapPct(
  recommendedPence: number,
  benchmarkPence: number,
): number {
  return ((recommendedPence - benchmarkPence) / benchmarkPence) * 100;
}

/**
 * Compute the recommendation. Pure · no I/O.
 *
 * Phase F2 cascade:
 *   1. RESEARCH_INCOMPLETE — landed missing/provisional, recommended
 *      null, verdict insufficient_data, OR supplierVerified !== true
 *      (owner F2-2: supplier research is part of research).
 *   2. PRICE_TOO_HIGH — verdict review_price with gap > 10 %, OR verdict
 *      unprofitable (floor breach, walk away).
 *   3. QUALITY_CHECK_REQUIRED — any of quality/compliance/trademark not
 *      an explicit `true`. Null (unknown) downgrades here.
 *   4. GOOD_SUPPLIER_SAMPLE_REQUIRED — sample not yet tested.
 *   5. BUYING_OPPORTUNITY — requires POSITIVE evidence on every gate
 *      AND: verdict competitive, benchmark strength ≥ 3, landed ≥ 25 %
 *      below benchmark, margin ≥ 30 % (so a standard 45 % markup qualifies).
 *   6. COMPETITIVE_READY_FOR_REVIEW — default happy path.
 */
export function computeDecisionSummary(
  inputs: DecisionInputs,
): DecisionResult {
  const verdict = computePricingVerdict({
    landedCostPence: inputs.landedCostPence,
    recommendedPricePence: inputs.recommendedPricePence,
    research: inputs.research,
    now: inputs.now,
  });
  const grossMarginPct = deriveGrossMarginPct(
    inputs.recommendedPricePence,
    inputs.landedCostPence,
  );

  // RESEARCH_INCOMPLETE · any prerequisite input missing. Supplier
  // research is part of research · unverified supplier routes here so
  // the admin knows the upstream work is outstanding.
  if (
    inputs.landedCostPence === null ||
    inputs.isLandedProvisional ||
    inputs.recommendedPricePence === null ||
    verdict.verdict === "insufficient_data" ||
    inputs.supplierVerified !== true
  ) {
    return {
      recommendation: "research_incomplete",
      label: DECISION_LABEL.research_incomplete,
      reason:
        verdict.verdict === "insufficient_data"
          ? verdict.reason
          : inputs.landedCostPence === null || inputs.isLandedProvisional
          ? "Landed cost is incomplete · nothing to decide on."
          : inputs.recommendedPricePence === null
          ? "Recommended price could not be derived."
          : inputs.supplierVerified === false
          ? "Supplier research failed · do not advance this product."
          : "Supplier research is not yet verified.",
      verdict,
      grossMarginPct,
    };
  }

  // PRICE_TOO_HIGH · recommended too far above benchmark.
  if (
    verdict.verdict === "review_price" &&
    verdict.benchmark !== null &&
    inputs.recommendedPricePence !== null
  ) {
    const gapPct = pricingGapPct(
      inputs.recommendedPricePence,
      verdict.benchmark.deliveredPence,
    );
    if (gapPct > PRICE_TOO_HIGH_GAP_PCT) {
      return {
        recommendation: "price_too_high",
        label: DECISION_LABEL.price_too_high,
        reason: `Recommended £${(inputs.recommendedPricePence / 100).toFixed(
          2,
        )} is ${gapPct.toFixed(1)} % above ${verdict.benchmark.heading}.`,
        verdict,
        grossMarginPct,
      };
    }
  }

  // UNPROFITABLE from verdict · walk away. Treated as PRICE_TOO_HIGH's
  // peer: we cannot sell here commercially, surface it as a hard stop.
  if (verdict.verdict === "unprofitable") {
    return {
      recommendation: "price_too_high",
      label: DECISION_LABEL.price_too_high,
      reason: verdict.reason,
      verdict,
      grossMarginPct,
    };
  }

  // QUALITY_CHECK_REQUIRED · pricing OK but quality/compliance/trademark
  // outstanding or failing. Trademark FAIL blocks absolutely; compliance
  // FAIL blocks absolutely; QG missing/invalid/requires_review needs
  // review. Nulls (unknown) also downgrade us here · we never promote a
  // product to opportunity without positive evidence.
  const qualityPassing = inputs.qualityGate === "pass";
  const trademarkPassing = inputs.trademarkCleared === true;
  const compliancePassing = inputs.complianceCleared === true;
  if (!qualityPassing || !trademarkPassing || !compliancePassing) {
    const missing: string[] = [];
    if (!qualityPassing) missing.push("quality gate");
    if (!trademarkPassing) missing.push("trademark");
    if (!compliancePassing) missing.push("compliance");
    return {
      recommendation: "quality_check_required",
      label: DECISION_LABEL.quality_check_required,
      reason: `Pricing is in range · outstanding: ${missing.join(", ")}.`,
      verdict,
      grossMarginPct,
    };
  }

  // GOOD_SUPPLIER_SAMPLE_REQUIRED · supplier research passes all checks
  // but we haven't physically tested a sample yet. Owner rule: samples
  // gate before quality approval.
  if (inputs.sampleTested !== true) {
    return {
      recommendation: "good_supplier_sample_required",
      label: DECISION_LABEL.good_supplier_sample_required,
      reason:
        "Supplier + pricing checks pass · request physical sample before approving.",
      verdict,
      grossMarginPct,
    };
  }

  // BUYING_OPPORTUNITY · Phase F2 positive-evidence gate (F2-1/2/3 +
  // F2-6 critical attributes). COMPETITIVE_READY_FOR_REVIEW is the
  // default happy-path outcome · it is NOT a rejection. We only
  // promote to BUYING_OPPORTUNITY when ALL of these hold:
  //
  //   · Verdict `competitive` (never `review_price` here).
  //   · Benchmark exists.
  //   · Gross margin ≥ 30 % (standard 45 % markup → ~31.03 %).
  //   · Landed ≥ 25 % below benchmark · the exceptional-sourcing floor.
  //   · Best exact-match candidate across Amazon + eBay:
  //       - strength ≥ 3 / 5 (F2-3 quantity of evidence), AND
  //       - critical attributes populated (F2-6 brandModel +
  //         dimensions + packQuantity · the pack-size-mismatch guard).
  //   · All supplier/quality/compliance/trademark/sample gates have
  //     already been proved `=== true` above.
  //
  // When any of these fail, we fall through to COMPETITIVE_READY_FOR_
  // REVIEW with a POSITIVE-TONE reason naming exactly which exceptional-
  // sourcing condition was not met. Owner F2-5: "do not reject
  // commercially viable products solely because they miss the 25 %
  // threshold."

  let bestEvidenceCandidate: CompetitorCandidate | null = null;
  let bestStrength = 0;
  if (verdict.benchmark !== null && verdict.benchmark.candidate !== null) {
    bestEvidenceCandidate = verdict.benchmark.candidate;
    bestStrength = exactMatchStrength(verdict.benchmark.candidate);
  }
  // Secondary-channel picks may carry stronger evidence than the
  // winning candidate · query each channel so a strong Amazon match
  // isn't ignored because the eBay pick won on price alone.
  for (const channel of ["amazon", "ebay"] as const) {
    if (
      verdict.benchmark !== null &&
      verdict.benchmark.channel === channel
    ) {
      continue;
    }
    const p = pickChannelBenchmarkCandidate(
      inputs.research[channel],
      inputs.now,
    );
    if (p === null) continue;
    const s = exactMatchStrength(p);
    if (s > bestStrength) {
      bestStrength = s;
      bestEvidenceCandidate = p;
    }
  }

  const landedBelowPct =
    verdict.benchmark !== null
      ? ((verdict.benchmark.deliveredPence - inputs.landedCostPence) /
          verdict.benchmark.deliveredPence) *
        100
      : null;
  const strengthPasses =
    bestStrength >= BUYING_OPPORTUNITY_MIN_BENCHMARK_STRENGTH;
  const criticalPasses =
    bestEvidenceCandidate !== null &&
    hasCriticalMatchEvidence(bestEvidenceCandidate);
  const landedPasses =
    landedBelowPct !== null &&
    landedBelowPct >= BUYING_OPPORTUNITY_LANDED_BELOW_BENCHMARK_PCT;
  const marginPasses =
    grossMarginPct !== null &&
    grossMarginPct >= BUYING_OPPORTUNITY_MIN_MARGIN_PCT;

  if (
    verdict.verdict === "competitive" &&
    verdict.benchmark !== null &&
    strengthPasses &&
    criticalPasses &&
    landedPasses &&
    marginPasses
  ) {
    // All four exceptional-sourcing conditions satisfied.
    return {
      recommendation: "buying_opportunity",
      label: DECISION_LABEL.buying_opportunity,
      reason: `Exceptional sourcing · landed £${(inputs.landedCostPence / 100).toFixed(2)} is ${(landedBelowPct as number).toFixed(
        1,
      )} % below ${verdict.benchmark.heading} · margin ${(grossMarginPct as number).toFixed(
        2,
      )} % · exact-match evidence ${bestStrength}/5 · all commercial gates clear.`,
      verdict,
      grossMarginPct,
    };
  }

  // COMPETITIVE_READY_FOR_REVIEW · the default happy-path outcome for a
  // product that passes every commercial gate. Positive tone · admin
  // reviews and approves publication. When the product is commercially
  // viable but DOES NOT reach the exceptional-sourcing threshold, the
  // reason names which specific exceptional-sourcing condition was not
  // met · this is informational, not a rejection.
  let competitiveReason: string;
  if (verdict.verdict !== "competitive" || verdict.benchmark === null) {
    competitiveReason =
      "Commercially viable · pricing within review band · all gates clear · admin review.";
  } else {
    const missing: string[] = [];
    if (!landedPasses && landedBelowPct !== null) {
      missing.push(
        `landed is ${landedBelowPct.toFixed(1)} % below benchmark (exceptional floor ${BUYING_OPPORTUNITY_LANDED_BELOW_BENCHMARK_PCT} %)`,
      );
    }
    if (!marginPasses && grossMarginPct !== null) {
      missing.push(
        `margin ${grossMarginPct.toFixed(2)} % (exceptional floor ${BUYING_OPPORTUNITY_MIN_MARGIN_PCT} %)`,
      );
    }
    if (!strengthPasses) {
      missing.push(
        `exact-match evidence ${bestStrength}/5 (exceptional floor ${BUYING_OPPORTUNITY_MIN_BENCHMARK_STRENGTH}/5)`,
      );
    }
    if (!criticalPasses) {
      missing.push(
        "critical attributes not fully recorded (brand/model · dimensions · pack quantity)",
      );
    }
    competitiveReason =
      missing.length === 0
        ? "Commercially viable · margin sustainable · all commercial gates clear · admin review."
        : `Commercially viable · all commercial gates clear · below exceptional-sourcing threshold (${missing.join("; ")}) · admin review.`;
  }

  return {
    recommendation: "competitive_ready_for_review",
    label: DECISION_LABEL.competitive_ready_for_review,
    reason: competitiveReason,
    verdict,
    grossMarginPct,
  };
}

/** Taxonomy helper for the UI · which colour ribbon matches which
 *  recommendation. Pure data · no side effects. */
export function decisionColourTone(
  rec: DecisionRecommendation,
): "positive" | "neutral" | "caution" | "warning" | "unknown" {
  switch (rec) {
    case "buying_opportunity":
      return "positive";
    case "competitive_ready_for_review":
      return "neutral";
    case "good_supplier_sample_required":
      return "neutral";
    case "quality_check_required":
      return "caution";
    case "price_too_high":
      return "warning";
    case "research_incomplete":
      return "unknown";
  }
}

/** Public type re-export to simplify UI imports. */
export type { PricingVerdict };
