"use server";

// src/app/nex-native/hq/shops/[businessSlug]/_edit-product-fetch-action.ts
//
// HQ admin slide-out drawer · server action. Returns the initial payload
// EditProductFormClient needs for a given product id, without routing
// away from the HQ page. HQ-gated by `requireHqAdmin` — matches the
// gate the parent HQ shops page uses, so an admin who can view the page
// can always load the drawer.
//
// Earlier revision used `isAdminSession` (email allow-list) which is a
// SEPARATE check from `requireHqAdmin` (hq_role column) — the mismatch
// caused admins authorised for HQ to get `not-admin` errors in the
// drawer. 2026-12-02 fix.
//
// Save-side authorisation is handled by the existing updateProductAction
// (which honours HQ admin bypass since 2026-12-02); this action only
// loads data.

import { resolveSessionWithDevOverride } from "@/lib/nex-native/app/dev-impersonation";
import { requireHqAdmin } from "@/lib/nex-native/hq-authorization";
import {
  loadEditProductInitial,
  type EditProductInitialPayload,
} from "@/lib/nex-native/hq-shop/edit-product-initial";
import { getPerProductInterestSummaryForHqAdmin } from "@/lib/nex-native/seller-insights/seller-insight-service";
import type { PerProductInterestSummary } from "@/lib/nex-native/seller-insights/seller-insight-types";

export type FetchEditProductInitialResult =
  | {
      readonly ok: true;
      readonly payload: EditProductInitialPayload;
      /**
       * Interest stats for the HQ admin drawer (views, taps, saves,
       * enquiries, completed orders). Null when the authoritative
       * aggregator refused · the drawer still renders. Buyer
       * identities are NOT included · counts only.
       */
      readonly stats: PerProductInterestSummary | null;
    }
  | {
      readonly ok: false;
      readonly code:
        | "not-signed-in"
        | "not-admin"
        | "not-found"
        | "no-spec";
    };

export async function fetchEditProductInitialAction(
  productId: string,
): Promise<FetchEditProductInitialResult> {
  const session = await resolveSessionWithDevOverride();
  if (!session) return { ok: false, code: "not-signed-in" };

  const authorised = await requireHqAdmin(session.account.id)
    .then(() => true)
    .catch(() => false);
  if (!authorised) return { ok: false, code: "not-admin" };

  const result = await loadEditProductInitial(productId);
  if (!result.ok) return { ok: false, code: result.code };

  // Caller is HQ-admin pre-gated, so the admin-variant stats fetch
  // is safe. Fail-open: if stats come back as a denial, we still
  // ship the editor so the admin can save.
  const statsResult = await getPerProductInterestSummaryForHqAdmin({
    productId,
  }).catch(() => null);
  const stats =
    statsResult && statsResult.ok ? statsResult.data : null;

  return { ok: true, payload: result.payload, stats };
}
