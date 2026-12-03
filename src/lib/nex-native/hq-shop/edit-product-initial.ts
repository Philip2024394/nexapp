// src/lib/nex-native/hq-shop/edit-product-initial.ts
//
// Shared loader that assembles the initial payload consumed by
// EditProductFormClient. Extracted from
// src/app/nex-native/manage/products/[productId]/edit/page.tsx so both
// the merchant edit route AND the HQ admin slide-out drawer can hydrate
// the same client component without duplicating transformation logic.
//
// Server-only. Pure data assembly; does NOT perform auth or ownership
// checks — callers are responsible for authorisation (the merchant
// page enforces ownership + admin bypass; the HQ action enforces admin).

import * as productService from "@/lib/nex-native/product-service";
import * as businessService from "@/lib/nex-native/business-service";
import {
  resolveCategorySpec,
  isCategorySpecRegistered,
} from "@/lib/nex-native/catalogue/specs";
import {
  findDepartment,
  type DepartmentId,
} from "@/lib/nex-native/catalogue/departments";
import {
  extractMarket,
  MARKET_SPEC_KEY,
} from "@/lib/nex-native/catalogue/market-spec";
import {
  extractDelivery,
  DELIVERY_SPEC_KEY,
} from "@/lib/nex-native/catalogue/delivery-spec";
import {
  extractIdentity,
  extractWholesale,
  IDENTITY_SPEC_KEY,
  WHOLESALE_SPEC_KEY,
} from "@/lib/nex-native/catalogue/identity-wholesale-spec";
import {
  extractReturns,
  RETURNS_SPEC_KEY,
} from "@/lib/nex-native/catalogue/returns-spec";
import {
  extractColors,
  COLORS_SPEC_KEY,
} from "@/lib/nex-native/catalogue/colors-spec";
import {
  extractCoverVideo,
  COVER_VIDEO_SPEC_KEY,
} from "@/lib/nex-native/catalogue/cover-video-spec";
import type { MarketSelectorValue } from "@/components/nex-native/product-create/MarketSelector";
import type { VariantDraft } from "@/components/nex-native/product-create/VariantsBuilder";
import type {
  DeliveryEditorValue,
  LocalRadiusDraft,
  ExportCountryDraft,
  PackageDraft,
} from "@/components/nex-native/product-create/DeliveryEditor";
import {
  EMPTY_IDENTITY,
  EMPTY_WHOLESALE,
  type IdentityDraft,
  type WholesaleDraft,
} from "@/components/nex-native/product-create/IdentityWholesaleEditor";
import {
  EMPTY_RETURNS,
  type ReturnsDraft,
} from "@/components/nex-native/product-create/ReturnsEditor";
import {
  EMPTY_COLORS,
  type ColorsEditorValue,
} from "@/components/nex-native/product-create/ColorsEditor";
import {
  EMPTY_COVER_VIDEO,
  type CoverVideoDraft,
} from "@/components/nex-native/product-create/CoverVideoEditor";
import type { SpecFieldConfig } from "@/lib/nex-native/catalogue/specs/types";

type AllowedStatus = "draft" | "live" | "archived";
type AllowedStock = "in_stock" | "low_stock" | "sold_out" | "made_to_order";

/**
 * Reserved spec key for admin-only supplier metadata.
 * Owner directive 2026-12-02 · supplier purchase cost (IDR) is stored
 * here so the HQ editor can apply the permanent 45% markup rule
 *   SELLING PRICE = SUPPLIER PURCHASE COST × 1.45
 * No DB migration — the field lives inside the existing jsonb spec.
 * Unit is plain IDR (whole rupiah), NOT pence, because X-Rated pricing
 * is in rupiah and IDR has no sub-unit.
 */
export const SUPPLIER_SPEC_KEY = "__supplier" as const;

function extractSourcePriceIdr(raw: unknown): number | null {
  if (!raw || typeof raw !== "object") return null;
  const block = raw as Record<string, unknown>;
  const v = block.source_price_idr;
  if (typeof v !== "number" || !Number.isFinite(v) || v < 0) return null;
  return Math.round(v);
}

