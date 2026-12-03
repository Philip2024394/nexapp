// src/lib/nex-native/hq-shop/readiness.ts
//
// Owner-sealed 2026-12-03 · X-Rated product-loading system readiness
// gate. Pure function. No I/O. No imports from runtime-only code.
//
// Shared by:
//   · M1  HQ readiness register (lists all ~43 products with blockers)
//   · M6  "Activate Live" button (disabled until status === READY)
//   · M2  research→DB writer (post-write re-check)
//
// A product is READY when ALL of:
//   1. Industry Relevance status is QUALIFIED
//   2. An approved unit cost resolves (new slot OR legacy __landed_cost)
//   3. Supplier evidence status is VERIFIED
//   4. A main image URL is present
//   5. A non-empty description is present
//   6. A SKU is present
//   7. Weight is resolved — either a positive value OR an explicit
//      zero per owner rule 2026-12-03 ("if kg or gram not available
//      leave zero"). An absent `spec.weight` means "not yet decided"
//      and blocks readiness.
//
// Score = round(100 × (passedChecks / 7)). Always 0–100 integer.
// status === "READY" iff blockers.length === 0.
//
// This function MUST NOT read the live DB, the supplier manifest, or
// any network resource. Callers compute `supplierEvidenceStatus`
// (server-side) and pass it in.

import {
  INDUSTRY_RELEVANCE_SPEC_KEY,
  INDUSTRY_RELEVANCE_STATUS,
  type IndustryRelevanceBlob,
  type IndustryRelevanceStatus,
} from "../industry-relevance/types";
import { getApprovedUnitCostPence } from "../approved-cost/get";
import type { NexProductRow, NexProductSpec } from "../types";
import type { SupplierEvidenceStatus } from "./supplier-source-service";

export const ALL_READINESS_BLOCKER_KEYS = [
  "INDUSTRY_RELEVANCE_NOT_QUALIFIED",
  "APPROVED_COST_MISSING",
  "SUPPLIER_EVIDENCE_NOT_VERIFIED",
  "MAIN_IMAGE_MISSING",
  "DESCRIPTION_MISSING",
  "SKU_MISSING",
  "WEIGHT_UNDECIDED",
] as const;
export type ReadinessBlockerKey = (typeof ALL_READINESS_BLOCKER_KEYS)[number];

export interface ReadinessBlocker {
  readonly key: ReadinessBlockerKey;
  readonly label: string;
  readonly detail: string | null;
}

export type ReadinessStatus = "READY" | "BLOCKED";

export interface ReadinessChecks {
  readonly industryRelevance: boolean;
  readonly approvedCost: boolean;
  readonly supplierEvidence: boolean;
  readonly mainImage: boolean;
  readonly description: boolean;
  readonly sku: boolean;
  readonly weight: boolean;
}

export interface ReadinessResult {
  readonly status: ReadinessStatus;
  readonly score: number;
  readonly checks: ReadinessChecks;
  readonly blockers: readonly ReadinessBlocker[];
}

/**
 * Subset of a NexProductRow the readiness check actually needs. Spec
 * is widened from the closed NexProductSpec shape to a loose record
 * because the HQ-only admin slots (__industry_relevance,
 * __approved_cost, __landed_cost, etc.) are NOT declared on
 * NexProductSpec — every reader in this module defensively parses
 * the slot from an unknown-shape blob, so the loose type matches
 * the actual runtime contract.
 */
export interface ReadinessProductInput {
  readonly id: NexProductRow["id"];
  readonly name: NexProductRow["name"];
  readonly description: NexProductRow["description"];
  readonly sku: NexProductRow["sku"];
  readonly image_url: NexProductRow["image_url"];
  readonly spec:
    | NexProductSpec
    | Record<string, unknown>
    | null
    | undefined;
}

export interface ReadinessInput {
  readonly product: ReadinessProductInput;
  /** Result of the server-only supplier-source-service lookup. Null
   *  means "lookup not attempted" and is treated as not-verified. */
  readonly supplierEvidenceStatus: SupplierEvidenceStatus | null;
}

function readIndustryRelevanceStatus(
  spec: NexProductSpec | null | undefined,
): IndustryRelevanceStatus | null {
  if (!spec || typeof spec !== "object") return null;
  const blob = (spec as Record<string, unknown>)[INDUSTRY_RELEVANCE_SPEC_KEY];
  if (!blob || typeof blob !== "object") return null;
  const status = (blob as IndustryRelevanceBlob).status;
  if (
    status === INDUSTRY_RELEVANCE_STATUS.QUALIFIED ||
    status === INDUSTRY_RELEVANCE_STATUS.PENDING ||
    status === INDUSTRY_RELEVANCE_STATUS.UNVERIFIED ||
    status === INDUSTRY_RELEVANCE_STATUS.REJECTED
  ) {
    return status;
  }
  return null;
}

