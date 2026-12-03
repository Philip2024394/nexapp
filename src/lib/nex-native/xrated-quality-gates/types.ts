// src/lib/nex-native/xrated-quality-gates/types.ts
//
// Owner directive 2026-12-02 Cycle 2 · machine-readable per-category
// quality gates for X-Rated candidates. Pure types only. Companions:
//   · rules.ts     · the per-category rule table
//   · assess.ts    · the pure assessor over a product spec blob
//
// Design:
//   · A quality gate is a declarative rule set for a trade category.
//     Each rule declares either a mandatory spec field, a required
//     compliance marker, a required physical sample check, or a brand /
//     trademark screen. Rules are deterministic over the `spec` JSONB
//     of `nex_product` so the HQ UI can show PASS / MISSING / REVIEW
//     deterministically for every candidate.
//   · Human-verifiable checks (physical sample, brand/TM) cannot be
//     auto-asserted; the assessor records them as REQUIRES_REVIEW
//     until an HQ admin explicitly flips the evidence boolean. This
//     is intentional — a mechanical gate must not quietly mark
//     "physical hardness test" as PASS because a field was populated.
//   · "Missing information that prevents approval" is first-class:
//     every rule carries `blocksApproval` so the register can report
//     exactly why a candidate cannot reach QUALITY APPROVED.

export type XratedCategoryKey =
  | "tool_belts_holders"
  | "gloves_ppe"
  | "hand_tools_blades"
  | "workwear_clothing"
  | "tool_storage_accessories"
  | "electrical_plumbing"
  | "construction_workshop";

export type RuleKind =
  | "mandatory_spec" // spec[field] must be non-empty
  | "numeric_range" // spec[field] must be a number in [min, max]
  | "one_of" // spec[field] must be one of the allowed values
  | "compliance_marker" // spec[field] must be an explicit "yes / not applicable" boolean
  | "physical_check" // human verification required · auto-asserted REQUIRES_REVIEW
  | "brand_tm_check"; // trademark / brand screen · REQUIRES_REVIEW

export interface QualityRule {
  readonly id: string;
  readonly kind: RuleKind;
  /** spec key to read. For physical / brand checks, the key is the
   *  evidence boolean the admin flips when the check passes. */
  readonly specField: string;
  readonly humanLabel: string;
  /** If true, a missing / failing result prevents QUALITY APPROVED. */
  readonly blocksApproval: boolean;
  /** For numeric_range rules only. */
  readonly min?: number;
  readonly max?: number;
  /** For one_of rules only. */
  readonly allowed?: readonly string[];
}

export interface CategoryQualityGate {
  readonly category: XratedCategoryKey;
  readonly displayName: string;
  readonly rules: readonly QualityRule[];
}

export type RuleOutcome =
  | { readonly status: "pass"; readonly ruleId: string }
  | { readonly status: "missing"; readonly ruleId: string; readonly reason: string }
  | { readonly status: "invalid"; readonly ruleId: string; readonly reason: string }
  | { readonly status: "requires_review"; readonly ruleId: string; readonly reason: string };

export interface CategoryAssessment {
  readonly category: XratedCategoryKey;
  readonly outcomes: readonly RuleOutcome[];
  /** True iff every blocking rule has status=pass. Human-review rules
   *  (physical_check, brand_tm_check) are NOT counted as pass until the
   *  evidence boolean is explicitly flipped. */
  readonly readyForQualityApproved: boolean;
  /** Rule IDs preventing approval — surfaced in the register. */
  readonly blockingRuleIds: readonly string[];
}
