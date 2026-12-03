// src/lib/nex-native/approved-cost/types.ts
//
// Owner scope update 2026-12-03: landed cost (freight + duty + VAT +
// handling + other) is NO LONGER REQUIRED for the X-Rated loading
// system. The cost basis for Universal Multi-Buy Pricing is now the
// approved supplier buy price (FX-converted where IDN-sourced). Duty,
// freight, VAT and marketplace fees are explicitly out of scope.
//
// Existing `spec.__landed_cost.landedUnitCostPence` records remain
// valid as a back-compat read source — the accessor in ./get.ts reads
// the new `__approved_cost` slot first and falls back to the legacy
// `__landed_cost` slot. No data migration is performed; legacy records
// continue to work unchanged.
//
// Pure types + constants only · no imports · safe in every runtime.

export const APPROVED_COST_SPEC_KEY = "__approved_cost" as const;

/**
 * Minimal cost-approval record. Replaces the many freight/duty/VAT
 * fields on `LandedCostRecord` with the single value the sealed
 * doctrine actually requires: approvedUnitCostPence.
 *
 * `supplierCostIdr` + FX fields are retained for IDN-sourced lines
 * so the HQ card can display "sourced Rp N @ rate X on YYYY-MM-DD".
 * These are display-only metadata — the authoritative cost basis for
 * multi-buy math is always `approvedUnitCostPence`.
 */
export interface ApprovedCostRecord {
  /** Integer pence, > 0, finite. Null = cost not yet approved. */
  readonly approvedUnitCostPence: number | null;
  /** Supplier cost in IDR (display-only metadata). Null for GBP-sourced. */
  readonly supplierCostIdr: number | null;
  /** FX rate at time of approval (IDR per 1 GBP). Null for GBP-sourced. */
  readonly fxRatePerGbp: number | null;
  /** FX source citation (e.g. "xe.com 2026-12-02"). */
  readonly fxSource: string | null;
  /** ISO timestamp of the FX rate observation. */
  readonly fxRecordedAt: string | null;
  /** ISO timestamp of the cost approval. */
  readonly approvedAt: string | null;
  /** Account id of the HQ admin who approved the cost. */
  readonly approvedByAccountId: string | null;
  /** Optional admin-facing note (≤ 2048 chars). */
  readonly notes: string | null;
}

/** JSONB storage shape · snake_case to match the rest of spec.__*. */
export interface ApprovedCostBlob {
  readonly approved_unit_cost_pence?: number;
  readonly supplier_cost_idr?: number;
  readonly fx_rate_per_gbp?: number;
  readonly fx_source?: string;
  readonly fx_recorded_at?: string;
  readonly approved_at?: string;
  readonly approved_by_account_id?: string;
  readonly notes?: string;
}

export const EMPTY_APPROVED_COST: ApprovedCostRecord = {
  approvedUnitCostPence: null,
  supplierCostIdr: null,
  fxRatePerGbp: null,
  fxSource: null,
  fxRecordedAt: null,
  approvedAt: null,
  approvedByAccountId: null,
  notes: null,
};