/**
 * Weight is "resolved" when `spec.weight.value` is either a positive
 * finite number OR an explicit zero per owner rule 2026-12-03. An
 * absent `spec.weight` object OR a weight with undefined `value` is
 * "undecided" and blocks readiness.
 *
 * Returns `null` for "undecided", `"positive"` for a real weight,
 * `"explicit-zero"` for the owner's "not available" sentinel.
 */
export function classifyWeightState(
  spec: NexProductSpec | null | undefined,
): "undecided" | "positive" | "explicit-zero" {
  if (!spec || typeof spec !== "object") return "undecided";
  const weight = spec.weight;
  if (!weight || typeof weight !== "object") return "undecided";
  const value = weight.value;
  if (typeof value !== "number" || !Number.isFinite(value)) return "undecided";
  if (value === 0) return "explicit-zero";
  if (value > 0) return "positive";
  return "undecided"; // negative = defensive fallthrough
}

function isNonEmptyString(s: string | null | undefined): s is string {
  return typeof s === "string" && s.trim().length > 0;
}

export function computeProductReadiness(
  input: ReadinessInput,
): ReadinessResult {
  const { product, supplierEvidenceStatus } = input;
  const blockers: ReadinessBlocker[] = [];

  // 1. Industry Relevance
  const ir = readIndustryRelevanceStatus(product.spec);
  const industryRelevance = ir === INDUSTRY_RELEVANCE_STATUS.QUALIFIED;
  if (!industryRelevance) {
    blockers.push({
      key: "INDUSTRY_RELEVANCE_NOT_QUALIFIED",
      label: "Industry Relevance not QUALIFIED",
      detail: ir === null ? "No assessment recorded" : `Status: ${ir}`,
    });
  }

  // 2. Approved unit cost
  const approvedCostPence = getApprovedUnitCostPence(
    product.spec as unknown as Record<string, unknown>,
  );
  const approvedCost = approvedCostPence !== null;
  if (!approvedCost) {
    blockers.push({
      key: "APPROVED_COST_MISSING",
      label: "Approved unit cost missing",
      detail: "Add a supplier buy price (new slot or legacy landed-cost)",
    });
  }

  // 3. Supplier evidence
  const supplierEvidence = supplierEvidenceStatus === "VERIFIED";
  if (!supplierEvidence) {
    blockers.push({
      key: "SUPPLIER_EVIDENCE_NOT_VERIFIED",
      label: "Supplier evidence not VERIFIED",
      detail: supplierEvidenceStatus
        ? `Status: ${supplierEvidenceStatus}`
        : "Lookup not available",
    });
  }

  // 4. Main image
  const mainImage = isNonEmptyString(product.image_url);
  if (!mainImage) {
    blockers.push({
      key: "MAIN_IMAGE_MISSING",
      label: "Main image missing",
      detail: null,
    });
  }

  // 5. Description
  const description = isNonEmptyString(product.description);
  if (!description) {
    blockers.push({
      key: "DESCRIPTION_MISSING",
      label: "Description missing",
      detail: null,
    });
  }

  // 6. SKU
  const sku = isNonEmptyString(product.sku);
  if (!sku) {
    blockers.push({
      key: "SKU_MISSING",
      label: "SKU missing",
      detail: null,
    });
  }

  // 7. Weight state — positive OR explicit-zero both count as resolved.
  const weightState = classifyWeightState(product.spec);
  const weight = weightState !== "undecided";
  if (!weight) {
    blockers.push({
      key: "WEIGHT_UNDECIDED",
      label: "Weight undecided",
      detail: "Set spec.weight.value (use 0 if the figure is unavailable)",
    });
  }

  const checks: ReadinessChecks = {
    industryRelevance,
    approvedCost,
    supplierEvidence,
    mainImage,
    description,
    sku,
    weight,
  };

  const passed =
    (industryRelevance ? 1 : 0) +
    (approvedCost ? 1 : 0) +
    (supplierEvidence ? 1 : 0) +
    (mainImage ? 1 : 0) +
    (description ? 1 : 0) +
    (sku ? 1 : 0) +
    (weight ? 1 : 0);

  const score = Math.round((passed / 7) * 100);

  return {
    status: blockers.length === 0 ? "READY" : "BLOCKED",
    score,
    checks,
    blockers,
  };
}

/**
 * Convenience predicate for call sites that only need a boolean gate.
 * NEVER substitute for the full readiness result on the HQ card — the
 * card shows WHY a product is blocked and that information lives in
 * the blockers array.
 */
export function isProductReady(input: ReadinessInput): boolean {
  return computeProductReadiness(input).status === "READY";
}
