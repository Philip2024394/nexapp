// src/app/nex-native/product/[productId]/page.tsx
//
// Bridge 1 · canonical product destination.
// -------------------------------------------------------------------
// Owner-authorised 2026-11-16 · redesign to match the sealed mock:
//   · large main image, up to 4 real thumbnails
//   · title + real price
//   · description preview + "Read more" expanding to real
//     category-specific specs
//   · prominent orange "Ask Seller" → existing product-context chat
//   · "Add to Cart" → existing sealed cart (centered popup + header
//     count pill unchanged)
//   · floating round back button bottom-right
//
// No new product system · no new chat system · no schema change.
// Specs are read from the existing nex_product.spec jsonb column so
// a plumbing service shows plumbing fields and a phone cover shows
// its own fields without hard-coding anything.

import { notFound } from "next/navigation";
import "../../nex-native.css";
import * as productService from "@/lib/nex-native/product-service";
import * as businessService from "@/lib/nex-native/business-service";
import { resolveSessionWithDevOverride } from "@/lib/nex-native/app/dev-impersonation";
import { stripWholesaleFromSpec } from "@/lib/nex-native/catalogue/strip-wholesale";
import { scrubCompetitorResearchFromSpec } from "@/lib/nex-native/competitor-research/parse";
import {
  parseLandedCost,
  scrubLandedCostFromSpec,
} from "@/lib/nex-native/landed-cost/parse";
import { scrubXratedCategoryFromSpec } from "@/lib/nex-native/xrated-quality-gates/product-category";
// Owner-sealed 2026-12-03 · Universal Multi-Buy Pricing Doctrine.
// Compute the Buy 1 / Buy 3 / Buy 10 tier ladder on the SERVER from
// the admin-only approved unit cost in `__landed_cost`, then scrub
// the result through `toPublicMultiBuyQuote` so the admin-only cost
// value never crosses the client boundary. The scrubbed quote is
// what the ProductPageClient renders + what travels on the cart line.
import { computeMultiBuyQuote } from "@/lib/nex-native/multi-buy/compute";
import { toPublicMultiBuyQuote } from "@/lib/nex-native/multi-buy/public";
import {
  PRODUCT_FAMILY_LEAD_BY_PRODUCT_ID,
  resolveFamilyLeadId,
} from "@/lib/nex-native/catalogue/product-family-overrides";
import {
  findDepartment,
  type DepartmentId,
} from "@/lib/nex-native/catalogue/departments";
import { ProductPageClient } from "./_product-page-client";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Basic UUID sanity guard so we don't slam the DB with garbage. The
// canonical NEX product id is a Postgres uuid; anything else is 404.
const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function formatPriceLabel(pence: number, currency: string): string {
  try {
    return new Intl.NumberFormat("en-IE", {
      style: "currency",
      currency,
      maximumFractionDigits: 2,
    }).format(pence / 100);
  } catch {
    return `${currency} ${(pence / 100).toFixed(2)}`;
  }
}

