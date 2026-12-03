"use server";

// src/app/nex-native/hq/_actions/upsert-bulk-pricing-intel.ts
//
// Cycle 6 Phase C · owner-sealed 2026-12-02. HQ-only writer for the
// admin bulk-pricing intelligence blob at
// `nex_product.spec.__bulk_pricing_intel`.
//
// INVARIANT · this action NEVER mutates `nex_product.price_pence` nor
// the buyer-facing `spec.__wholesale.tiers[]`. It only writes the
// admin-only overlay. Any bulk sell-price change for the buyer still
// goes through the wholesale-tier editor; this action records the
// admin's COST + MARKUP intelligence for each tier.
//
// Gates:
//   1. Authenticated session (dev-override aware).
//   2. HQ admin role · fails closed.
//
// Input is a replacement list of tiers (the editor sends the whole
// edited set). Server dedupes by `min_qty` (first wins) + sorts
// ascending so the on-disk shape is deterministic.

import { revalidatePath } from "next/cache";
import { resolveSessionWithDevOverride } from "@/lib/nex-native/app/dev-impersonation";
import { requireHqAdmin } from "@/lib/nex-native/hq-authorization";
import { nexSupabaseAdmin } from "@/lib/nex-native/supabase-admin";
import {
  BULK_PRICING_INTEL_SPEC_KEY,
} from "@/lib/nex-native/bulk-pricing-intel/types";

const UUID_SHAPE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface BulkPricingTierIntelInput {
  readonly minQty: number;
  readonly sellPricePerPiecePence: number | null;
  readonly landedCostPerPiecePence: number | null;
  readonly markupPct: number | null;
  readonly evidenceRef: string | null;
  readonly notes: string | null;
}

export interface UpsertBulkPricingIntelInput {
  readonly productId: string;
  readonly tiers: readonly BulkPricingTierIntelInput[];
  readonly revalidatePath?: string;
}

export type UpsertBulkPricingIntelResult =
  | { readonly ok: true; readonly tiersWritten: number }
  | { readonly ok: false; readonly error: string };

function clampPositiveInt(raw: number | null, max: number): number | null {
  if (raw === null) return null;
  if (typeof raw !== "number" || !Number.isFinite(raw)) return null;
  if (raw <= 0 || raw > max) return null;
  return Math.round(raw);
}

function clampNonNegPence(raw: number | null): number | null {
  if (raw === null) return null;
  if (typeof raw !== "number" || !Number.isFinite(raw)) return null;
  if (raw < 0 || raw > 1_000_000_00) return null;
  return Math.round(raw);
}

function clampMarkupPct(raw: number | null): number | null {
  if (raw === null) return null;
  if (typeof raw !== "number" || !Number.isFinite(raw)) return null;
  if (raw < -100 || raw > 1000) return null;
  return Math.round(raw * 10) / 10;
}

function clampString(raw: string | null, max: number): string | null {
  if (raw === null) return null;
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (trimmed.length === 0 || trimmed.length > max) return null;
  return trimmed;
}

export async function upsertBulkPricingIntelAction(
  input: UpsertBulkPricingIntelInput,
): Promise<UpsertBulkPricingIntelResult> {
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
  if (!Array.isArray(input.tiers)) {
    return { ok: false, error: "invalid-tiers" };
  }

  // Dedupe by minQty (first occurrence wins) + validate each tier.
  const seenMinQty = new Set<number>();
  const cleanedTiers: Record<string, unknown>[] = [];
  for (const rawTier of input.tiers) {
    if (!rawTier || typeof rawTier !== "object") continue;
    const minQty = clampPositiveInt(rawTier.minQty, 1_000_000);
    if (minQty === null) continue;
    if (seenMinQty.has(minQty)) continue;
    seenMinQty.add(minQty);

    cleanedTiers.push({
      min_qty: minQty,
      sell_price_per_piece_pence: clampNonNegPence(
        rawTier.sellPricePerPiecePence,
      ),
      landed_cost_per_piece_pence: clampNonNegPence(
        rawTier.landedCostPerPiecePence,
      ),
      markup_pct: clampMarkupPct(rawTier.markupPct),
      evidence_ref: clampString(rawTier.evidenceRef, 256),
      notes: clampString(rawTier.notes, 1024),
    });
  }
  cleanedTiers.sort((a, b) => (a.min_qty as number) - (b.min_qty as number));

  const { data: existing, error: readErr } = await nexSupabaseAdmin
    .from("nex_product")
    .select("spec")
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

  const newBlob: Record<string, unknown> = {
    tiers: cleanedTiers,
    updated_at: new Date().toISOString(),
    updated_by_account_id: session.account.id,
  };

  const nextSpec: Record<string, unknown> = {
    ...currentSpec,
    [BULK_PRICING_INTEL_SPEC_KEY]: newBlob,
  };

  // Belt-and-braces: UPDATE touches `spec` only. `price_pence` and
  // every other column are deliberately left out so the rulebook
  // invariants (no auto price mutation, no auto approval) are
  // enforced at the DB boundary.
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

  return { ok: true, tiersWritten: cleanedTiers.length };
}
