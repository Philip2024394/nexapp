// src/lib/nex-native/landed-cost/types.ts
//
// Owner directive 2026-12-02 rulebook Parts 7 + 8 · HQ-only landed
// cost + 45 % markup recommendation. Pure types · no imports.
//
// Storage shape: nex_product.spec.__landed_cost (JSONB subkey, admin-
// only, stripped at the public boundary by
// `scrubLandedCostFromSpec`).
//
// Design rules (rulebook):
//   · Landed cost is the approved UK unit cost — supplier + freight +
//     duty/VAT + handling + other.
//   · 45 % is a MARKUP on landed cost, NOT a profit margin.
//   · `recommendedPricePence` is a recommendation only. The server
//     action MUST NEVER mutate `nex_product.price_pence`.
//   · When the landed-cost record is incomplete, the UI labels the
//     recommendation `PROVISIONAL`.

export const LANDED_COST_SPEC_KEY = "__landed_cost" as const;
export const DEFAULT_MARKUP_PCT = 45;

export interface LandedCostRecord {
  readonly supplierCostPence: number | null;
  readonly supplierCostIdr: number | null;
  readonly freightPence: number | null;
  readonly dutyVatPence: number | null;
  readonly handlingPence: number | null;
  readonly otherPence: number | null;
  readonly landedUnitCostPence: number | null;
  readonly markupPct: number;
  readonly recommendedPricePence: number | null;
  readonly actualPricePenceAtRecord: number | null;
  readonly isProvisional: boolean;
  readonly notes: string | null;
  readonly updatedAt: string | null;
  readonly updatedByAccountId: string | null;
}

export interface LandedCostBlob {
  readonly supplier_cost_pence?: number;
  readonly supplier_cost_idr?: number;
  readonly freight_pence?: number;
  readonly duty_vat_pence?: number;
  readonly handling_pence?: number;
  readonly other_pence?: number;
  readonly landed_unit_cost_pence?: number;
  readonly markup_pct?: number;
  readonly recommended_price_pence?: number;
  readonly actual_price_pence_at_record?: number;
  readonly is_provisional?: boolean;
  readonly notes?: string;
  readonly updated_at?: string;
  readonly updated_by_account_id?: string;
}

export const EMPTY_LANDED_COST: LandedCostRecord = {
  supplierCostPence: null,
  supplierCostIdr: null,
  freightPence: null,
  dutyVatPence: null,
  handlingPence: null,
  otherPence: null,
  landedUnitCostPence: null,
  markupPct: DEFAULT_MARKUP_PCT,
  recommendedPricePence: null,
  actualPricePenceAtRecord: null,
  isProvisional: true,
  notes: null,
  updatedAt: null,
  updatedByAccountId: null,
};
