// src/lib/nex-native/approved-cost/get.ts
//
// Owner scope update 2026-12-03 · back-compat reader for the "approved
// unit cost" cost basis used by Universal Multi-Buy Pricing.
//
// Read precedence (strict):
//   1. spec.__approved_cost.approvedUnitCostPence  (new minimal slot)
//   2. spec.__landed_cost.landedUnitCostPence      (legacy slot)
//   3. null                                         (COST_PENDING)
//
// This is a PURE function. No I/O, no imports from runtime-only code,
// safe in every runtime including edge. Callers that feed
// `computeMultiBuyQuote` must pass the result of this function as the
// `approvedUnitCostPence` argument.
//
// Validation rules match `isValidCost` in multi-buy/compute.ts:
//   · number, finite, integer, > 0.
// Any other shape (string, float, 0, negative, Infinity, NaN) is
// treated as "not approved" and returns null without throwing.

import { APPROVED_COST_SPEC_KEY } from "./types";
import type { ApprovedCostBlob } from "./types";
import { LANDED_COST_SPEC_KEY } from "../landed-cost/types";
import type { LandedCostBlob } from "../landed-cost/types";

function isValidIntegerPence(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isFinite(value) &&
    Number.isInteger(value) &&
    value > 0
  );
}

function readApprovedFromNewSlot(
  spec: Record<string, unknown> | null | undefined,
): number | null {
  if (!spec || typeof spec !== "object") return null;
  const blob = spec[APPROVED_COST_SPEC_KEY] as
    | ApprovedCostBlob
    | null
    | undefined;
  if (!blob || typeof blob !== "object") return null;
  const cost = blob.approved_unit_cost_pence;
  return isValidIntegerPence(cost) ? cost : null;
}

function readApprovedFromLegacyLandedSlot(
  spec: Record<string, unknown> | null | undefined,
): number | null {
  if (!spec || typeof spec !== "object") return null;
  const blob = spec[LANDED_COST_SPEC_KEY] as LandedCostBlob | null | undefined;
  if (!blob || typeof blob !== "object") return null;
  const cost = blob.landed_unit_cost_pence;
  return isValidIntegerPence(cost) ? cost : null;
}

/**
 * Return the approved unit cost in pence for a product spec, or null
 * if no valid cost has been approved (new slot or legacy slot). See
 * module docstring for the strict precedence rules.
 */
export function getApprovedUnitCostPence(
  spec: Record<string, unknown> | null | undefined,
): number | null {
  const fromNew = readApprovedFromNewSlot(spec);
  if (fromNew !== null) return fromNew;
  return readApprovedFromLegacyLandedSlot(spec);
}

/**
 * Companion predicate · true iff the product has an approved cost in
 * either slot. Useful for readiness gates.
 */
export function hasApprovedUnitCost(
  spec: Record<string, unknown> | null | undefined,
): boolean {
  return getApprovedUnitCostPence(spec) !== null;
}

/**
 * Source-of-truth indicator. Returns "new" when the approved cost
 * was read from the new slot, "legacy" when from __landed_cost, and
 * "none" when neither slot has a valid value. HQ admin surfaces can
 * render a chip so researchers know which slot a record is using.
 */
export function approvedUnitCostSource(
  spec: Record<string, unknown> | null | undefined,
): "new" | "legacy" | "none" {
  if (readApprovedFromNewSlot(spec) !== null) return "new";
  if (readApprovedFromLegacyLandedSlot(spec) !== null) return "legacy";
  return "none";
}
