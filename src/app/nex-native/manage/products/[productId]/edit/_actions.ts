"use server";

// src/app/nex-native/manage/products/[productId]/edit/_actions.ts
//
// Owner-authorised 2026-10-30 (Product Upload World-Class brief) ·
// shared Edit Product server action. Mirrors createProductAction in
// shape and gates so sellers can revise any product without losing
// data and without creating a duplicate record.
//
// Gates (fail-closed, same order as createProductAction):
//   1 · Session
//   2 · Input validation (defence-in-depth)
//   3 · Product exists
//   4 · Ownership (the owning business belongs to the signed-in account)
//   5 · Category spec gate (dept/cat still registered — refuses writes
//       to categories that have been retired since the product was created)
//   6 · Zod spec validation
//   7 · Zod market validation
//   8 · Merge market into spec.__market
//   9 · updateProductBatch · single atomic UPDATE

import { resolveSessionWithDevOverride } from "@/lib/nex-native/app/dev-impersonation";
import { isAdminSession } from "@/lib/nex-native/app/admin";
import { requireHqAdmin } from "@/lib/nex-native/hq-authorization";
import { listBusinessesByOwner } from "@/lib/nex-native/business-service";
import * as productService from "@/lib/nex-native/product-service";
import {
  resolveCategorySpec,
  isCategorySpecRegistered,
} from "@/lib/nex-native/catalogue/specs";
import {
  MarketSpec,
  mergeMarketIntoSpec,
  type Market,
} from "@/lib/nex-native/catalogue/market-spec";
import {
  DeliverySpec,
  mergeDeliveryIntoSpec,
  type DeliveryT,
} from "@/lib/nex-native/catalogue/delivery-spec";
import {
  IdentitySpec,
  mergeIdentityIntoSpec,
  WHOLESALE_SPEC_KEY,
  type IdentityT,
} from "@/lib/nex-native/catalogue/identity-wholesale-spec";
// W14 (2026-11-18) · wholesale validation widens to the multi-tier shape so
// tiers[], spec-level dispatch range, and branding/custom-spec capability
// flags round-trip through the server action. The legacy single-tier shape
// is still accepted (all extended fields are optional).
import { WholesaleSpecWithTiers } from "@/lib/nex-native/catalogue/wholesale-tiers";
import {
  ReturnsSpec,
  mergeReturnsIntoSpec,
  type ReturnsT,
} from "@/lib/nex-native/catalogue/returns-spec";
import {
  ColorsSpec,
  mergeColorsIntoSpec,
  type ColorsT,
} from "@/lib/nex-native/catalogue/colors-spec";
import {
  CoverVideoSpec,
  mergeCoverVideoIntoSpec,
  type CoverVideoT,
} from "@/lib/nex-native/catalogue/cover-video-spec";
import type { DepartmentId } from "@/lib/nex-native/catalogue/departments";
import type { NexProductStatus, NexProductStockStatus, NexVariantAttribute } from "@/lib/nex-native/types";
import { NEX_VARIANT_ATTRIBUTES, NEX_PRODUCT_STOCK_STATUSES } from "@/lib/nex-native/types";

export interface UpdateProductVariantPayload {
  readonly existingId?: string;
  readonly name: string;
  readonly attribute: string | null;
  readonly price_pence?: number | null;
  readonly stock_status?: string | null;
  readonly position?: number;
}

export type UpdateProductErrorCode =
  | "not-signed-in"
  | "invalid-input"
  | "product-not-found"
  | "business-not-owned"
  | "unknown-category"
  | "spec-invalid"
  | "market-invalid"
  | "delivery-invalid"
  | "identity-invalid"
  | "wholesale-invalid"
  | "returns-invalid"
  | "colors-invalid"
  | "cover-video-invalid"
  | "internal";

export type UpdateProductResult =
  | { ok: true; data: { productId: string; variantWarning?: string } }
  | { ok: false; code: UpdateProductErrorCode; message: string };

