"use server";

// src/app/nex-native/hq/_actions/set-xrated-category.ts
//
// Owner directive 2026-12-02 Cycle 3 · HQ-admin server action to set
// (or clear) the X-Rated category key on a product. Writes only to
// `spec.__xrated_category` — never touches `price_pence`, status,
// stock, or any customer-facing field.
//
// Gates:
//   1. Authenticated session (dev-override aware)
//   2. HQ admin role · fails closed · identical pattern to
//      upsert-landed-cost / upsert-competitor-research
//   3. UUID shape check
//   4. Category key must be one of the sealed enum members OR null
//      to clear the tag.
//
// Owner directive: setting a category tag DOES NOT mark a product
// QUALITY APPROVED. The action only records which rule table applies.
// Formal approval remains a separate owner-gated decision.

import { revalidatePath } from "next/cache";
import { resolveSessionWithDevOverride } from "@/lib/nex-native/app/dev-impersonation";
import { requireHqAdmin } from "@/lib/nex-native/hq-authorization";
import { nexSupabaseAdmin } from "@/lib/nex-native/supabase-admin";
import {
  XRATED_CATEGORY_SPEC_KEY,
} from "@/lib/nex-native/xrated-quality-gates/product-category";
import { ALL_CATEGORY_KEYS } from "@/lib/nex-native/xrated-quality-gates/rules";
import type { XratedCategoryKey } from "@/lib/nex-native/xrated-quality-gates/types";

const UUID_SHAPE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface SetXratedCategoryInput {
  readonly productId: string;
  /** One of the sealed enum values, or null to clear. */
  readonly category: XratedCategoryKey | null;
  readonly revalidatePath?: string;
}

export type SetXratedCategoryResult =
  | { readonly ok: true }
  | { readonly ok: false; readonly error: string };

function isKnownCategory(raw: unknown): raw is XratedCategoryKey {
  return typeof raw === "string" && (ALL_CATEGORY_KEYS as readonly string[]).includes(raw);
}

export async function setXratedCategoryAction(
  input: SetXratedCategoryInput,
): Promise<SetXratedCategoryResult> {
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

  // Gate 4 · category enum or null
  const nextCategory: XratedCategoryKey | null =
    input.category === null
      ? null
      : isKnownCategory(input.category)
        ? input.category
        : undefined as unknown as never;
  if (input.category !== null && !isKnownCategory(input.category)) {
    return { ok: false, error: "invalid-category" };
  }

  // Read existing spec · preserve ALL unrelated subkeys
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

  if (nextCategory === null) {
    // Clear · remove the key so the parser returns null
    delete currentSpec[XRATED_CATEGORY_SPEC_KEY];
  } else {
    currentSpec[XRATED_CATEGORY_SPEC_KEY] = nextCategory;
  }

  // Belt-and-braces: UPDATE touches `spec` only. `price_pence` is
  // deliberately left out of the update payload.
  const { error: writeErr } = await nexSupabaseAdmin
    .from("nex_product")
    .update({ spec: currentSpec })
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
