// src/lib/nex-native/xrated-quality-gates/assess.ts
//
// Owner directive 2026-12-02 Cycle 2 · pure assessor.
//
// Assess a product's `spec` JSONB against one of the per-category
// rule tables. Returns a deterministic `CategoryAssessment` the HQ UI
// and the research register use to show PASS / MISSING / INVALID /
// REQUIRES_REVIEW per rule.
//
// Deliberately does NOT:
//   · Mark anything QUALITY APPROVED. That is an owner decision.
//   · Auto-pass human verification rules. `physical_check` and
//     `brand_tm_check` remain REQUIRES_REVIEW until the admin flips
//     the evidence boolean at `spec.__quality_evidence.<field>`.
//   · Reach into admin-only subkeys other than `__quality_evidence`.

import { QUALITY_GATES } from "./rules";
import type {
  CategoryAssessment,
  QualityRule,
  RuleOutcome,
  XratedCategoryKey,
} from "./types";

/**
 * Read a dotted path from a spec object. e.g. "__quality_evidence.foo"
 * resolves to `spec.__quality_evidence.foo`. Returns undefined when any
 * segment is missing. Never throws.
 */
function readPath(
  spec: Record<string, unknown> | null | undefined,
  path: string,
): unknown {
  if (spec === null || spec === undefined) return undefined;
  const segments = path.split(".");
  let cur: unknown = spec;
  for (const seg of segments) {
    if (cur === null || cur === undefined) return undefined;
    if (typeof cur !== "object") return undefined;
    cur = (cur as Record<string, unknown>)[seg];
  }
  return cur;
}

function assessRule(
  spec: Record<string, unknown> | null | undefined,
  rule: QualityRule,
): RuleOutcome {
  const raw = readPath(spec, rule.specField);

  switch (rule.kind) {
    case "mandatory_spec": {
      if (raw === undefined || raw === null) {
        return { status: "missing", ruleId: rule.id, reason: `${rule.humanLabel} is required` };
      }
      if (typeof raw === "string" && raw.trim().length === 0) {
        return { status: "missing", ruleId: rule.id, reason: `${rule.humanLabel} is empty` };
      }
      return { status: "pass", ruleId: rule.id };
    }

    case "numeric_range": {
      if (raw === undefined || raw === null) {
        return rule.blocksApproval
          ? { status: "missing", ruleId: rule.id, reason: `${rule.humanLabel} is required` }
          : { status: "pass", ruleId: rule.id }; // optional + absent = soft pass
      }
      if (typeof raw !== "number" || !Number.isFinite(raw)) {
        return { status: "invalid", ruleId: rule.id, reason: `${rule.humanLabel} must be a finite number` };
      }
      if (rule.min !== undefined && raw < rule.min) {
        return { status: "invalid", ruleId: rule.id, reason: `${rule.humanLabel} below minimum ${rule.min}` };
      }
      if (rule.max !== undefined && raw > rule.max) {
        return { status: "invalid", ruleId: rule.id, reason: `${rule.humanLabel} above maximum ${rule.max}` };
      }
      return { status: "pass", ruleId: rule.id };
    }

    case "one_of": {
      if (raw === undefined || raw === null) {
        return { status: "missing", ruleId: rule.id, reason: `${rule.humanLabel} is required` };
      }
      if (typeof raw !== "string") {
        return { status: "invalid", ruleId: rule.id, reason: `${rule.humanLabel} must be a string` };
      }
      const allowed = rule.allowed ?? [];
      if (!allowed.includes(raw)) {
        return {
          status: "invalid",
          ruleId: rule.id,
          reason: `${rule.humanLabel} must be one of: ${allowed.join(", ")}`,
        };
      }
      return { status: "pass", ruleId: rule.id };
    }

    case "compliance_marker": {
      // Owner rule: NEVER invent certifications. A compliance marker
      // passes only when the admin has explicitly recorded one of:
      //   · a non-empty evidence string (certificate reference / URL)
      //   · the literal "not_applicable" (admin has reasoned why
      //     the standard does not apply · recorded separately in notes)
      if (raw === undefined || raw === null) {
        return { status: "missing", ruleId: rule.id, reason: `${rule.humanLabel} is required` };
      }
      if (typeof raw !== "string") {
        return { status: "invalid", ruleId: rule.id, reason: `${rule.humanLabel} must be a string reference or "not_applicable"` };
      }
      const trimmed = raw.trim();
      if (trimmed.length === 0) {
        return { status: "missing", ruleId: rule.id, reason: `${rule.humanLabel} is empty` };
      }
      return { status: "pass", ruleId: rule.id };
    }

    case "physical_check":
    case "brand_tm_check": {
      // Human review. Only passes when the admin has explicitly flipped
      // the evidence boolean to `true`. Default state (absent / false /
      // non-boolean) stays REQUIRES_REVIEW — the mechanical gate must
      // not quietly report a physical test as PASS.
      if (raw === true) {
        return { status: "pass", ruleId: rule.id };
      }
      return {
        status: "requires_review",
        ruleId: rule.id,
        reason: `${rule.humanLabel} requires explicit HQ admin sign-off`,
      };
    }
  }
}

/**
 * Deterministically assess a product spec against a category's rule
 * table. Call this from the HQ UI and the research-register generator.
 */
export function assessCategory(
  category: XratedCategoryKey,
  spec: Record<string, unknown> | null | undefined,
): CategoryAssessment {
  const gate = QUALITY_GATES[category];
  const outcomes: RuleOutcome[] = gate.rules.map((r) => assessRule(spec, r));
  const blockingRuleIds: string[] = [];
  for (let i = 0; i < gate.rules.length; i += 1) {
    const rule = gate.rules[i];
    const outcome = outcomes[i];
    if (!rule.blocksApproval) continue;
    if (outcome.status !== "pass") blockingRuleIds.push(rule.id);
  }
  return {
    category,
    outcomes,
    readyForQualityApproved: blockingRuleIds.length === 0,
    blockingRuleIds,
  };
}