export interface UpdateProductInput {
  readonly productId: string;
  readonly departmentId: DepartmentId;
  readonly categoryId: string;
  readonly name: string;
  readonly description?: string | null;
  readonly pricePence: number;
  readonly currency: string;
  readonly imageUrl?: string | null;
  readonly galleryUrls?: readonly string[];
  readonly stockStatus?: NexProductStockStatus;
  /** Owner-authorised 2026-10-31 · free-text dispatch-time string
   *  rendered immediately beneath Stock status in both forms. `null`
   *  explicitly clears the value; `undefined` leaves it unchanged. */
  readonly dispatchTime?: string | null;
  readonly spec: unknown;
  readonly market: unknown;
  readonly delivery?: unknown;
  readonly identity?: unknown;
  readonly wholesale?: unknown;
  readonly returns?: unknown;
  readonly colors?: unknown;
  readonly coverVideo?: unknown;
  readonly status?: Extract<NexProductStatus, "draft" | "live" | "archived">;
  /** Full desired variant list · diff-synced against existing rows. */
  readonly variants?: readonly UpdateProductVariantPayload[];
  /**
   * Admin-only supplier purchase cost in whole rupiah (IDR · NOT pence).
   * Ignored unless the session is HQ admin. `undefined` leaves the stored
   * value unchanged; `null` clears it; a number persists into
   * `spec.__supplier.source_price_idr`. Non-admins passing this field are
   * silently dropped — never a validation error, never a write.
   */
  readonly sourcePriceIdr?: number | null;
}

/** Reserved spec key for admin-only supplier metadata · mirror of the
 *  constant in `lib/nex-native/hq-shop/edit-product-initial.ts`. Kept
 *  inline here so the server action does not pull a deep import chain
 *  for one string. */
const SUPPLIER_SPEC_KEY = "__supplier" as const;

function err(code: UpdateProductErrorCode, message: string): UpdateProductResult {
  return { ok: false, code, message };
}

function isUuidLike(v: string): boolean {
  return /^[0-9a-f-]{36}$/i.test(v);
}

