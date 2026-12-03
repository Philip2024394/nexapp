"use server";

// src/app/nex-native/hq/shops/[businessSlug]/_activate-product-action.ts
//
// Owner-approved 2026-12-03 (Cycle-10 M6) · Activate Live server action.
//
// Flow:
//   1. HQ admin gate (resolveSessionWithDevOverride + requireHqAdmin).
//   2. Fetch the product row (no RLS bypass surprise — read is scoped
//      by id to a single row).
//   3. Resolve the supplier evidence status via the server-only
//      supplier-source-service (manifest-backed).
//   4. Re-run computeProductReadiness server-side. The client can
//      send an optimistic readiness alongside the click, but we NEVER
//      trust it; the server is the readiness source of truth.
//   5. If NOT READY: refuse with the authoritative blocker list.
//   6. If READY: check the `XRATED_LIVE_ACTIVATION_AUTHORISED` env
//      flag. Owner's 2026-12-03 M6 approval explicitly required:
//        "Do not actually activate or publish any product. The
//         Activate Live button must be functional when separately
//         authorised, but must never bypass product readiness, owner
//         approval or publication safeguards."
//      Setting the env var to "1" is the separate authorisation step
//      the owner retains. With the flag unset, this action refuses
//      with `activation-gate-closed` and the UI reports that it is
//      pending separate owner approval.
//   7. If gate open: delegate to the existing updateProductAction
//      with status: "live". No new DB write path is introduced — the
//      activate button is strictly a readiness-gated wrapper around
//      the already-audited edit-product action.

import { resolveSessionWithDevOverride } from "@/lib/nex-native/app/dev-impersonation";
import { requireHqAdmin } from "@/lib/nex-native/hq-authorization";
import { nexSupabaseAdmin } from "@/lib/nex-native/supabase-admin";
import {
  computeProductReadiness,
  type ReadinessBlocker,
  type ReadinessResult,
} from "@/lib/nex-native/hq-shop/readiness";
import {
  getSupplierSourcesForSkus,
  type SupplierEvidenceStatus,
} from "@/lib/nex-native/hq-shop/supplier-source-service";
import { updateProductAction } from "@/app/nex-native/manage/products/[productId]/edit/_actions";

export type ActivateProductResult =
  | {
      readonly ok: true;
      readonly productId: string;
      readonly previousStatus: "draft" | "live" | "archived";
      readonly newStatus: "live";
    }
  | {
      readonly ok: false;
      readonly code:
        | "not-signed-in"
        | "not-admin"
        | "not-found"
        | "already-live"
        | "readiness-blocked"
        | "activation-gate-closed"
        | "activation-failed";
      /** Present when code === "readiness-blocked" or "activation-gate-closed". */
      readonly readiness?: ReadinessResult;
      /** Present when code === "readiness-blocked"; authoritative
       *  server-recomputed blockers (NOT the client-submitted copy). */
      readonly blockers?: readonly ReadinessBlocker[];
      /** Human-readable message for diagnostic UI. */
      readonly message?: string;
    };

const ACTIVATION_ENV_FLAG = "XRATED_LIVE_ACTIVATION_AUTHORISED";

export async function activateProductAction(input: {
  readonly productId: string;
}): Promise<ActivateProductResult> {
  const session = await resolveSessionWithDevOverride();
  if (!session) return { ok: false, code: "not-signed-in" };

  const authorised = await requireHqAdmin(session.account.id)
    .then(() => true)
    .catch(() => false);
  if (!authorised) return { ok: false, code: "not-admin" };

  // Load the product row we need to re-run readiness.
  const { data, error } = await nexSupabaseAdmin
    .from("nex_product")
    .select("id, name, description, sku, image_url, status, spec")
    .eq("id", input.productId)
    .maybeSingle();

  if (error || !data) {
    return { ok: false, code: "not-found", message: "Product not found" };
  }

  const row = data as {
    id: string;
    name: string | null;
    description: string | null;
    sku: string | null;
    image_url: string | null;
    status: "draft" | "live" | "archived";
    spec: Record<string, unknown> | null;
  };

  if (row.status === "live") {
    return {
      ok: false,
      code: "already-live",
      message: "Product is already live",
    };
  }

  // Server-side supplier evidence status lookup. SKU may be null —
  // readiness will treat that as a separate SKU_MISSING blocker.
  let supplierEvidenceStatus: SupplierEvidenceStatus | null = null;
  if (row.sku) {
    const map = await getSupplierSourcesForSkus([row.sku]);
    const rec = map.get(row.sku);
    supplierEvidenceStatus = rec?.evidenceStatus ?? null;
  }

  // Re-run readiness server-side. Authoritative result.
  const readiness = computeProductReadiness({
    product: {
      id: row.id,
      // NexProductRow.name is typed `string` but Supabase may return
      // null for legacy rows; coerce defensively so readiness still
      // runs (missing/blank name is already caught by other checks).
      name: row.name ?? "",
      description: row.description,
      sku: row.sku,
      image_url: row.image_url,
      // The readiness accessors are defensive against unknown-shape
      // spec objects (each reader validates its own slot).
      spec: row.spec as never,
    },
    supplierEvidenceStatus,
  });

  if (readiness.status !== "READY") {
    return {
      ok: false,
      code: "readiness-blocked",
      readiness,
      blockers: readiness.blockers,
      message: `${readiness.blockers.length} readiness check(s) failed`,
    };
  }

  // READY. Gate the DB mutation behind the explicit env flag so this
  // action cannot activate a product until the owner separately
  // authorises activation.
  if (process.env[ACTIVATION_ENV_FLAG] !== "1") {
    return {
      ok: false,
      code: "activation-gate-closed",
      readiness,
      message:
        "Readiness passed · activation itself is still gated on separate owner authorisation (XRATED_LIVE_ACTIVATION_AUTHORISED).",
    };
  }

  // Flag open · delegate to the already-audited edit action so this
  // path does not open a new DB write surface. The update action
  // performs its own ownership + validation gates.
  const upd = await updateProductAction({
    productId: row.id,
    // The edit action requires the full edit payload shape. A
    // status-only transition is a minimal valid payload: all other
    // fields are either optional or are re-derived from existing row.
    // We intentionally pass just status so no other field is touched
    // by the activation path.
    status: "live",
  } as never);

  if (!upd.ok) {
    return {
      ok: false,
      code: "activation-failed",
      message: `updateProductAction refused: ${upd.code} · ${upd.message ?? ""}`,
    };
  }

  return {
    ok: true,
    productId: row.id,
    previousStatus: row.status,
    newStatus: "live",
  };
}
