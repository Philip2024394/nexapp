"use client";

// src/app/nex-native/hq/shops/[businessSlug]/_products-panel-client.tsx
//
// Owner directive 2026-12-02 · HQ product-cards panel · Cycle 4
// premium dark charcoal restyle. Hoisted out of page.tsx so the panel
// can own a search input state. The parent page remains a server
// component and streams `allProducts` + supplier records to this
// island.
//
// Design (Cycle 4)
//   · Premium dark charcoal trade-admin appearance.
//   · No plain white card rims — restrained dividers + subtle
//     hairline borders + a mid-charcoal background so marketplace
//     brand buttons POP rather than blending into a cream page.
//   · Consistent spacing, alignment and typography.
//   · Image area keeps aspect-ratio tile; status pills + pilot badge
//     overlay unchanged (owner-sealed behaviour).
//   · Row structure mirrors the previous rows (same data-attrs, same
//     action controls) so existing selectors + navigation tests
//     continue to resolve.
//
// This component is HQ-gated by the parent page (`requireHqAdmin`).
// No gating is performed here · it must never be imported on a
// customer-facing surface.

import * as React from "react";
import { SupplierSourceButton } from "@/components/nex-native/hq/supplier-source-button";
import { CompetitorResearchCell } from "@/components/nex-native/hq/competitor-research-cell";
import { CompetitorResearchEditor } from "@/components/nex-native/hq/competitor-research-editor";
import { LandedCostEditor } from "@/components/nex-native/hq/landed-cost-editor";
import { BulkPricingIntelEditor } from "@/components/nex-native/hq/bulk-pricing-intel-editor";
import { PricingOpportunityPanel } from "@/components/nex-native/hq/pricing-opportunity-panel";
import { QualityGateRibbon } from "@/components/nex-native/hq/quality-gate-ribbon";
import { LandscapeProductCard } from "@/components/nex-native/hq/landscape-product-card";
import { CategoryMoveDropdown } from "@/components/nex-native/hq/category-move-dropdown";
import { HQ } from "@/components/nex-native/hq/hq-palette";
import { hasLandedCostData } from "@/lib/nex-native/landed-cost/parse";
import { DEFAULT_MARKUP_PCT } from "@/lib/nex-native/landed-cost/types";
import { readXratedCategory } from "@/lib/nex-native/xrated-quality-gates/product-category";
import { ProductListingLink } from "@/lib/nex-native/product-ui";
import type { ShopProductRow } from "@/lib/nex-native/hq-shop/shop-page-queries";
import type { SupplierSourceRecord } from "@/lib/nex-native/hq-shop/supplier-source-service";
import { EditProductDrawer } from "./_edit-product-drawer";

export interface ProductsPanelClientProps {
  readonly products: readonly ShopProductRow[];
  /** Serialised supplier source entries · the server converts Map
   *  → entries so this component can receive a plain array over the
   *  client boundary. */
  readonly supplierSourceEntries: readonly (readonly [string, SupplierSourceRecord])[];
  /** Current HQ shop slug · passed down so the competitor-research
   *  editor can ask the server action to revalidate this exact path
   *  after a save, keeping the cell in sync without a hard refresh. */
  readonly businessSlug: string;
  /** Owner directive 2026-12-02 Cycle 7 · optional per-product 30-day
   *  view counts, serialised as entries so Map can cross the client
   *  boundary. Undefined → the card renders no eye badge (legacy shop
   *  page without the counter). Zero / missing key → renders "0". */
  readonly viewCountEntries?: readonly (readonly [string, number])[];
  /** Owner directive 2026-12-02 Cycle 7 · optional per-product
   *  add-to-cart counts. There is no server-side counter yet (mig 216
   *  is drafted but un-applied; Rule 7 blocks applying it without a
   *  named approval phrase), so the dedicated products page passes
   *  `undefined` and each card shows a clearly-labelled `—` pending
   *  badge rather than fabricating a number. */
  readonly cartAddEntries?: readonly (readonly [string, number])[];
  /** Phase E · owner directive 2026-12-02 · this shop's product
   *  sections (categories). Rendered as a dropdown inside each card's
   *  Admin Details drawer so the admin can move the product between
   *  sections while preserving the DB id, research, landed cost and
   *  spec. Empty list → the dropdown is hidden. */
  readonly sectionOptions?: readonly { readonly id: string; readonly name: string }[];
}

// Owner directive 2026-12-02 · Cycle 5 · HQ catalogue grid redesign.
// The panel must offer four display options, with 4-across as the
// desktop default. Smaller breakpoints collapse the chosen desktop
// value in a predictable way so the admin never sees horizontal
// overflow. List mode is a compact row layout for high-volume
// administration once the catalogue grows beyond a browsable grid.
// Owner directive 2026-12-02 · Cycle 6+ landscape · "build landscape
// cards with only the buttons and details admin need for world class
// details and pricing showing for all buttons etc". Landscape is the
// new default · one card per row with the five-section top-fold
// (identity · commercial · marketplace buttons w/ live £ · decision
// ribbon · actions) and a collapsible "Admin Details" section. Grid
// and list modes are retained for admins that prefer the legacy
// catalogue views.
type LayoutMode = "landscape" | "grid-4" | "grid-3" | "grid-2" | "list";

