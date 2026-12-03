"use server";

// src/app/nex-native/hq/_actions/upsert-landed-cost.ts
//
// Owner directive 2026-12-02 rulebook Parts 7 + 8 · HQ-only landed
// cost + 45 % markup recorder. Writes to the admin-only subkey
// `nex_product.spec.__landed_cost`. NEVER mutates
// `nex_product.price_pence` — the recommendation is advisory only;
// the admin must separately edit the product to change the actual
// selling price.
//
// Gates:
//   1. Authenticated session (dev-override aware)
//   2. HQ admin role · fails closed
//
// The action accepts partial input · missing fields are kept as `null`
// so the admin can save progress without filling every row.

import { revalidatePath } from "next/cache";
import { resolveSessionWithDevOverride } from "@/lib/nex-native/app/dev-impersonation";
import { requireHqAdmin } from "@/lib/nex-native/hq-authorization";
import { nexSupabaseAdmin } from "@/lib/nex-native/supabase-admin";
import { computeLandedAndRecommended } from "@/lib/nex-native/landed-cost/markup";
import {
  DEFAULT_MARKUP_PCT,
  LANDED_COST_SPEC_KEY,
} from "@/lib/nex-native/landed-cost/types";

const UUID_SHAPE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface UpsertLandedCostInput {
  readonly productId: string;
  readonly supplierCostPence: number | null;
  readonly supplierCostIdr: number | null;
  readonly freightPence: number | null;
  readonly dutyVatPence: number | null;
  readonly handlingPence: number | null;
  readonly otherPence: number | null;
  readonly markupPct: number | null;
  readonly notes: string | null;
  readonly revalidatePath?: string;
}

export type UpsertLandedCostResult =
  | { readonly ok: true }
  | { readonly ok: false; readonly error: string };

function clampNonNegativeInt(
  raw: number | null,
  max: number,
): number | null {
  if (raw === null) return null;
  if (typeof raw !== "number" || !Number.isFinite(raw)) return null;
  if (raw < 0 || raw > max) return null;
  return Math.round(raw);
}

function clampMarkupPct(raw: number | null): number {
  if (raw === null) return DEFAULT_MARKUP_PCT;
  if (typeof raw !== "number" || !Number.isFinite(raw)) return DEFAULT_MARKUP_PCT;
  if (raw < 0 || raw > 10_000) return DEFAULT_MARKUP_PCT;
  return Math.round(raw * 10) / 10;
}

function clampNotes(raw: string | null): string | null {
  if (raw === null) return null;
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (trimmed.length === 0) return null;
  if (trimmed.length > 2048) return null;
  return trimmed;
}

export async function upsertLandedCostAction(
  input: UpsertLandedCostInput,
): Promise<UpsertLandedCostResult> {
  const session = await resolveSessionWithDevOverride();
  if (!session) return { ok: false, error: "not-authenticated" };

  try {
    await requireHqAdmin(session.account.id);
  } catch {
    return { ok: false, error: "not-authorised" };
  }

  if (!input || typeof input !== "object") {
    return { ok: false, error: "invalid-input" };
  }
  if (!UUID_SHAPE.test(input.productId)) {
    return { ok: false, error: "invalid-product-id" };
  }

  const supplierCostPence = clampNonNegativeInt(input.supplierCostPence, 1_000_000_00);
  const supplierCostIdr = clampNonNegativeInt(input.supplierCostIdr, 10_000_000_000);
  const freightPence = clampNonNegativeInt(input.freightPence, 1_000_000_00);
  const dutyVatPence = clampNonNegativeInt(input.dutyVatPence, 1_000_000_00);
  const handlingPence = clampNonNegativeInt(input.handlingPence, 1_000_000_00);
  const otherPence = clampNonNegativeInt(input.otherPence, 1_000_000_00);
  const markupPct = clampMarkupPct(input.markupPct);
  const notes = clampNotes(input.notes);

  // Read current spec AND current `price_pence` so we can record what
  // the actual selling price was at the moment this recommendation was
  // computed. We do NOT write to `price_pence` here — that's the
  // rulebook invariant.
  const { data: existing, error: readErr } = await nexSupabaseAdmin
    .from("nex_product")
    .select("spec, price_pence")
    .eq("id", input.productId)
    .maybeSingle();
  if (readErr || !existing) {
    return { ok: false, error: "product-not-found" };
  }

  const currentSpec: Record<string, unknown> =
    existing.spec !== null &&
    typeof existing.spec === "object" &&
    !Array.isArray(existing.spec)
      ? { ...(existing.spec as Record<string, unknown>) }
      : {};

  const actualPricePenceAtRecord =
    typeof existing.price_pence === "number" && Number.isFinite(existing.price_pence)
      ? Math.round(existing.price_pence)
      : null;

  const computed = computeLandedAndRecommended(
    {
      supplierCostPence,
      freightPence,
      dutyVatPence,
      handlingPence,
      otherPence,
    },
    markupPct,
  );

  const newBlob: Record<string, unknown> = {
    supplier_cost_pence: supplierCostPence,
    supplier_cost_idr: supplierCostIdr,
    freight_pence: freightPence,
    duty_vat_pence: dutyVatPence,
    handling_pence: handlingPence,
    other_pence: otherPence,
    landed_unit_cost_pence: computed.landedUnitCostPence,
    markup_pct: markupPct,
    recommended_price_pence: computed.recommendedPricePence,
    actual_price_pence_at_record: actualPricePenceAtRecord,
    is_provisional: computed.isProvisional,
    notes,
    updated_at: new Date().toISOString(),
    updated_by_account_id: session.account.id,
  };

  const nextSpec: Record<string, unknown> = {
    ...currentSpec,
    [LANDED_COST_SPEC_KEY]: newBlob,
  };

  // Belt-and-braces: UPDATE touches `spec` only. `price_pence` is
  // deliberately left out of the update payload so the rulebook
  // invariant ("never overwrite actual selling prices through markup
  // calculations") is enforced at the database boundary.
  const { error: writeErr } = await nexSupabaseAdmin
    .from("nex_product")
    .update({ spec: nextSpec })
    .eq("id", input.productId);
  if (writeErr) {
    return { ok: false, error: "write-failed" };
  }

  if (input.revalidatePath) {
    try {
      revalidatePath(input.revalidatePath);
    } catch {
      // non-fatal
    }
  }

  return { ok: true };
}
