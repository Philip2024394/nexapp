"use server";

// src/app/nex-native/hq/_actions/move-product-section.ts
//
// Owner directive 2026-12-02 Cycle 6+ · Phase E · HQ-admin server
// action to move a product between categories (nex_product_section)
// without losing its:
//
//   · Database id            — PK is never changed; this is an UPDATE
//                              on nex_product, never an INSERT.
//   · Competitor research    — spec.__competitor_research is preserved.
//   · Bulk pricing intel     — spec.__bulk_pricing_intel is preserved.
//   · Landed cost            — spec.__landed_cost is preserved.
//   · Supplier research ref  — supplier_evidence_ref is preserved.
//   · Price                  — nex_product.price_pence is NEVER touched.
//   · Status / approval      — status, approval columns are NEVER touched.
//   · Stock / published_at   — likewise untouched.
//
// Hard rule (owner Req 3 · price protection):
//   The UPDATE payload contains EXACTLY one key · `section_id`. Every
//   other product column, including the JSONB `spec` blob, is left as-is.
//
// Gates (identical pattern to upsert-landed-cost / set-xrated-category):
//   1. Authenticated session (dev-override aware)
//   2. HQ admin role · fails closed
//   3. UUID shape check on productId + toSectionId (null = unassign)
//   4. Target section must belong to the SAME business as the product
//      (prevents a category move from leaking a product into another
//       shop · we never accept a cross-business move).

import { revalidatePath } from "next/cache";
import { resolveSessionWithDevOverride } from "@/lib/nex-native/app/dev-impersonation";
import { requireHqAdmin } from "@/lib/nex-native/hq-authorization";
import { nexSupabaseAdmin } from "@/lib/nex-native/supabase-admin";

const UUID_SHAPE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface MoveProductSectionInput {
  readonly productId: string;
  /** Target nex_product_section id, or null to unassign the product
   *  (leaves it visible in HQ but not in any customer-facing section). */
  readonly toSectionId: string | null;
  readonly revalidatePath?: string;
}

export type MoveProductSectionResult =
  | { readonly ok: true }
  | { readonly ok: false; readonly error: string };

export async function moveProductSectionAction(
  input: MoveProductSectionInput,
): Promise<MoveProductSectionResult> {
  // Gate 1 · session
  const session = await resolveSessionWithDevOverride();
  if (!session) return { ok: false, error: "not-authenticated" };

  // Gate 2 · HQ admin · fails closed
  try {
    await requireHqAdmin(session.account.id);
  } catch {
    return { ok: false, error: "not-authorised" };
  }

  // Gate 3 · input shape
  if (!input || typeof input !== "object") {
    return { ok: false, error: "invalid-input" };
  }
  if (!UUID_SHAPE.test(input.productId)) {
    return { ok: false, error: "invalid-product-id" };
  }
  if (input.toSectionId !== null && !UUID_SHAPE.test(input.toSectionId)) {
    return { ok: false, error: "invalid-section-id" };
  }

  // Gate 4 · product exists · same-business check
  const { data: product, error: readProductErr } = await nexSupabaseAdmin
    .from("nex_product")
    .select("id, business_id")
    .eq("id", input.productId)
    .maybeSingle();
  if (readProductErr || !product) {
    return { ok: false, error: "product-not-found" };
  }

  if (input.toSectionId !== null) {
    const { data: section, error: readSectionErr } = await nexSupabaseAdmin
      .from("nex_product_section")
      .select("id, business_id")
      .eq("id", input.toSectionId)
      .maybeSingle();
    if (readSectionErr || !section) {
      return { ok: false, error: "section-not-found" };
    }
    if (
      (section as { business_id: string }).business_id !==
      (product as { business_id: string }).business_id
    ) {
      // Owner rule · a category move must never leak a product into a
      // different shop. Reject explicitly rather than silently refusing.
      return { ok: false, error: "section-business-mismatch" };
    }
  }

  // UPDATE payload contains EXACTLY one key · section_id. price_pence,
  // status, spec and every other column are deliberately omitted so the
  // Req 3 price-protection invariant holds for this action too.
  const { error: writeErr } = await nexSupabaseAdmin
    .from("nex_product")
    .update({ section_id: input.toSectionId })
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