const LAYOUT_OPTIONS: readonly { id: LayoutMode; label: string; cols: number | null }[] = [
  { id: "landscape", label: "Landscape · admin-focus", cols: null },
  { id: "grid-4", label: "Grid · 4 across", cols: 4 },
  { id: "grid-3", label: "Grid · 3 across", cols: 3 },
  { id: "grid-2", label: "Grid · 2 across", cols: 2 },
  { id: "list", label: "List · compact rows", cols: null },
] as const;

export function ProductsPanelClient({
  products,
  supplierSourceEntries,
  businessSlug,
  viewCountEntries,
  cartAddEntries,
  sectionOptions,
}: ProductsPanelClientProps): React.JSX.Element {
  const revalidateHqShopPath = `/nex-native/hq/shops/${businessSlug}`;
  const supplierSources = React.useMemo(
    () => new Map(supplierSourceEntries),
    [supplierSourceEntries],
  );
  // Owner directive 2026-12-02 Cycle 7 · per-card view-count badge.
  // Undefined entries → map stays empty and the badge is omitted. A
  // product that is present in the catalogue but not in the map simply
  // renders `0` (honest answer: no views in the 30-day window).
  const viewCounts = React.useMemo(
    () => (viewCountEntries ? new Map(viewCountEntries) : null),
    [viewCountEntries],
  );
  const cartAddCounts = React.useMemo(
    () => (cartAddEntries ? new Map(cartAddEntries) : null),
    [cartAddEntries],
  );
  const [query, setQuery] = React.useState("");
  // Owner directive 2026-12-02 · Cycle 5 · controlled grid layout.
  // The default is 4-across on desktop; the component itself collapses
  // to 2-col on tablet and 1-col on mobile through a scoped <style>
  // block (see below) so there is never horizontal page overflow
  // regardless of the admin's current selection.
  const [layoutMode, setLayoutMode] = React.useState<LayoutMode>("landscape");
  // Owner directive 2026-12-02 · HQ admin edits products via a right-side
  // slide-out drawer at 60vw rather than navigating away from the HQ page.
  const [editProductId, setEditProductId] = React.useState<string | null>(null);

  const normalisedQuery = query.trim().toLowerCase();
  const filtered = React.useMemo(() => {
    if (normalisedQuery === "") return products;
    return products.filter((p) => {
      const name = (p.name ?? "").toLowerCase();
      const sku = (p.sku ?? "").toLowerCase();
      return name.includes(normalisedQuery) || sku.includes(normalisedQuery);
    });
  }, [products, normalisedQuery]);

  return (
    <section
      data-nex-hq-shop-panel-all-products
      style={{
        padding: "16px 18px",
        borderRadius: 14,
        border: `1px solid ${HQ.border}`,
        background: HQ.bgPanel,
        color: HQ.inkPrimary,
      }}
    >
      <div
        style={{
          fontSize: 10.5,
          color: HQ.inkDim,
          textTransform: "uppercase",
          letterSpacing: "0.14em",
          fontWeight: 700,
        }}
      >
        All products · inspect and open
      </div>
      <div
        style={{
          fontSize: 11.5,
          color: HQ.inkBody,
          margin: "3px 0 12px",
          lineHeight: 1.4,
        }}
      >
        Every product in this shop · including drafts and archived · with
        status-aware View Listing
      </div>

      {/* Search bar · owner directive 2026-12-02 */}
      <div
        style={{
          display: "flex",
          gap: 8,
          alignItems: "center",
          marginBottom: 12,
        }}
      >
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search by product name or SKU…"
          aria-label="Search products by name or SKU"
          data-nex-hq-shop-product-search
          style={{
            flex: 1,
            minWidth: 0,
            padding: "9px 14px",
            borderRadius: 8,
            border: `1px solid ${HQ.borderStrong}`,
            background: HQ.bgInput,
            color: HQ.inkPrimary,
            fontSize: 13,
            outline: "none",
            fontFamily: "inherit",
          }}
        />
        <span
          data-nex-hq-shop-product-count
          style={{
            fontSize: 11.5,
            fontWeight: 700,
            color: HQ.inkDim,
            whiteSpace: "nowrap",
          }}
        >
          {normalisedQuery === ""
            ? `${products.length} product${products.length === 1 ? "" : "s"}`
            : `${filtered.length} of ${products.length}`}
        </span>
      </div>

      {/* Owner directive 2026-12-02 · Cycle 5 · layout selector.
          Segmented control, HQ dark theme. Default is grid-4 so the
          first paint shows four cards across on a wide viewport. The
          current selection is reflected in a data-attribute on the
          outer container so the responsive <style> block below can
          scope its breakpoints to this panel without a CSS-in-JS
          runtime. */}
      <div
        role="radiogroup"
        aria-label="Product catalogue layout"
        data-nex-hq-shop-layout-selector
        style={{
          display: "flex",
          flexWrap: "wrap",
          gap: 6,
          alignItems: "center",
          marginBottom: 12,
          padding: "6px 8px",
          borderRadius: 10,
          border: `1px solid ${HQ.border}`,
          background: HQ.bgSurface,
        }}
      >
        <span
          style={{
            fontSize: 10,
            fontWeight: 700,
            letterSpacing: "0.12em",
            textTransform: "uppercase",
            color: HQ.inkDim,
            marginRight: 4,
          }}
        >
          Layout
        </span>
        {LAYOUT_OPTIONS.map((opt) => {
          const selected = layoutMode === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              role="radio"
              aria-checked={selected}
              data-nex-hq-shop-layout-option={opt.id}
              data-nex-hq-shop-layout-selected={selected ? "1" : "0"}
              onClick={() => setLayoutMode(opt.id)}
              style={{
                padding: "5px 12px",
                borderRadius: 999,
                fontSize: 11,
                fontWeight: 700,
                letterSpacing: "0.04em",
                background: selected ? HQ.accentSoftBg : "transparent",
                color: selected ? HQ.accent : HQ.inkBody,
                border: `1px solid ${selected ? HQ.accentSoftBorder : HQ.border}`,
                cursor: "pointer",
                fontFamily: "inherit",
              }}
            >
              {opt.label}
            </button>
          );
        })}
      </div>

      {/* Owner directive 2026-12-02 · Cycle 5 · responsive breakpoints.
          The selector picks the DESKTOP target. At the two narrower
          breakpoints we force 2-col and 1-col regardless of the grid-4
          or grid-3 selection so the admin never sees horizontal
          overflow on tablet/mobile. List mode is unaffected because
          it is a single column at every width. */}
      <style>{`
        [data-nex-hq-shop-grid][data-nex-hq-shop-grid-mode="landscape"] { grid-template-columns: minmax(0, 1fr); }
        [data-nex-hq-shop-grid][data-nex-hq-shop-grid-mode="grid-4"] { grid-template-columns: repeat(4, minmax(0, 1fr)); }
        [data-nex-hq-shop-grid][data-nex-hq-shop-grid-mode="grid-3"] { grid-template-columns: repeat(3, minmax(0, 1fr)); }
        [data-nex-hq-shop-grid][data-nex-hq-shop-grid-mode="grid-2"] { grid-template-columns: repeat(2, minmax(0, 1fr)); }
        [data-nex-hq-shop-grid][data-nex-hq-shop-grid-mode="list"]   { grid-template-columns: minmax(0, 1fr); }
        @media (max-width: 1100px) {
          [data-nex-hq-shop-grid][data-nex-hq-shop-grid-mode="grid-4"],
          [data-nex-hq-shop-grid][data-nex-hq-shop-grid-mode="grid-3"] {
            grid-template-columns: repeat(2, minmax(0, 1fr));
          }
        }
        @media (max-width: 720px) {
          [data-nex-hq-shop-grid][data-nex-hq-shop-grid-mode="grid-4"],
          [data-nex-hq-shop-grid][data-nex-hq-shop-grid-mode="grid-3"],
          [data-nex-hq-shop-grid][data-nex-hq-shop-grid-mode="grid-2"] {
            grid-template-columns: minmax(0, 1fr);
          }
        }
      `}</style>

      {products.length === 0 ? (
        <div
          style={{
            padding: 20,
            textAlign: "center",
            fontSize: 12.5,
            color: HQ.inkDim,
            border: `1px dashed ${HQ.borderStrong}`,
            borderRadius: 10,
            background: HQ.bgCard,
          }}
        >
          This shop has no products yet.
        </div>
      ) : filtered.length === 0 ? (
        <div
          data-nex-hq-shop-product-search-empty
          style={{
            padding: 20,
            textAlign: "center",
            fontSize: 12.5,
            color: HQ.inkDim,
            border: `1px dashed ${HQ.borderStrong}`,
            borderRadius: 10,
            background: HQ.bgCard,
          }}
        >
          No product matches &quot;{query}&quot;.
        </div>
      ) : (
        <ul
          data-nex-hq-shop-grid
          data-nex-hq-shop-grid-mode={layoutMode}
          style={{
            listStyle: "none",
            margin: 0,
            padding: 0,
            display: "grid",
            // Owner directive 2026-12-02 · Cycle 5 · controlled grid.
            // `grid-template-columns` is applied by the scoped <style>
            // block above, keyed off `data-nex-hq-shop-grid-mode`, so
            // the admin selector + responsive breakpoints share one
            // source of truth. Default is 4-across on desktop.
            gap: 14,
          }}
        >
          {filtered.map((p) => (
            <ProductRow
              key={p.id}
              product={p}
              supplier={p.sku ? supplierSources.get(p.sku) ?? null : null}
              onEdit={() => setEditProductId(p.id)}
              revalidatePath={revalidateHqShopPath}
              layoutMode={layoutMode}
              viewCount={viewCounts ? viewCounts.get(p.id) ?? 0 : null}
              cartAddCount={
                cartAddCounts ? cartAddCounts.get(p.id) ?? 0 : null
              }
              sectionOptions={sectionOptions ?? []}
            />
          ))}
        </ul>
      )}
      <EditProductDrawer
        productId={editProductId}
        onClose={() => setEditProductId(null)}
      />
    </section>
  );
}

