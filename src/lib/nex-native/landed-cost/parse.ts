// src/lib/nex-native/landed-cost/parse.ts
//
// Parse + scrub helpers for the admin-only landed-cost blob stored at
// `nex_product.spec.__landed_cost`. Companion to competitor-research
// parse.ts — same defensive narrowing pattern.

import {
  DEFAULT_MARKUP_PCT,
  EMPTY_LANDED_COST,
  LANDED_COST_SPEC_KEY,
  type LandedCostRecord,
} from "./types";
import { computeLandedAndRecommended } from "./markup";

function narrowString(raw: unknown, max = 2048): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (trimmed.length === 0 || trimmed.length > max) return null;
  return trimmed;
}

function narrowNonNegativeInt(raw: unknown, max = 1_000_000_00): number | null {
  if (typeof raw !== "number" || !Number.isFinite(raw)) return null;
  if (raw < 0 || raw > max) return null;
  return Math.round(raw);
}

function narrowIdr(raw: unknown): number | null {
  // IDR values can run to the tens of millions for a single landed unit
  // (e.g. a tool belt at 300 000 IDR). Cap at ten billion to keep the
  // field defensive without rejecting realistic numbers.
  return narrowNonNegativeInt(raw, 10_000_000_000);
}

function narrowMarkupPct(raw: unknown): number {
  if (typeof raw !== "number" || !Number.isFinite(raw)) return DEFAULT_MARKUP_PCT;
  if (raw < 0 || raw > 10_000) return DEFAULT_MARKUP_PCT;
  // Round to 1 decimal for display stability.
  return Math.round(raw * 10) / 10;
}

function narrowBool(raw: unknown, fallback: boolean): boolean {
  return typeof raw === "boolean" ? raw : fallback;
}

/**
 * Parse a raw spec object into a safe `LandedCostRecord`. Returns
 * `EMPTY_LANDED_COST` for any invalid input.
 */
export function parseLandedCost(spec: unknown): LandedCostRecord {
  if (spec === null || typeof spec !== "object") return EMPTY_LANDED_COST;
  const specObj = spec as Record<string, unknown>;
  const blob = specObj[LANDED_COST_SPEC_KEY];
  if (blob === null || typeof blob !== "object") return EMPTY_LANDED_COST;
  const b = blob as Record<string, unknown>;

  const supplierCostPence = narrowNonNegativeInt(b.supplier_cost_pence);
  const freightPence = narrowNonNegativeInt(b.freight_pence);
  const dutyVatPence = narrowNonNegativeInt(b.duty_vat_pence);
  const handlingPence = narrowNonNegativeInt(b.handling_pence);
  const otherPence = narrowNonNegativeInt(b.other_pence);
  const markupPct = narrowMarkupPct(b.markup_pct);

  // Recompute landed + recommended from the recorded parts rather than
  // trusting the stored totals — the pure calc is cheap and the stored
  // value could be stale if the admin updated one component only.
  const { landedUnitCostPence, recommendedPricePence, isProvisional } =
    computeLandedAndRecommended(
      { supplierCostPence, freightPence, dutyVatPence, handlingPence, otherPence },
      markupPct,
    );

  return {
    supplierCostPence,
    supplierCostIdr: narrowIdr(b.supplier_cost_idr),
    freightPence,
    dutyVatPence,
    handlingPence,
    otherPence,
    landedUnitCostPence,
    markupPct,
    recommendedPricePence,
    actualPricePenceAtRecord: narrowNonNegativeInt(b.actual_price_pence_at_record),
    isProvisional: isProvisional || narrowBool(b.is_provisional, true),
    notes: narrowString(b.notes, 2048),
    updatedAt: narrowString(b.updated_at, 64),
    updatedByAccountId: narrowString(b.updated_by_account_id, 64),
  };
}

/**
 * True when any landed-cost field has recorded data. Used to drive
 * the "LANDED COST · PROVISIONAL" chip vs "LANDED COST · PENDING".
 */
export function hasLandedCostData(record: LandedCostRecord): boolean {
  return (
    record.supplierCostPence !== null ||
    record.supplierCostIdr !== null ||
    record.freightPence !== null ||
    record.dutyVatPence !== null ||
    record.handlingPence !== null ||
    record.otherPence !== null ||
    record.notes !== null
  );
}

/**
 * Strip the admin-only landed-cost subkey before a spec object
 * crosses to a public surface. Narrow — only removes `__landed_cost`.
 */
export function scrubLandedCostFromSpec(
  spec: Record<string, unknown> | null | undefined,
): Record<string, unknown> | null {
  if (spec === null || spec === undefined) return null;
  if (typeof spec !== "object") return null;
  if (!(LANDED_COST_SPEC_KEY in spec)) return spec;
  const clone: Record<string, unknown> = {};
  for (const key of Object.keys(spec)) {
    if (key === LANDED_COST_SPEC_KEY) continue;
    clone[key] = spec[key];
  }
  return clone;
}