/**
 * Shape consumed by EditProductFormClient. Keep in sync with
 * EditProductFormClientProps in _edit-client.tsx.
 */
export interface EditProductInitialPayload {
  readonly productId: string;
  readonly businessId: string;
  readonly businessName: string;
  readonly departmentId: DepartmentId;
  readonly departmentLabel: string;
  readonly categoryId: string;
  readonly categoryLabel: string;
  readonly fields: readonly SpecFieldConfig[];
  readonly initial: {
    readonly name: string;
    readonly description: string;
    readonly pricePenceMajor: string;
    readonly currency: string;
    readonly imageUrl: string;
    readonly galleryUrls: readonly string[];
    readonly stockStatus: AllowedStock;
    readonly dispatchTime: string;
    readonly status: AllowedStatus;
    readonly spec: Record<string, unknown>;
    readonly market: MarketSelectorValue;
    readonly variants: readonly VariantDraft[];
    readonly delivery: DeliveryEditorValue;
    readonly identity: IdentityDraft;
    readonly wholesale: WholesaleDraft;
    readonly rawWholesaleSpec?: unknown;
    readonly returns: ReturnsDraft;
    readonly colors: ColorsEditorValue;
    readonly coverVideo: CoverVideoDraft;
    /**
     * Admin-only supplier purchase cost in IDR (whole rupiah).
     * Null when never recorded. The HQ editor renders a markup panel
     * from this value using the sealed 45% markup rule (see
     * SUPPLIER_SPEC_KEY).
     */
    readonly sourcePriceIdr: number | null;
  };
}

export type LoadEditProductInitialResult =
  | { readonly ok: true; readonly payload: EditProductInitialPayload }
  | { readonly ok: false; readonly code: "not-found" | "no-spec" };

/**
 * Load everything EditProductFormClient needs for a given product id.
 * Returns a fail-closed result when the row is missing or the catalogue
 * spec cannot be resolved.
 */