function ProductRow({
  product: p,
  supplier,
  onEdit,
  revalidatePath,
  layoutMode,
  viewCount,
  cartAddCount,
  sectionOptions,
}: {
  product: ShopProductRow;
  supplier: SupplierSourceRecord | null;
  onEdit: () => void;
  revalidatePath: string;
  layoutMode: LayoutMode;
  /** 30-day product-page view count · `null` ⇒ caller is the legacy
   *  shop overview page that did not pass counts (badge omitted).
   *  `0` ⇒ counter available, no views in window (badge shows 0). */
  viewCount: number | null;
  /** Add-to-cart count · always `null` for the time being because
   *  the server-side counter table is un-applied. Rendered as a
   *  clearly-labelled `—` pending badge when the caller passes
   *  undefined; a number when a future migration ships one. */
  cartAddCount: number | null;
  /** Phase E · shop's product sections for the category-move dropdown
   *  in Admin Details. Empty → dropdown hidden (no choices). */
  sectionOptions: readonly { readonly id: string; readonly name: string }[];
}): React.JSX.Element {
  // Owner directive 2026-12-02 · Cycle 6+ landscape variant.
  // When layoutMode === "landscape" the row is rendered by the
  // dedicated LandscapeProductCard component (5-section top-fold +
  // collapsible Admin Details). Phase D "strip card noise" goal is
  // satisfied there — this file's ProductRow continues to host the
  // legacy grid + list layouts.
  if (layoutMode === "landscape") {
    return (
      <LandscapeProductCard
        product={p}
        supplier={supplier}
        onEdit={onEdit}
        revalidatePath={revalidatePath}
        viewCount={viewCount}
        cartAddCount={cartAddCount}
        sectionOptions={sectionOptions}
      />
    );
  }
  // Owner directive 2026-12-02 · Cycle 5 · list variant.
  // When layoutMode === "list" the card renders as a compact
  // horizontal row with a left thumbnail; every section (quality
  // ribbon, competitor cell, supplier chip, landed cost, action
  // footer) remains present, per owner rule § 9 "these sections
  // must remain available in both Grid and List modes".
  const isList = layoutMode === "list";
  // Competitor-research editor is collapsed by default · opens inline
  // from the cell's "Edit research" button so admins do not have to
  // leave the inventory page.
  const [editingCompetitor, setEditingCompetitor] = React.useState(false);
  // Landed-cost + 45 % markup editor · collapsed by default. Opens
  // via the "Landed cost" chip so the admin can record cost + see the
  // recommended price without the form taking row space when idle.
  const [editingLanded, setEditingLanded] = React.useState(false);
  // Phase C · owner-sealed 2026-12-02 · bulk pricing intelligence
  // editor · collapsed by default. Admin-only per-tier cost + markup
  // + non-standard flag recorder. Opens via the "Bulk tiers" chip.
  const [editingBulkIntel, setEditingBulkIntel] = React.useState(false);
  // Phase D · owner-sealed 2026-12-02 · strip card clutter · the
  // quality-ribbon + competitor cell + landed/bulk summary chips (and
  // their inline editors) live behind an "Admin Details ▾" toggle so
  // the grid/list quick-decision top-fold matches the landscape card.
  // Pricing-Opportunity panel stays visible above the fold because it
  // IS the quick decision; everything else is admin-detail noise when
  // the admin is scanning a dense catalogue.
  const [adminOpen, setAdminOpen] = React.useState(false);
  const priceLabel =
    typeof p.pricePence === "number" && p.currency
      ? new Intl.NumberFormat("en-GB", {
          style: "currency",
          currency: p.currency,
        }).format(p.pricePence / 100)
      : "—";
  const categoryLabel =
    p.departmentId || p.categoryId
      ? `${p.departmentId ?? "—"} / ${p.categoryId ?? "—"}`
      : null;

  const statusBg =
    p.status === "live"
      ? HQ.liveBg
      : p.status === "draft"
      ? HQ.draftBg
      : HQ.archivedBg;
  const statusFg =
    p.status === "live"
      ? HQ.liveFg
      : p.status === "draft"
      ? HQ.draftFg
      : HQ.archivedFg;

  return (
    <li
      data-nex-hq-shop-all-product-row
      data-nex-product-id={p.id}
      data-nex-product-status={p.status}
      data-nex-product-is-pilot={p.isPilot ? "1" : "0"}
      data-nex-hq-product-layout={layoutMode}
      style={{
        // Owner directive 2026-12-02 · Cycle 5 · card layout.
        // In grid modes (4/3/2) the card stacks vertically with its
        // image on top. In list mode the card flips to a horizontal
        // row with the thumbnail on the left so a dense catalogue is
        // scannable without scrolling through full card bodies.
        display: "flex",
        flexDirection: isList ? "row" : "column",
        padding: 0,
        borderRadius: 12,
        border: `1px solid ${HQ.border}`,
        background: HQ.bgCard,
        overflow: "hidden",
        fontSize: 12.5,
        boxShadow: "0 2px 8px rgba(0,0,0,0.35)",
        color: HQ.inkPrimary,
      }}
    >
      {/* Image area · aspect-ratio tile with overlay pills so the admin
       *  can scan status without reading. Falls back to a dark charcoal
       *  placeholder when the product has no image_url yet. */}
      <div
        data-nex-hq-product-image-area
        style={{
          position: "relative",
          // List mode uses a fixed-width thumbnail so the card body
          // keeps ~85 % of the row for data, not image.
          width: isList ? 160 : "100%",
          flexShrink: 0,
          aspectRatio: isList ? "1 / 1" : "4 / 3",
          background: HQ.bgSurface,
          borderBottom: isList ? "none" : `1px solid ${HQ.borderSoft}`,
          borderRight: isList ? `1px solid ${HQ.borderSoft}` : "none",
        }}
      >
        {p.imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={p.imageUrl}
            alt={p.name ?? "Product image"}
            loading="lazy"
            data-nex-hq-product-image
            style={{
              position: "absolute",
              inset: 0,
              width: "100%",
              height: "100%",
              objectFit: "cover",
            }}
          />
        ) : (
          <div
            data-nex-hq-product-image-placeholder
            style={{
              position: "absolute",
              inset: 0,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              color: HQ.inkMuted,
              fontSize: 11,
              fontWeight: 700,
              letterSpacing: "0.14em",
              textTransform: "uppercase",
            }}
          >
            No image
          </div>
        )}
        <div
          style={{
            position: "absolute",
            top: 10,
            left: 10,
            right: 10,
            display: "flex",
            gap: 6,
            flexWrap: "wrap",
          }}
        >
          <span
            data-nex-product-status-pill
            style={{
              padding: "3px 10px",
              borderRadius: 999,
              fontSize: 10.5,
              fontWeight: 700,
              letterSpacing: 0.4,
              textTransform: "uppercase",
              background: statusBg,
              color: statusFg,
              boxShadow: "0 1px 3px rgba(0,0,0,0.3)",
            }}
          >
            {p.status}
          </span>
          {p.isPilot ? (
            <span
              data-nex-product-pilot-pill
              title="Pilot upload-process test row · not quality-approved"
              style={{
                padding: "3px 10px",
                borderRadius: 999,
                fontSize: 10.5,
                fontWeight: 700,
                letterSpacing: 0.4,
                textTransform: "uppercase",
                background: HQ.accent,
                color: HQ.accentInk,
                boxShadow: "0 1px 3px rgba(0,0,0,0.3)",
              }}
            >
              Pilot
            </span>
          ) : null}
        </div>
        {/* Owner directive 2026-12-02 Cycle 7 · traffic/cart badges.
            Bottom-right overlay on the image tile so an admin can scan
            the catalogue at a glance. Only rendered when the caller
            passes counts (dedicated products page does; legacy shop
            overview omits, so no visual noise there). Cart-add count
            is a `—` pending badge until the counter migration lands. */}
        {viewCount !== null || cartAddCount !== null ? (
          <div
            data-nex-hq-product-stat-badges
            style={{
              position: "absolute",
              bottom: 8,
              right: 8,
              display: "flex",
              gap: 6,
              flexWrap: "wrap",
              justifyContent: "flex-end",
            }}
          >
            {viewCount !== null ? (
              <span
                data-nex-hq-product-view-count-badge
                data-nex-hq-product-view-count={String(viewCount)}
                title={`${viewCount} product-page view${viewCount === 1 ? "" : "s"} in the last 30 days`}
                style={statBadgeStyle}
              >
                <span aria-hidden>👁</span>
                <span>{viewCount}</span>
              </span>
            ) : null}
            <span
              data-nex-hq-product-cart-add-badge
              data-nex-hq-product-cart-add-count={
                cartAddCount === null ? "pending" : String(cartAddCount)
              }
              title={
                cartAddCount === null
                  ? "Add-to-cart counter pending · server-side counter table not yet applied"
                  : `${cartAddCount} add-to-cart event${cartAddCount === 1 ? "" : "s"} in the last 30 days`
              }
              style={statBadgeStyle}
            >
              <span aria-hidden>🛒</span>
              <span>{cartAddCount === null ? "—" : cartAddCount}</span>
            </span>
          </div>
        ) : null}
      </div>

      {/* Card body */}
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          gap: 10,
          padding: "12px 14px 14px",
          flex: isList ? 1 : undefined,
          minWidth: 0,
        }}
      >
        <div style={{ display: "flex", flexDirection: "column", gap: 3 }}>
          <span
            data-nex-product-name
            style={{
              color: HQ.inkPrimary,
              fontWeight: 700,
              fontSize: 14,
              lineHeight: 1.3,
              overflow: "hidden",
              display: "-webkit-box",
              WebkitLineClamp: 2,
              WebkitBoxOrient: "vertical",
            }}
          >
            {p.name ?? p.id.slice(0, 8)}
          </span>
          {p.sku ? (
            <span
              data-nex-product-sku
              style={{
                color: HQ.inkDim,
                fontFamily: "ui-monospace, Menlo, monospace",
                fontSize: 11,
                letterSpacing: "0.03em",
              }}
            >
              {p.sku}
            </span>
          ) : null}
        </div>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 8,
          }}
        >
          <span
            style={{
              color: HQ.accent,
              fontWeight: 700,
              fontSize: 17,
              letterSpacing: "0.01em",
            }}
          >
            {priceLabel}
          </span>
          {categoryLabel ? (
            <span
              data-nex-product-category
              title={`Customer-facing category · ${p.departmentId ?? "?"} / ${p.categoryId ?? "?"}`}
              style={{
                padding: "3px 10px",
                borderRadius: 999,
                fontSize: 10.5,
                fontWeight: 600,
                background: HQ.bgSurface,
                color: HQ.inkBody,
                border: `1px solid ${HQ.borderSoft}`,
                fontFamily: "ui-monospace, Menlo, monospace",
                maxWidth: "70%",
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
              }}
            >
              {categoryLabel}
            </span>
          ) : null}
        </div>

        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            gap: 8,
            alignItems: "center",
          }}
        >
          <ProductListingLink productId={p.id} status={p.status} compact />
          <button
            type="button"
            onClick={onEdit}
            data-nex-hq-product-edit-link
            style={{
              padding: "5px 12px",
              borderRadius: 999,
              fontSize: 11,
              fontWeight: 700,
              letterSpacing: "0.04em",
              background: HQ.accentSoftBg,
              color: HQ.accent,
              border: `1px solid ${HQ.accentSoftBorder}`,
              cursor: "pointer",
              fontFamily: "inherit",
            }}
          >
            Edit product
          </button>
          {/* Phase D · Admin Details toggle · parity with landscape card.
              When closed, the clutter (quality ribbon · competitor cell +
              editor · landed summary + editor · bulk summary + editor) is
              hidden; the Pricing-Opportunity panel + commercial numbers
              remain so the quick decision stays above the fold. */}
          <button
            type="button"
            onClick={() => setAdminOpen((prev) => !prev)}
            data-nex-hq-grid-admin-toggle
            data-nex-hq-grid-admin-open={adminOpen ? "1" : "0"}
            aria-expanded={adminOpen}
            style={{
              padding: "5px 12px",
              borderRadius: 999,
              fontSize: 11,
              fontWeight: 700,
              letterSpacing: "0.04em",
              background: adminOpen ? HQ.bgElevated : HQ.bgTile,
              color: HQ.inkPrimary,
              border: `1px solid ${HQ.borderStrong}`,
              cursor: "pointer",
              fontFamily: "inherit",
            }}
          >
            {adminOpen ? "Admin Details ▴" : "Admin Details ▾"}
          </button>
        </div>

        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            gap: 8,
            alignItems: "center",
          }}
        >
          <SupplierSourceButton sku={p.sku} record={supplier} compact />
          {p.supplierEvidenceRef ? (
            <span
              data-nex-product-supplier-evidence-ref
              title="Internal supplier research record reference · admin only"
              style={{
                padding: "3px 10px",
                borderRadius: 999,
                fontSize: 10.5,
                fontWeight: 600,
                background: HQ.bgSurface,
                color: HQ.inkDim,
                border: `1px dashed ${HQ.borderStrong}`,
                fontFamily: "ui-monospace, Menlo, monospace",
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
                maxWidth: "100%",
              }}
            >
              ref: {p.supplierEvidenceRef}
            </span>
          ) : null}
        </div>

        {/* Owner directive 2026-12-02 · Pricing Opportunity panel stays
            above the fold · it IS the quick-decision summary (X-Rated
            recommended = landed × 1.45, cheapest verified competitor,
            verdict, delta). 45% markup is ALWAYS calculated from the
            approved landed cost — never from a competitor price.
            Never auto-changes `price_pence`. */}
        <PricingOpportunityPanel
          productId={p.id}
          landed={p.landedCost}
          actualPricePence={p.pricePence}
          research={p.competitorResearch}
        />

        {/* Phase D · Admin Details · collapsible below-fold. Hidden by
            default so the dense grid/list catalogue shows the
            quick-decision numbers at a glance; expanded on demand so
            the admin can edit research, landed cost, bulk tiers and
            inspect the quality ribbon without leaving the row. */}
        {adminOpen ? (
          <div
            data-nex-hq-grid-admin-details
            style={{
              display: "flex",
              flexDirection: "column",
              gap: 10,
              marginTop: 4,
              padding: "10px 12px",
              borderTop: `1px solid ${HQ.borderSoft}`,
              borderRadius: 8,
              background: HQ.bgPanel,
            }}
          >
            <CategoryMoveDropdown
              productId={p.id}
              currentSectionId={p.sectionId}
              sectionOptions={sectionOptions}
              revalidatePath={revalidatePath}
            />
            <QualityGateRibbon
              productId={p.id}
              spec={p.spec}
              category={readXratedCategory(p.spec)}
              revalidatePath={revalidatePath}
            />
            <CompetitorResearchCell
              product={{ id: p.id, name: p.name, spec: p.spec }}
              ourPricePence={p.pricePence}
              ourCurrency={p.currency}
              research={p.competitorResearch}
              onEdit={() => setEditingCompetitor((prev) => !prev)}
            />
            {editingCompetitor ? (
              <CompetitorResearchEditor
                productId={p.id}
                research={p.competitorResearch}
                revalidatePath={revalidatePath}
                onSaved={() => setEditingCompetitor(false)}
              />
            ) : null}

            {/* Landed cost · 45 % markup · HQ-only summary chip + editor.
                Never changes `price_pence` — invariant is enforced at
                the server-action boundary. */}
            <LandedCostSummary
              landed={p.landedCost}
              actualPricePence={p.pricePence}
              onToggleEdit={() => setEditingLanded((prev) => !prev)}
              isOpen={editingLanded}
            />
            {editingLanded ? (
              <LandedCostEditor
                productId={p.id}
                productName={p.name}
                actualPricePence={p.pricePence}
                landed={p.landedCost}
                revalidatePath={revalidatePath}
                onSaved={() => setEditingLanded(false)}
              />
            ) : null}

            {/* Phase C · Bulk pricing intelligence · summary + editor.
                Non-standard markups are always flagged clearly. Editor
                NEVER mutates `price_pence` nor buyer-facing wholesale
                tiers. */}
            <BulkPricingIntelSummary
              intel={p.bulkPricingIntel}
              onToggleEdit={() => setEditingBulkIntel((prev) => !prev)}
              isOpen={editingBulkIntel}
            />
            {editingBulkIntel ? (
              <BulkPricingIntelEditor
                productId={p.id}
                productName={p.name}
                singleItemLandedCostPence={p.landedCost.landedUnitCostPence}
                intel={p.bulkPricingIntel}
                revalidatePath={revalidatePath}
                onSaved={() => setEditingBulkIntel(false)}
              />
            ) : null}
          </div>
        ) : null}
      </div>
    </li>
  );
}