export async function updateProductAction(
  input: UpdateProductInput,
): Promise<UpdateProductResult> {
  // 1 · Session
  const session = await resolveSessionWithDevOverride();
  if (!session) return err("not-signed-in", "Sign in required");

  // 2 · Input validation
  if (!isUuidLike(input.productId)) {
    return err("invalid-input", "productId must be a UUID");
  }
  if (!input.name || input.name.trim().length === 0) {
    return err("invalid-input", "name is required");
  }
  if (typeof input.pricePence !== "number" || !Number.isFinite(input.pricePence) || input.pricePence < 0) {
    return err("invalid-input", "pricePence must be a non-negative number");
  }
  if (!/^[A-Z]{3}$/.test(input.currency)) {
    return err("invalid-input", "currency must be ISO 4217 3-letter");
  }

  // 3 · Product exists
  let existing;
  try {
    existing = await productService.getProductById(input.productId);
  } catch (e) {
    return err("internal", `product read failed: ${e instanceof Error ? e.message : String(e)}`);
  }
  if (!existing) return err("product-not-found", "Product does not exist");

  // 4 · Ownership · merchant-owner OR NEX HQ admin (NEX_ADMIN_EMAILS).
  // Owner directive 2026-12-02 · HQ admin must be able to edit any product
  // without owning the business (X-Rated Belts admin workflow). Server
  // action re-validates independently of the page gate per hq-authorization
  // doctrine ("independent gate per entry point").
  let ownedIds: ReadonlySet<string>;
  try {
    const raw = await listBusinessesByOwner(session.account.id);
    ownedIds = new Set(raw.map((b) => b.id));
  } catch (e) {
    return err("internal", `ownership lookup failed: ${e instanceof Error ? e.message : String(e)}`);
  }
  // Owner directive 2026-12-02 · accept either admin signal. The HQ shops
  // page (and the drawer's fetch action) gate on `requireHqAdmin` (hq_role
  // column), while legacy pages gate on `isAdminSession` (NEX_ADMIN_EMAILS
  // env allow-list). An admin authorised for one must not be denied by the
  // other on the write path or saves fail with a cryptic
  // "business-not-owned" that masks a role-model drift.
  const isEmailAdmin = isAdminSession(session);
  const isHqRoleAdmin = await requireHqAdmin(session.account.id)
    .then(() => true)
    .catch(() => false);
  const isAnyAdmin = isEmailAdmin || isHqRoleAdmin;
  if (!ownedIds.has(existing.business_id) && !isAnyAdmin) {
    return err("business-not-owned", "You do not own this business");
  }

  // 5 · Category spec gate
  if (!isCategorySpecRegistered(input.departmentId, input.categoryId)) {
    return err("unknown-category", `Category ${input.departmentId}/${input.categoryId} is not currently available`);
  }
  const categorySpec = resolveCategorySpec(input.departmentId, input.categoryId);
  if (!categorySpec) {
    return err("unknown-category", `Category ${input.departmentId}/${input.categoryId} unresolved`);
  }

  // 6 · Zod spec validation
  const validated = categorySpec.schema.safeParse(input.spec);
  if (!validated.success) {
    return err("spec-invalid", `Spec validation failed: ${validated.error.message}`);
  }

  // 7 · Market payload validation
  const marketResult = MarketSpec.safeParse(input.market);
  if (!marketResult.success) {
    return err("market-invalid", `Market validation failed: ${marketResult.error.message}`);
  }
  const market: Market = marketResult.data;

  // 8 · Merge market into spec
  const specWithMarket = mergeMarketIntoSpec(
    validated.data as Record<string, unknown>,
    market,
  );

  // 8b · Delivery (optional)
  let specFinal: Record<string, unknown> = specWithMarket;
  if (input.delivery !== undefined) {
    const dResult = DeliverySpec.safeParse(input.delivery);
    if (!dResult.success) {
      return err("delivery-invalid", `Delivery validation failed: ${dResult.error.message}`);
    }
    const delivery: DeliveryT = dResult.data;
    specFinal = mergeDeliveryIntoSpec(specFinal, delivery);
  }

  // 8c · Identity (optional)
  if (input.identity !== undefined) {
    const iResult = IdentitySpec.safeParse(input.identity);
    if (!iResult.success) {
      return err("identity-invalid", `Identity validation failed: ${iResult.error.message}`);
    }
    const identity: IdentityT = iResult.data;
    specFinal = mergeIdentityIntoSpec(specFinal, identity);
  }

  // 8d · Wholesale (optional)
  // W14 (2026-11-18) · validated against WholesaleSpecWithTiers so multi-tier
  // payloads (tiers[] + spec dispatch range + branding/custom-spec flags)
  // persist to spec.__wholesale unchanged. Legacy single-tier payloads still
  // pass because all extended fields are optional.
  if (input.wholesale !== undefined) {
    const wResult = WholesaleSpecWithTiers.safeParse(input.wholesale);
    if (!wResult.success) {
      return err("wholesale-invalid", `Wholesale validation failed: ${wResult.error.message}`);
    }
    specFinal = { ...specFinal, [WHOLESALE_SPEC_KEY]: wResult.data };
  }

  // 8e · Returns (optional)
  if (input.returns !== undefined) {
    const rResult = ReturnsSpec.safeParse(input.returns);
    if (!rResult.success) {
      return err("returns-invalid", `Returns validation failed: ${rResult.error.message}`);
    }
    const returns: ReturnsT = rResult.data;
    specFinal = mergeReturnsIntoSpec(specFinal, returns);
  }

  // 8f · Colors (optional · owner-authorised 2026-10-31)
  if (input.colors !== undefined) {
    const cResult = ColorsSpec.safeParse(input.colors);
    if (!cResult.success) {
      return err("colors-invalid", `Colors validation failed: ${cResult.error.message}`);
    }
    const colors: ColorsT = cResult.data;
    specFinal = mergeColorsIntoSpec(specFinal, colors);
  }

  // 8g · Cover video (optional · owner-authorised 2026-10-31)
  if (input.coverVideo !== undefined && input.coverVideo !== null) {
    const vResult = CoverVideoSpec.safeParse(input.coverVideo);
    if (!vResult.success) {
      return err("cover-video-invalid", `Cover video validation failed: ${vResult.error.message}`);
    }
    const video: CoverVideoT = vResult.data;
    specFinal = mergeCoverVideoIntoSpec(specFinal, video);
  }

  // 8h · Supplier purchase cost (admin-only · owner directive 2026-12-02).
  // Enforces the X-Rated 45%-markup workflow by storing the admin-entered
  // supplier price inside spec.__supplier. Non-admin callers silently drop
  // the field · never a validation error (so a leaked field from a shared
  // form cannot be used to probe admin status).
  if (isAnyAdmin && input.sourcePriceIdr !== undefined) {
    if (input.sourcePriceIdr === null) {
      // Clear the whole __supplier block when admin blanks the input.
      const { [SUPPLIER_SPEC_KEY]: _dropped, ...rest } = specFinal as Record<
        string,
        unknown
      >;
      void _dropped;
      specFinal = rest;
    } else {
      const n = input.sourcePriceIdr;
      if (!Number.isFinite(n) || n < 0) {
        return err(
          "invalid-input",
          "sourcePriceIdr must be a non-negative number of whole rupiah",
        );
      }
      const existingSupplier =
        (specFinal as Record<string, unknown>)[SUPPLIER_SPEC_KEY];
      const base =
        existingSupplier && typeof existingSupplier === "object"
          ? (existingSupplier as Record<string, unknown>)
          : {};
      specFinal = {
        ...specFinal,
        [SUPPLIER_SPEC_KEY]: {
          ...base,
          source_price_idr: Math.round(n),
        },
      };
    }
  }

  // 9 · updateProductBatch
  try {
    const row = await productService.updateProductBatch(input.productId, {
      name: input.name.trim(),
      description: input.description === undefined ? undefined : input.description,
      image_url: input.imageUrl === undefined ? undefined : input.imageUrl,
      gallery_urls: input.galleryUrls === undefined
        ? undefined
        : (input.galleryUrls.length > 0 ? [...input.galleryUrls] : null),
      stock_status: input.stockStatus,
      dispatch_time: input.dispatchTime === undefined
        ? undefined
        : (input.dispatchTime && input.dispatchTime.trim() ? input.dispatchTime.trim() : null),
      price_pence: input.pricePence,
      currency: input.currency,
      status: input.status,
      department_id: input.departmentId,
      category_id: input.categoryId,
      spec: specFinal,
    });
    // Variant sync (fail-soft · same posture as createProductAction).
    if (input.variants !== undefined) {
      try {
        await productService.syncProductVariants(
          row.id,
          input.variants.map((v, i) => ({
            existingId: v.existingId,
            name: v.name,
            attribute: validAxis(v.attribute),
            price_pence: typeof v.price_pence === "number" ? v.price_pence : null,
            stock_status: validStock(v.stock_status),
            position: typeof v.position === "number" ? v.position : i,
          })),
        );
      } catch (ve) {
        return { ok: true, data: { productId: row.id, variantWarning: ve instanceof Error ? ve.message : String(ve) } };
      }
    }
    return { ok: true, data: { productId: row.id } };
  } catch (e) {
    return err("internal", `updateProduct failed: ${e instanceof Error ? e.message : String(e)}`);
  }
}

function validAxis(a: string | null | undefined): NexVariantAttribute | null {
  if (!a) return null;
  return (NEX_VARIANT_ATTRIBUTES as readonly string[]).includes(a) ? (a as NexVariantAttribute) : null;
}

function validStock(s: string | null | undefined): NexProductStockStatus | null {
  if (!s) return null;
  return (NEX_PRODUCT_STOCK_STATUSES as readonly string[]).includes(s) ? (s as NexProductStockStatus) : null;
}