export default async function Page({
  params,
}: {
  params: Promise<{ productId: string }>;
}) {
  const { productId } = await params;
  if (!UUID_REGEX.test(productId)) notFound();

  const product = await productService.getProductById(productId);
  if (!product) notFound();

  const business = await businessService.getBusinessById(product.business_id);
  if (!business) notFound();

  // Owner directive 2026-12-02 pilot Step 3 doctrine (sealed in
  // src/lib/nex-native/product-ui/view-listing-link.tsx:82-91):
  // "Draft products: same URL (RLS allows owner + HQ reads); the
  // product page itself is responsible for handling draft presentation."
  //
  // Anonymous visitors still see notFound() for every non-live product
  // — drafts must not leak via a casual URL guess. Authorised preview
  // viewers (the shop owner OR an HQ admin) see the page with a clear
  // draft banner so they can inspect the full customer-facing render
  // without publishing.
  //
  // Archived products are NOT exposed via this bypass — archived
  // products route to the admin edit surface via ProductListingLink
  // (status === "archived") and must not resurface via the public URL.
  const viewer = await resolveSessionWithDevOverride();
  const isOwnerPreview =
    viewer != null && viewer.account.id === business.owner_account_id;
  // Resolve HQ admin lazily: only consult the role table when the
  // viewer is authenticated AND the product is non-live AND the viewer
  // is not already the owner. Keeps the live-product hot path cheap.
  const isHqAdminPreview =
    viewer != null && product.status === "draft" && !isOwnerPreview
      ? await (async () => {
          const { getHqRole } = await import(
            "@/lib/nex-native/hq-authorization"
          );
          const role = await getHqRole(viewer.account.id);
          return role === "admin";
        })()
      : false;
  if (product.status !== "live" && !isOwnerPreview && !isHqAdminPreview) {
    notFound();
  }
  const isDraftPreview = product.status === "draft";

  // Owner directive 2026-11-29 (second pass) · the storefront
  // Categories (All) view now collapses each section to one card.
  // Siblings in the same section are surfaced on the product detail
  // page as a thumbnail strip under the main image so the buyer can
  // swap to any item in the category without going back.
  //
  // Scope: SAME business · SAME section_id · live only · exclude
  // self. Products with a null section_id get no sibling strip (no
  // category to pivot through). Fail-soft to [] so a Supabase blip
  // never crashes the detail page.
  // Owner directive 2026-11-30 · when the current product belongs to
  // a declared product family (see
  // `catalogue/product-family-overrides.ts`), scope sibling thumbnails
  // to OTHER members of the same family — NOT every product in the
  // section. Products in separate families inside the same section
  // (e.g. Safety Elastic Lanyards vs Spiral Lanyards inside Tool
  // Safety Lanyards) must not cross-reference each other. Products
  // with no declared family keep the legacy per-section behaviour.
  const currentFamilyLead = PRODUCT_FAMILY_LEAD_BY_PRODUCT_ID.get(product.id);
  // Owner directive 2026-12-01 · when the current product declares an
  // accessory via `spec.related.accessory_product_id` (e.g. the Site
  // Walkie-Talkie XRTB-030 → belt pouch XRTB-031), that accessory is
  // already surfaced further down the detail page via the dedicated
  // cross-sell card. Keep it out of the sibling "More in this
  // category" strip so the pouch image does not appear twice on the
  // same page (owner's "pouch image under the thumbnails" complaint).
  const currentAccessoryId: string | null = (() => {
    const specObj =
      product.spec && typeof product.spec === "object" && !Array.isArray(product.spec)
        ? (product.spec as Record<string, unknown>)
        : null;
    const relatedRaw = specObj?.related;
    const related =
      relatedRaw && typeof relatedRaw === "object" && !Array.isArray(relatedRaw)
        ? (relatedRaw as Record<string, unknown>)
        : null;
    const accessoryId = related?.accessory_product_id;
    return typeof accessoryId === "string" && UUID_REGEX.test(accessoryId)
      ? accessoryId
      : null;
  })();
  const siblingProducts: Array<{
    id: string;
    name: string;
    image_url: string | null;
  }> = product.section_id
    ? await productService
        .listProductsByBusiness(business.id, "live")
        .then((rows) =>
          rows
            .filter((p) => {
              if (p.id === product.id) return false;
              if (p.section_id !== product.section_id) return false;
              if (currentAccessoryId && p.id === currentAccessoryId) return false;
              if (currentFamilyLead !== undefined) {
                // Declared family · siblings must share the same lead
                return resolveFamilyLeadId(p.id) === currentFamilyLead;
              }
              // No declared family · legacy per-section siblings
              return true;
            })
            .map((p) => ({
              id: p.id,
              name: p.name,
              image_url: p.image_url,
            })),
        )
        .catch(() => [])
    : [];

  // Owner directive 2026-12-01 · Option 2 cross-sell · if the current
  // product declares an accessory via `spec.related.accessory_product_id`
  // (e.g. the Site Walkie-Talkie XRTB-030 → belt pouch XRTB-031),
  // resolve the accessory server-side so the client can render the
  // "add matching pouch" checkbox + View link. Guard-rails: UUID
  // sanity-check, live-only, SAME business (never cross-shop
  // accessories), and fail-soft to null so a Supabase blip or a
  // stale/orphan relation never crashes the detail page.
  let accessoryProduct: {
    id: string;
    name: string;
    image_url: string | null;
    price_pence: number;
    currency: string;
  } | null = null;
  try {
    const specObj =
      product.spec && typeof product.spec === "object" && !Array.isArray(product.spec)
        ? (product.spec as Record<string, unknown>)
        : null;
    const relatedRaw = specObj?.related;
    const related =
      relatedRaw && typeof relatedRaw === "object" && !Array.isArray(relatedRaw)
        ? (relatedRaw as Record<string, unknown>)
        : null;
    const accessoryId = related?.accessory_product_id;
    if (typeof accessoryId === "string" && UUID_REGEX.test(accessoryId)) {
      const acc = await productService.getProductById(accessoryId);
      if (
        acc &&
        acc.status === "live" &&
        acc.business_id === business.id
      ) {
        accessoryProduct = {
          id: acc.id,
          name: acc.name,
          image_url: acc.image_url,
          price_pence: acc.price_pence,
          currency: acc.currency,
        };
      }
    }
  } catch {
    // fail-soft · a lookup failure never breaks the primary product page
    accessoryProduct = null;
  }

  const viewerIsOwner = isOwnerPreview;
  // Cycle 7 2026-11-24 · Launch Gap A fix · the product page remains
  // browseable signed-out so visitors can discover the product, but
  // the purchase affordances (Ask Seller + Add to Cart) require a
  // signed-in account. Expose the viewer's guest state to the client
  // so each affordance can surface the sealed NexAuthGate banner at
  // click-time with a preserved returnTo that resumes the intended
  // action post-sign-in.
  const isGuest = !viewer;

  const outOfStock = product.stock_status === "sold_out";
  const priceLabel = formatPriceLabel(product.price_pence, product.currency);

  // Owner-sealed 2026-12-03 · Universal Multi-Buy Pricing Doctrine ·
  // server-side quote computation. The approved unit cost lives in
  // `spec.__landed_cost.landedUnitCostPence` and is admin-only · the
  // raw cost MUST NOT reach the client payload. We:
  //   1. parseLandedCost against the RAW spec (before the public
  //      scrubbers run below · those strip __landed_cost entirely).
  //   2. only feed the cost in when the landed record is APPROVED
  //      (isProvisional === false AND landedUnitCostPence > 0). For
  //      provisional/pending costs we pass `null` so compute returns
  //      status: COST_PENDING and the storefront paints the "COST
  //      PENDING" chip instead of a numeric tier.
  //   3. scrub the result through `toPublicMultiBuyQuote` which drops
  //      the admin-only `approvedUnitCostPence` + gross-profit fields.
  //   4. thread the PUBLIC quote onto <ProductPageClient multiBuyQuote>.
  //
  // Non-X-Rated products that have never touched the landed-cost UI
  // return an empty LandedCostRecord · `landedUnitCostPence` is null ·
  // multiBuyQuote stays null and the client renders exactly its prior
  // UI with no multi-buy panel. Backward-compatible by construction.
  const landedCost = parseLandedCost(product.spec ?? null);
  const approvedUnitCostPence =
    landedCost.isProvisional === false &&
    typeof landedCost.landedUnitCostPence === "number" &&
    landedCost.landedUnitCostPence > 0
      ? landedCost.landedUnitCostPence
      : null;
  const multiBuyQuote =
    approvedUnitCostPence !== null
      ? toPublicMultiBuyQuote(computeMultiBuyQuote(approvedUnitCostPence, new Date()))
      : null;

  // Owner directive 2026-12-02 (cycle 3) · readable customer-facing
  // category label on the product detail page.
  // ---------------------------------------------------------------
  // `nex_product` carries `department_id` and `category_id` text
  // columns. The product-service `getProductById` uses `select("*")`
  // so these are present on the row at runtime, but `NexProductRow`
  // (types.ts:802) does not declare them — hence the local, narrow
  // cast. We render only when BOTH ids resolve to a real taxonomy
  // entry · unmapped or null ids silently omit the breadcrumb so a
  // legacy product without classification is never mislabelled.
  //
  // Taxonomy source is the sealed hardcoded module documented at
  // `catalogue/departments.ts:1-25` (DB-backed replacement is Stage
  // B · still awaiting migration approval).
  const productWithTax = product as typeof product & {
    department_id?: string | null;
    category_id?: string | null;
  };
  const taxonomyLabels: { dept: string; category: string } | null = (() => {
    const dId = productWithTax.department_id;
    const cId = productWithTax.category_id;
    if (typeof dId !== "string" || !dId) return null;
    const dept = findDepartment(dId as DepartmentId);
    if (!dept) return null;
    if (typeof cId !== "string" || !cId) {
      // Department known · category missing. Render dept alone so the
      // buyer still gets an "I'm in Tools, DIY & Construction" cue.
      return { dept: dept.label, category: "" };
    }
    const category = dept.categories.find((c) => c.id === cId);
    return {
      dept: dept.label,
      category: category?.label ?? "",
    };
  })();

  return (
    <div
      className="nex-native-root"
      data-nex-product-page
      style={{
        background: "#FAF3E7",
        // Owner directive 2026-11-16 · parent slide-root is flex +
        // overflow:hidden, so route content claims the scroll column.
        flex: 1,
        minHeight: 0,
        overflowY: "auto",
        WebkitOverflowScrolling: "touch",
      }}
    >
      <main
        className="mx-auto"
        style={{
          maxWidth: 460,
          padding: "10px 0 32px",
          position: "relative",
          background: "#FAF3E7",
        }}
      >
        {isDraftPreview ? (
          <div
            data-nex-draft-preview-banner
            role="note"
            aria-label="Draft preview · this product is not published"
            style={{
              margin: "0 10px 10px",
              padding: "8px 12px",
              borderRadius: 8,
              background: "rgba(245,158,11,0.10)",
              border: "1px solid rgba(245,158,11,0.35)",
              color: "#B45309",
              fontSize: 12.5,
              fontWeight: 600,
              textAlign: "center",
              fontFamily:
                "system-ui, -apple-system, Segoe UI, Roboto, Helvetica, Arial, sans-serif",
            }}
          >
            DRAFT PREVIEW · not published · visible only to the shop owner
            and HQ admins
          </div>
        ) : null}
        {taxonomyLabels ? (
          <div
            data-nex-product-category-breadcrumb
            data-nex-product-department-id={productWithTax.department_id ?? ""}
            data-nex-product-category-id={productWithTax.category_id ?? ""}
            aria-label={`Category · ${taxonomyLabels.dept}${
              taxonomyLabels.category ? ` · ${taxonomyLabels.category}` : ""
            }`}
            style={{
              margin: "0 10px 10px",
              padding: "6px 10px",
              borderRadius: 999,
              background: "rgba(0, 0, 0, 0.04)",
              border: "1px solid rgba(0, 0, 0, 0.08)",
              color: "#4A4238",
              fontSize: 11.5,
              fontWeight: 600,
              letterSpacing: "0.02em",
              textAlign: "center",
              fontFamily:
                "system-ui, -apple-system, Segoe UI, Roboto, Helvetica, Arial, sans-serif",
            }}
          >
            <span style={{ opacity: 0.7 }}>in</span>
            <span style={{ margin: "0 6px" }}>{taxonomyLabels.dept}</span>
            {taxonomyLabels.category ? (
              <>
                <span style={{ opacity: 0.55 }}>·</span>
                <span style={{ margin: "0 6px" }}>
                  {taxonomyLabels.category}
                </span>
              </>
            ) : null}
          </div>
        ) : null}
        <ProductPageClient
          product={{
            id: product.id,
            name: product.name,
            // Owner directive 2026-11-29 (eleventh pass) · SKU
            // threaded to the client so the hero image on the product
            // spec page can stamp the same yellow "#NNN" ref badge
            // that the storefront card carries.
            sku: product.sku,
            description: product.description,
            image_url: product.image_url,
            gallery_urls: product.gallery_urls,
            // W9 FIX (2026-11-18) · strip reserved `__wholesale` key at the
            // server data boundary before the spec crosses to the client
            // payload. Wholesale per-piece trade terms must never leak via
            // the public retail product-detail payload · access control
            // for wholesale pricing lives behind the dedicated buyer
            // catalogue at `/[businessSlug]/wholesale` with approval
            // enforcement (migration 350).
            // Owner directive 2026-12-02 · chain
            // `scrubCompetitorResearchFromSpec` after wholesale strip so
            // the admin-only `__competitor_research` JSONB subkey never
            // crosses to the public product-detail payload. Admin pricing
            // intelligence stays inside HQ.
            // Rulebook Parts 7 + 8 · also chain `scrubLandedCostFromSpec`
            // so the admin-only `__landed_cost` subkey (supplier cost,
            // freight, duty, markup recommendation) never crosses to a
            // public payload either.
            // Owner directive 2026-12-02 Cycle 3 · also chain
            // `scrubXratedCategoryFromSpec` so the admin-set
            // `__xrated_category` tag (which drives the HQ quality-gate
            // ribbon) never crosses to a public payload. Category
            // selection is internal admin metadata; customers must not
            // see "tool_belts_holders" / "gloves_ppe" style keys on
            // the product-detail page.
            spec: scrubXratedCategoryFromSpec(
              scrubLandedCostFromSpec(
                scrubCompetitorResearchFromSpec(
                  stripWholesaleFromSpec(product.spec ?? null),
                ),
              ),
            ),
            price_pence: product.price_pence,
            currency: product.currency,
            dispatch_time: product.dispatch_time,
            sample_request_time: product.sample_request_time,
            // Global product-page rule sealed 2026-12-01 § 2 · thread
            // the real `stock_status` column through so the hero
            // badge renders the actual availability (In Stock / Low
            // Stock / Made to Order / Sold Out) via the shared
            // <ProductStockBadge>. Null → the badge stays hidden.
            stock_status: product.stock_status,
          }}
          business={{
            id: business.id,
            slug: business.slug,
            display_name: business.display_name,
            owner_account_id: business.owner_account_id,
            logo_url: business.logo_url,
          }}
          priceLabel={priceLabel}
          viewerIsOwner={viewerIsOwner}
          isGuest={isGuest}
          outOfStock={outOfStock}
          siblingProducts={siblingProducts}
          accessoryProduct={accessoryProduct}
          multiBuyQuote={multiBuyQuote}
        />
      </main>
    </div>
  );
}