/** Compact chip-style summary for bulk pricing intelligence. Shows the
 *  count of recorded tiers + whether any carry a non-standard markup
 *  (owner rule: non-standard tiers must be flagged clearly, never
 *  silently substituted). Clicking opens the inline editor. */
function BulkPricingIntelSummary({
  intel,
  onToggleEdit,
  isOpen,
}: {
  intel: ShopProductRow["bulkPricingIntel"];
  onToggleEdit: () => void;
  isOpen: boolean;
}): React.JSX.Element {
  const tierCount = intel.tiers.length;
  const nonStandardCount = intel.tiers.filter(
    (t) => t.isNonStandardMarkup,
  ).length;
  const label =
    tierCount === 0
      ? "No bulk tiers recorded"
      : `${tierCount} tier${tierCount === 1 ? "" : "s"}${
          nonStandardCount > 0
            ? ` · ${nonStandardCount} non-standard markup`
            : ""
        }`;
  const toneBg = nonStandardCount > 0 ? HQ.reviewBg : HQ.bgSurface;
  const toneBorder = nonStandardCount > 0 ? HQ.reviewBorder : HQ.border;
  const toneFg = nonStandardCount > 0 ? HQ.reviewFg : HQ.inkBody;
  return (
    <div
      data-nex-hq-bulk-pricing-summary
      style={{
        marginTop: 6,
        padding: "6px 10px",
        borderRadius: 8,
        border: `1px solid ${toneBorder}`,
        background: toneBg,
        display: "flex",
        alignItems: "center",
        gap: 8,
        flexWrap: "wrap",
        fontSize: 11,
      }}
    >
      <span
        style={{
          fontSize: 10,
          fontWeight: 700,
          letterSpacing: "0.12em",
          textTransform: "uppercase",
          color: HQ.inkDim,
        }}
      >
        Bulk tiers
      </span>
      <span style={{ color: toneFg }}>{label}</span>
      <button
        type="button"
        onClick={onToggleEdit}
        data-nex-hq-bulk-pricing-toggle
        style={{
          marginLeft: "auto",
          background: HQ.bgTile,
          color: HQ.inkPrimary,
          border: `1px solid ${HQ.border}`,
          borderRadius: 6,
          padding: "2px 10px",
          fontSize: 11,
          cursor: "pointer",
        }}
      >
        {isOpen ? "Close" : tierCount === 0 ? "Add tiers" : "Edit tiers"}
      </button>
    </div>
  );
}