export async function loadEditProductInitial(
  productId: string,
): Promise<LoadEditProductInitialResult> {
  const product = await productService.getProductById(productId);
  if (!product) return { ok: false, code: "not-found" };

  // Resolve department/category · fall back to everything_else/unclassified
  // for rows predating the category registry (migration 239 not applied in
  // prod yet · existing products carry NULL department_id/category_id).
  const rawDeptId = (product as unknown as { department_id?: string | null }).department_id;
  const rawCatId = (product as unknown as { category_id?: string | null }).category_id;
  const deptId: DepartmentId = (rawDeptId as DepartmentId | null) ?? "everything_else";
  const catId = rawCatId ?? "unclassified";

  const dept = findDepartment(deptId);
  const departmentLabel = dept?.label ?? "Everything Else";
  const cat = dept?.categories.find((c) => c.id === catId);
  const categoryLabel = cat?.label ?? "Products not yet classified";

  const categorySpec = isCategorySpecRegistered(deptId, catId)
    ? resolveCategorySpec(deptId, catId)
    : resolveCategorySpec("everything_else", "unclassified");
  if (!categorySpec) return { ok: false, code: "no-spec" };

  // Split spec: strip the reserved blocks (market + delivery etc.),
  // keep category-specific keys. `_unused` renamed so lint doesn't flag.
  const rawSpec = (product.spec ?? {}) as Record<string, unknown>;
  const {
    [MARKET_SPEC_KEY]: _marketBlock,
    [DELIVERY_SPEC_KEY]: _deliveryBlock,
    [IDENTITY_SPEC_KEY]: _identityBlock,
    [WHOLESALE_SPEC_KEY]: _wholesaleBlock,
    [RETURNS_SPEC_KEY]: _returnsBlock,
    [COLORS_SPEC_KEY]: _colorsBlock,
    [COVER_VIDEO_SPEC_KEY]: _coverVideoBlock,
    [SUPPLIER_SPEC_KEY]: _supplierBlock,
    ...categoryOnlySpec
  } = rawSpec;
  void _marketBlock;
  void _deliveryBlock;
  void _identityBlock;
  void _returnsBlock;
  void _colorsBlock;
  void _coverVideoBlock;
  const rawWholesaleBlock: unknown = _wholesaleBlock;
  const sourcePriceIdr = extractSourcePriceIdr(_supplierBlock);

  const market = extractMarket(rawSpec);
  const delivery = extractDelivery(rawSpec);
  const identity = extractIdentity(rawSpec);
  const wholesale = extractWholesale(rawSpec);
  const returns = extractReturns(rawSpec);
  const colors = extractColors(rawSpec);
  const coverVideo = extractCoverVideo(rawSpec);

  const initialMarket: MarketSelectorValue = marketToUIValue(market);
  const initialDelivery: DeliveryEditorValue = deliveryToUIValue(delivery);
  const initialIdentity: IdentityDraft = identityToUIValue(identity);
  const initialWholesale: WholesaleDraft = wholesaleToUIValue(wholesale);
  const initialReturns: ReturnsDraft = returnsToUIValue(returns);
  const initialColors: ColorsEditorValue = colorsToUIValue(colors);
  const initialCoverVideo: CoverVideoDraft = coverVideo
    ? {
        url: coverVideo.url,
        durationSeconds: coverVideo.duration_seconds,
        objectPath: coverVideo.object_path ?? "",
      }
    : EMPTY_COVER_VIDEO;

  const status: AllowedStatus = (
    (["draft", "live", "archived"] as readonly string[]).includes(product.status)
      ? product.status
      : "draft"
  ) as AllowedStatus;
  const stock: AllowedStock = ((["in_stock", "low_stock", "sold_out", "made_to_order"] as readonly string[]).includes(
    product.stock_status ?? "",
  )
    ? (product.stock_status as AllowedStock)
    : "in_stock");

  const biz = await businessService
    .getBusinessById(product.business_id)
    .catch(() => null);
  const businessName = biz?.display_name ?? "Unknown business";

  const variantRows = await productService.listVariants(product.id).catch(() => []);
  const variantDrafts: readonly VariantDraft[] = variantRows.map((v) => ({
    existingId: v.id,
    name: v.name,
    axis: (v.attribute ?? "") as VariantDraft["axis"],
    priceMajor: typeof v.price_pence === "number" ? (v.price_pence / 100).toString() : "",
    stock: (v.stock_status ?? "") as VariantDraft["stock"],
  }));

  return {
    ok: true,
    payload: {
      productId: product.id,
      businessId: product.business_id,
      businessName,
      departmentId: deptId,
      departmentLabel,
      categoryId: catId,
      categoryLabel,
      fields: categorySpec.fields,
      initial: {
        name: product.name,
        description: product.description ?? "",
        pricePenceMajor: (product.price_pence / 100).toString(),
        currency: product.currency,
        imageUrl: product.image_url ?? "",
        galleryUrls: Array.isArray(product.gallery_urls)
          ? product.gallery_urls.filter((u): u is string => typeof u === "string")
          : [],
        stockStatus: stock,
        dispatchTime: product.dispatch_time ?? "",
        status,
        spec: categoryOnlySpec,
        market: initialMarket,
        variants: variantDrafts,
        delivery: initialDelivery,
        identity: initialIdentity,
        wholesale: initialWholesale,
        rawWholesaleSpec: rawWholesaleBlock ?? null,
        returns: initialReturns,
        colors: initialColors,
        coverVideo: initialCoverVideo,
        sourcePriceIdr,
      },
    },
  };
}

// ────────────────────────────────────────────────────────────────────
// Below: translators from stored spec substrate → UI draft shapes.
// Copied verbatim from the original page.tsx; keep in sync if either
// side evolves. These do not depend on request-scoped state.
// ────────────────────────────────────────────────────────────────────

function colorsToUIValue(c: ReturnType<typeof extractColors>): ColorsEditorValue {
  if (!c) return EMPTY_COLORS;
  const entries = (c.entries ?? []).map((e) => ({
    name: e.name,
    hex: e.hex,
    priceMajor:
      typeof e.price_pence_override === "number"
        ? (e.price_pence_override / 100).toString()
        : "",
    imageUrl: e.image_url ?? "",
  }));
  return { entries };
}

function returnsToUIValue(r: ReturnType<typeof extractReturns>): ReturnsDraft {
  if (!r) return EMPTY_RETURNS;
  const p = r.seller_policy;
  return {
    policyText: p.policy_text ?? "",
    daysOption: p.days_option ?? null,
  };
}

function identityToUIValue(i: ReturnType<typeof extractIdentity>): IdentityDraft {
  if (!i) return EMPTY_IDENTITY;
  return {
    condition: i.condition,
    conditionNotes: i.condition_notes ?? "",
    countryOfManufacture: i.country_of_manufacture ?? "",
    countryOfOrigin: i.country_of_origin ?? "",
  };
}

function wholesaleToUIValue(w: ReturnType<typeof extractWholesale>): WholesaleDraft {
  if (!w) return EMPTY_WHOLESALE;
  return {
    offered: w.offered,
    minQty: typeof w.min_qty === "number" ? String(w.min_qty) : "",
    pricePerPieceMajor:
      typeof w.price_per_piece_pence === "number"
        ? (w.price_per_piece_pence / 100).toString()
        : "",
  };
}

function deliveryToUIValue(d: ReturnType<typeof extractDelivery>): DeliveryEditorValue {
  if (!d) return { packageInfo: { dimensions: "", weightKg: "" }, local: [], export: [] };
  const toMajor = (p: number | undefined): string =>
    typeof p === "number" ? (p / 100).toString() : "";
  const packageInfo: PackageDraft = {
    dimensions: d.package?.dimensions ?? "",
    weightKg:
      typeof d.package?.weight_kg === "number" ? String(d.package.weight_kg) : "",
  };
  const local: LocalRadiusDraft[] = (d.local?.radii ?? []).map((r) => ({
    km: String(r.km),
    priceMajor: toMajor(r.price_pence),
    currency: r.currency,
    deliveryDays: typeof r.delivery_days === "number" ? String(r.delivery_days) : "",
  }));
  const exportDest: ExportCountryDraft[] = (d.export?.countries ?? []).map((x) => ({
    iso: x.iso,
    priceMajor: toMajor(x.price_pence),
    currency: x.currency,
    deliveryDays: typeof x.delivery_days === "number" ? String(x.delivery_days) : "",
  }));
  return { packageInfo, local, export: exportDest };
}

function marketToUIValue(m: ReturnType<typeof extractMarket>): MarketSelectorValue {
  if (!m) return { scope: "local", local: {}, export: {} };
  const toMajor = (p: number | undefined) =>
    typeof p === "number" ? (p / 100).toString() : undefined;
  const toLocalUI = (block: NonNullable<typeof m.local>): Record<string, unknown> => {
    const { price_pence, ...rest } = block;
    const out: Record<string, unknown> = { ...rest };
    const major = toMajor(price_pence);
    if (major !== undefined) out.price_pence_major = major;
    return out;
  };
  const toExportUI = (block: NonNullable<typeof m.export>): Record<string, unknown> => {
    const { price_pence, countries, ...rest } = block;
    const out: Record<string, unknown> = { ...rest };
    const major = toMajor(price_pence);
    if (major !== undefined) out.price_pence_major = major;
    if (Array.isArray(countries) && countries.length > 0) {
      out.countries = countries.join(", ");
    }
    return out;
  };
  return {
    scope: m.scope,
    local: m.local ? toLocalUI(m.local) : {},
    export: m.export ? toExportUI(m.export) : {},
  };
}