function LandedCostSummary({
  landed,
  actualPricePence,
  onToggleEdit,
  isOpen,
}: {
  landed: ShopProductRow["landedCost"];
  actualPricePence: number | null;
  onToggleEdit: () => void;
  isOpen: boolean;
}): React.JSX.Element {
  const hasData = hasLandedCostData(landed);
  const landedLabel =
    landed.landedUnitCostPence !== null
      ? new Intl.NumberFormat("en-GB", {
          style: "currency",
          currency: "GBP",
        }).format(landed.landedUnitCostPence / 100)
      : "—";
  const recLabel =
    landed.recommendedPricePence !== null
      ? new Intl.NumberFormat("en-GB", {
          style: "currency",
          currency: "GBP",
        }).format(landed.recommendedPricePence / 100)
      : "—";
  const markupPct =
    Number.isFinite(landed.markupPct) ? landed.markupPct : DEFAULT_MARKUP_PCT;
  // "Delta vs selling price" is informational only; actual price is
  // never updated by this flow.
  const delta =
    landed.recommendedPricePence !== null && actualPricePence !== null
      ? landed.recommendedPricePence - actualPricePence
      : null;
  const deltaLabel =
    delta !== null
      ? delta === 0
        ? "= selling"
        : `${delta > 0 ? "+" : "-"}${new Intl.NumberFormat("en-GB", {
            style: "currency",
            currency: "GBP",
          }).format(Math.abs(delta) / 100)}`
      : null;

  return (
    <div
      data-nex-hq-landed-cost-summary
      style={{
        marginTop: 6,
        padding: "8px 12px",
        borderRadius: 8,
        border: `1px solid ${HQ.border}`,
        background: HQ.bgSurface,
        display: "flex",
        alignItems: "center",
        gap: 8,
        flexWrap: "wrap",
        fontSize: 11,
      }}
    >
      <span
        style={{
          fontSize: 10,
          fontWeight: 700,
          letterSpacing: "0.12em",
          textTransform: "uppercase",
          color: HQ.inkDim,
        }}
      >
        Landed cost
      </span>
      {hasData ? (
        <>
          <span
            data-nex-hq-landed-cost-landed-label
            style={{ color: HQ.inkPrimary, fontWeight: 600 }}
          >
            {landedLabel}
          </span>
          <span style={{ color: HQ.inkDim }}>
            · {markupPct.toFixed(1)}% markup →
          </span>
          <span
            data-nex-hq-landed-cost-rec-label
            style={{ color: HQ.accent, fontWeight: 700 }}
          >
            {recLabel}
          </span>
          {landed.isProvisional ? (
            <span
              data-nex-hq-landed-cost-provisional-pill
              style={{
                padding: "1px 7px",
                borderRadius: 999,
                fontSize: 9,
                fontWeight: 700,
                letterSpacing: "0.08em",
                background: HQ.provisionalBg,
                color: HQ.provisionalFg,
                border: `1px solid ${HQ.provisionalBorder}`,
              }}
            >
              PROVISIONAL
            </span>
          ) : null}
          {deltaLabel ? (
            <span
              data-nex-hq-landed-cost-delta-label
              style={{ color: HQ.inkBody }}
              title="Recommended vs current selling price. Actual selling price is NEVER changed by this editor."
            >
              {deltaLabel}
            </span>
          ) : null}
        </>
      ) : (
        <span style={{ color: HQ.inkDim }}>Pending · no cost recorded</span>
      )}
      <button
        type="button"
        onClick={onToggleEdit}
        data-nex-hq-landed-cost-toggle
        style={{
          marginLeft: "auto",
          padding: "3px 12px",
          borderRadius: 999,
          fontSize: 10.5,
          fontWeight: 700,
          letterSpacing: "0.08em",
          textTransform: "uppercase",
          background: HQ.accentSoftBg,
          color: HQ.accent,
          border: `1px solid ${HQ.accentSoftBorder}`,
          cursor: "pointer",
          fontFamily: "inherit",
        }}
      >
        {isOpen ? "Close" : "Edit landed cost"}
      </button>
    </div>
  );
}

// Owner directive 2026-12-02 Cycle 7 · tiny stat badge for the image
// overlay (view count + add-to-cart count). Legible on both dark
// placeholder and photographic backgrounds via a semi-opaque charcoal
// scrim plus a soft outline.
const statBadgeStyle: React.CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  gap: 4,
  padding: "3px 8px",
  borderRadius: 999,
  fontSize: 10.5,
  fontWeight: 700,
  letterSpacing: "0.03em",
  background: "rgba(7, 21, 42, 0.78)",
  color: "#F2F5F8",
  border: "1px solid rgba(255, 255, 255, 0.18)",
  boxShadow: "0 1px 3px rgba(0, 0, 0, 0.45)",
  backdropFilter: "blur(4px)",
};
