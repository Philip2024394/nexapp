"use client";

// src/app/nex-native/cover/CoverCatalog.tsx
//
// Category Tabs + Pagination · sealed 2026-09-30 · updated 2026-09-30.
// -----------------------------------------------------------------------------
// Drop-in replacement for <CoverProductGrid> that renders the shop's
// one-word category tabs above a filtered, paginated grid.
//
// Doctrine (see category_tabs_doctrine_2026_09_30.md):
//   · 0-1 sections  → tab bar hidden (tabs primitive returns null)
//   · 2-3 sections  → up to 3 tabs · NO "All" tab · FIRST tab is
//     highlighted on arrival (founder direction 2026-09-30) · tap
//     the highlighted tab to clear the filter (shows every product)
//   · Uncategorised (section_id === null) → visible when no tab active
//
// Pagination (founder direction 2026-09-30):
//   · pageSize defaults to 4 cards per page
//   · Controls beneath the grid: [← prev] [1] [2] [3] [next →]
//   · Auto-hidden when the filtered result fits on one page
//   · Changing the active tab resets to page 1

import * as React from "react";
import { useSearchParams } from "next/navigation";
import {
  ALL_TAB_ID,
  CoverCategoryTabs,
  CoverProductGrid,
  type CoverProduct,
  type CoverSection,
} from "./primitives";
import {
  PRODUCT_FAMILY_LEAD_BY_PRODUCT_ID,
  PRODUCT_FAMILY_LEAD_ORDER,
} from "@/lib/nex-native/catalogue/product-family-overrides";
import {
  isSupportedCurrency,
  type ShopCurrencyCode,
} from "@/lib/nex-native/shop-locale/data";
import { useShopLocale } from "@/lib/nex-native/shop-locale/locale-context";

// Owner directive 2026-12-01 · landing overview helper · lowest minor
// price across a section (null if the section has no priced products).
function minPriceInSection(
  products: CoverProduct[],
  sectionId: string,
): { pence: number; currency: string } | null {
  let best: { pence: number; currency: string } | null = null;
  for (const p of products) {
    if (p.section_id !== sectionId) continue;
    if (typeof p.price_pence !== "number") continue;
    if (best === null || p.price_pence < best.pence) {
      best = { pence: p.price_pence, currency: p.currency };
    }
  }
  return best;
}

// Owner directive 2026-12-01 · landing overview helper · count of
// DECLARED family leads within a section (what the owner called
// "variants" · e.g. Tool Safety Lanyards has 2 declared families:
// Safety Elastic + Spiral). Sections with no declared families → 0.
function declaredVariantCount(
  products: CoverProduct[],
  sectionId: string,
): number {
  const leads = new Set<string>();
  for (const p of products) {
    if (p.section_id !== sectionId) continue;
    const lead = PRODUCT_FAMILY_LEAD_BY_PRODUCT_ID.get(p.id);
    if (lead !== undefined) leads.add(lead);
  }
  return leads.size;
}

function productCountInSection(
  products: CoverProduct[],
  sectionId: string,
): number {
  let n = 0;
  for (const p of products) if (p.section_id === sectionId) n++;
  return n;
}

// Inline currency formatter · parallels the private `formatMoney` in
// primitives.tsx so this file does not reach across the primitive
// boundary for one small helper. Shop locale context (when present)
// takes precedence and converts to the buyer's preferred currency.
function formatMoneyLocal(currency: string, minor: number): string {
  const c = currency.toUpperCase();
  if (c === "IDR") {
    return `Rp ${Math.round(minor / 100).toLocaleString("id-ID")}`;
  }
  const sym = c === "GBP" ? "£" : c === "USD" ? "$" : c === "EUR" ? "€" : `${c} `;
  return `${sym}${(minor / 100).toFixed(2)}`;
}

// ─── Landing category card · one per section · owner-authorised 2026-12-01 ──
//
// Visual intent: reuse the Template 15 editorial look (large square
// image on the LEFT · text column on the RIGHT) so the landing feels
// native to the same catalog it drills into. Content differs from the
// product-card analogue:
//   · title  = category name (section name), not product name
//   · sub    = "N variants · from £X" (owner shorthand for how much
//               range sits behind this one card)
//   · CTA    = consistent "View range →" so every card reads the same
//   · whole card is a button → calls onOpen(sectionId) which sets the
//     parent layout's categoryId and flips to the per-section grid.
function CoverCategoryLandingCard({
  section,
  representative,
  allProducts,
  onOpen,
}: {
  section: CoverSection;
  representative: CoverProduct;
  allProducts: CoverProduct[];
  onOpen: (sectionId: string) => void;
}): React.JSX.Element {
  const locale = useShopLocale();
  const variants = declaredVariantCount(allProducts, section.id);
  const products = productCountInSection(allProducts, section.id);
  const best = minPriceInSection(allProducts, section.id);
  const fromCode: ShopCurrencyCode | null =
    best && isSupportedCurrency(best.currency)
      ? (best.currency.toUpperCase() as ShopCurrencyCode)
      : null;
  const minPriceLabel =
    best !== null
      ? locale && fromCode
        ? locale.formatPrice(best.pence, fromCode).display
        : formatMoneyLocal(best.currency, best.pence)
      : null;

  const subtitleParts: string[] = [];
  if (variants >= 2) {
    subtitleParts.push(`${variants} variants`);
  } else if (products >= 2) {
    subtitleParts.push(`${products} products`);
  }
  if (minPriceLabel) subtitleParts.push(`from ${minPriceLabel}`);
  const subtitle = subtitleParts.join(" · ");

  // Owner directive 2026-12-01 (third pass) · "revert to original
  // appearance listing but for category can have header name above
  // image and smaller under". Match the Template 15 editorial product
  // card (CoverProductCard · variant=landscape + textOnly) exactly:
  //   · no card chrome (transparent background, no border)
  //   · full-width <img> with natural aspect ratio + 16px rounded corners
  //   · 16px bottom padding + hairline divider between stacked cards
  //
  // Differences vs product card:
  //   · category NAME sits ABOVE the image (header, bold, slightly
  //     bigger than the product-card name that sits under the image)
  //   · smaller meta line UNDER the image: "N variants · from £X ·
  //     View range →" in muted text (no product name, no description,
  //     no price pill)
  return (
    <button
      type="button"
      onClick={() => onOpen(section.id)}
      aria-label={`Open ${section.name} range`}
      data-nex-cover-category-landing-card
      style={{
        display: "block",
        width: "100%",
        padding: "0 0 16px 0",
        marginBottom: 16,
        background: "transparent",
        border: "none",
        borderBottom: "1px solid rgba(255,255,255,0.14)",
        borderRadius: 0,
        cursor: "pointer",
        textAlign: "left",
        color: "#000000",
        fontFamily: "inherit",
      }}
    >
      {/* Header · category name above the image */}
      <div
        style={{
          padding: "0 2px 8px 2px",
          fontSize: 17,
          fontWeight: 900,
          lineHeight: 1.2,
          color: "#000000",
          overflow: "hidden",
          textOverflow: "ellipsis",
          whiteSpace: "nowrap",
        }}
      >
        {section.name}
      </div>
      {/* Image · same natural-aspect behaviour as the product card */}
      {representative.image_url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={representative.image_url}
          alt=""
          style={{
            display: "block",
            width: "100%",
            height: "auto",
            borderRadius: 16,
          }}
        />
      ) : (
        <div
          aria-hidden
          style={{
            width: "100%",
            aspectRatio: "1 / 1",
            borderRadius: 16,
            background:
              "linear-gradient(135deg, var(--nex-accent-faint), var(--nex-panel))",
          }}
        />
      )}
      {/* Smaller text under the image */}
      <div
        style={{
          padding: "8px 2px 0 2px",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 10,
        }}
      >
        {subtitle ? (
          <div
            style={{
              fontSize: 12,
              fontWeight: 600,
              color: "rgba(0,0,0,0.65)",
              lineHeight: 1.3,
              overflow: "hidden",
              textOverflow: "ellipsis",
              whiteSpace: "nowrap",
            }}
          >
            {subtitle}
          </div>
        ) : (
          <span aria-hidden style={{ flex: 1 }} />
        )}
        <span
          style={{
            fontSize: 11,
            fontWeight: 900,
            letterSpacing: "0.04em",
            textTransform: "uppercase",
            color: "#FF7A00",
            whiteSpace: "nowrap",
          }}
        >
          View range →
        </span>
      </div>
    </button>
  );
}

export function CoverCatalog({
  sections,
  products,
  peerAccountId,
  columns = 2,
  pageSize,
  variant = "grid",
  brandStripUrl = null,
  textOnly = false,
  hideTabs = false,
  controlledActiveId,
  onActiveIdChange,
  collapseAllSections = false,
}: {
  sections: CoverSection[];
  products: CoverProduct[];
  peerAccountId: string;
  columns?: 1 | 2 | 3;
  /** Cards per page in the paginated grid. Default 4 for grid variant
   *  · 8 for landscape variant (owner directive 2026-11-28 · bumped
   *  from the original 6 so Template 11 / 15 landscape templates fit
   *  exactly 8 product cards per page) · 6 for round variant (founder
   *  direction 2026-09-30 · 3x2 · reads calmer than a 3x3 wall on a
   *  phone screen). */
  pageSize?: number;
  /** Founder direction 2026-09-30 · "landscape" forces single-column
   *  horizontal cards (Template 11) · "round" forces 3-column circle
   *  cards (Template 14). */
  variant?: "grid" | "landscape" | "round";
  /** Owner directive 2026-11-28 · vertical brand-strip image forwarded
   *  to each landscape card. Used by Template 15
   *  (product_hero_landscape). Null = no strip. */
  brandStripUrl?: string | null;
  /** Owner directive 2026-11-28 (second pass) · when true AND variant
   *  === "landscape", each card hides its brand strip + product image
   *  and paints a light-gray surface behind the text column. Template 15
   *  uses this to become a pure name/description/price row. */
  textOnly?: boolean;
  /** Owner directive 2026-11-28 (third pass) · when true, suppress the
   *  internal category select so the parent layout can render its own
   *  category control (e.g. Template 15's orange-on-black dropdown)
   *  and still drive the grid filter via controlledActiveId. */
  hideTabs?: boolean;
  /** Owner directive 2026-11-28 (third pass) · when present, the
   *  active section filter is driven by the parent. Pair with
   *  onActiveIdChange so tab + pagination state stay in sync. */
  controlledActiveId?: string;
  onActiveIdChange?: (id: string) => void;
  /** Owner directive 2026-12-01 · when true AND no category filter is
   *  active (activeId is empty / "all"), every section is treated as
   *  collapsible so the catalog emits ONE representative card per
   *  section (the first product in that section). Picking a category
   *  via the dropdown/tabs restores the full per-product grid for
   *  that section. Used by X-Rated Tool Belts's landing-overview
   *  behaviour. Off by default so other shops are unaffected. */
  collapseAllSections?: boolean;
}): React.JSX.Element {
  const effectivePageSize =
    pageSize ??
    (variant === "landscape"
      ? 8
      : variant === "round"
        ? 6
        : 4);
  // Founder direction 2026-09-30 · FIRST tab active on arrival · not
  // empty. Buyer lands filtered to the seller's first category, sees
  // its underline, taps it again (toggle) if they want to see all.
  const firstSectionId = React.useMemo(() => {
    if (sections.length === 0) return "";
    const ordered = [...sections].sort(
      (a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0),
    );
    return ordered[0].id;
  }, [sections]);

  // Owner directive 2026-10-22 · Ask-Seller slice 4 · deep-link return
  // from a shared product message. When ?product=<id> is present on
  // the shop URL AND the product exists in this catalog, auto-select
  // the section tab + page so the buyer lands with that product in
  // view. Honest-null: unknown id falls through to the normal first-
  // tab default · no error. Buyer can still change tabs after arrival.
  const searchParams = useSearchParams();
  const highlightProductId = searchParams?.get("product") ?? null;

  const highlightProduct = React.useMemo(() => {
    if (!highlightProductId) return null;
    return products.find((p) => p.id === highlightProductId) ?? null;
  }, [highlightProductId, products]);

  // When a highlight product is found, start on its section tab.
  // Section id may be null (uncategorised) · falls back to firstSectionId
  // so the catalog never opens filter-less with uncategorised hidden.
  const initialActiveId = React.useMemo(() => {
    if (highlightProduct?.section_id) return highlightProduct.section_id;
    return firstSectionId;
  }, [highlightProduct, firstSectionId]);

  const [uncontrolledActiveId, setUncontrolledActiveId] =
    React.useState<string>(initialActiveId);
  // Owner directive 2026-11-28 (third pass) · when the parent passes
  // controlledActiveId, that value drives the filter and we forward
  // every change up via onActiveIdChange. Keeps internal state as a
  // fallback for untouched templates.
  const isControlled = typeof controlledActiveId === "string";
  const activeId = isControlled
    ? (controlledActiveId as string)
    : uncontrolledActiveId;
  const [page, setPage] = React.useState(0);

  // Reset to page 1 whenever the filter changes.
  React.useEffect(() => {
    setPage(0);
  }, [activeId]);

  // Owner directive 2026-11-29 (fourth pass) · collapse applies PER
  // SECTION, not globally. Sections that hold multiple variants of
  // the same product (e.g. Tool Safety Lanyards · Lifting Bags)
  // render as ONE lead card in the catalog; the other variants
  // surface as a thumbnail strip on the lead card's detail page.
  // Sections that hold distinct products (e.g. Scaffolders Rig
  // Belts) keep showing every product as its own card.
  //
  // Until a `collapse_to_lead boolean` column lands on
  // `nex_product_section` (future owner-approved migration) the
  // collapse list is a hardcoded set of section UUIDs, same slug-
  // gated-override pattern already in use for product image /
  // brand-strip / header-logo overrides in `[businessSlug]/page.tsx`.
  //
  // To collapse a new section: add its uuid here. To uncollapse:
  // remove it. Non-X-Rated shops are unaffected because their
  // section ids are not in this set.
  const COLLAPSE_SECTION_IDS: ReadonlySet<string> = React.useMemo(
    () =>
      new Set<string>([
        // X-Rated Tool Belts · Tool Safety Lanyards
        "bcfe269f-e387-4a53-a489-1c01ab5db9bc",
        // X-Rated Tool Belts · Lifting Bags
        "93152dfc-6b3a-4caa-a029-7096e9a3c9fc",
      ]),
    [],
  );

  const filtered = React.useMemo(() => {
    const isAllTab = activeId === "" || activeId === ALL_TAB_ID;
    let sectionScope = isAllTab
      ? products
      : products.filter((p) => p.section_id === activeId);
    // Owner directive 2026-12-01 · on the landing overview (one card
    // per section), prefer the DECLARED family lead over whichever
    // product happens to come first in `created_at DESC` order. For
    // Tool Safety Lanyards this guarantees "Safety Elastic Lanyards"
    // (XRTB-021) wins the single-card slot instead of the other family
    // (Spiral) or a non-lead variant that may happen to be newer.
    if (collapseAllSections && isAllTab) {
      sectionScope = sectionScope.slice().sort((a, b) => {
        const aLead = PRODUCT_FAMILY_LEAD_BY_PRODUCT_ID.get(a.id);
        const bLead = PRODUCT_FAMILY_LEAD_BY_PRODUCT_ID.get(b.id);
        const aIsLead = aLead !== undefined && aLead === a.id;
        const bIsLead = bLead !== undefined && bLead === b.id;
        if (aIsLead && !bIsLead) return -1;
        if (!aIsLead && bIsLead) return 1;
        const aIdx = PRODUCT_FAMILY_LEAD_ORDER.indexOf(a.id);
        const bIdx = PRODUCT_FAMILY_LEAD_ORDER.indexOf(b.id);
        const aRank = aIdx === -1 ? Number.POSITIVE_INFINITY : aIdx;
        const bRank = bIdx === -1 ? Number.POSITIVE_INFINITY : bIdx;
        return aRank - bRank;
      });
    }
    // Owner directive 2026-11-30 · within a collapsed section a
    // product may belong to one of several families. The catalog
    // shows one card per family (not per section):
    //   · If the product has a declared family lead, emit ONLY the
    //     lead itself; non-lead family members are hidden from the
    //     catalog (they surface as sibling thumbnails on the lead's
    //     product detail page).
    //   · If the product has no declared family, fall back to the
    //     original per-section collapse (one card per section).
    //
    // Owner directive 2026-12-01 · when `collapseAllSections` is on
    // AND the buyer is on the landing (no category active), treat
    // EVERY section as collapsible so the home page shows one
    // representative card per section (e.g. X-Rated Tool Belts).
    // Section-specific filter selections still render the full set.
    const shouldCollapseSection = (sectionId: string | null | undefined): boolean => {
      if (!sectionId) return false;
      if (COLLAPSE_SECTION_IDS.has(sectionId)) return true;
      if (collapseAllSections && isAllTab) return true;
      return false;
    };
    const emittedGroupKeys = new Set<string>();
    const result: CoverProduct[] = [];
    for (const p of sectionScope) {
      if (collapseAllSections && isAllTab && p.section_id) {
        // Owner directive 2026-12-01 · landing overview takes
        // precedence over family collapse · strictly one card per
        // section regardless of declared family leads. Prevents two
        // lanyard cards (Safety Elastic + Spiral) appearing on the
        // landing just because the section carries two families.
        const key = `section:${p.section_id}`;
        if (emittedGroupKeys.has(key)) continue;
        emittedGroupKeys.add(key);
      } else if (p.section_id && shouldCollapseSection(p.section_id)) {
        const declaredLead = PRODUCT_FAMILY_LEAD_BY_PRODUCT_ID.get(p.id);
        if (declaredLead !== undefined) {
          // Declared family · emit only the lead
          if (p.id !== declaredLead) continue;
          const key = `family:${declaredLead}`;
          if (emittedGroupKeys.has(key)) continue;
          emittedGroupKeys.add(key);
        } else {
          // Legacy per-section collapse · one card per section
          const key = `section:${p.section_id}`;
          if (emittedGroupKeys.has(key)) continue;
          emittedGroupKeys.add(key);
        }
      }
      result.push(p);
    }
    // Owner directive 2026-12-01 · landing overview (one card per
    // section) sorts cards by SECTION sort_order so the categories
    // appear in the owner-authored order (Scaffolders Rig Belts →
    // Tool Safety Lanyards → Lifting Bags → Tool Rig Bag → …). This
    // takes precedence over the family-lead sort below because on
    // landing we only have one card per section and we want section
    // order, not family order.
    if (collapseAllSections && isAllTab) {
      const sectionSortOrder = new Map<string, number>();
      sections.forEach((s, i) => {
        sectionSortOrder.set(s.id, s.sort_order ?? i);
      });
      const sectionRank = (p: CoverProduct) =>
        p.section_id !== null && p.section_id !== undefined
          ? (sectionSortOrder.get(p.section_id) ?? Number.POSITIVE_INFINITY)
          : Number.POSITIVE_INFINITY;
      result.sort((a, b) => sectionRank(a) - sectionRank(b));
      return result;
    }
    // Owner directive 2026-11-30 · stable-sort declared family leads
    // to the front of the list in the declared order. Non-declared
    // cards keep their native `created_at DESC` order and render
    // after declared leads.
    const indexOf = (id: string) => {
      const i = PRODUCT_FAMILY_LEAD_ORDER.indexOf(id);
      return i === -1 ? Number.POSITIVE_INFINITY : i;
    };
    result.sort((a, b) => indexOf(a.id) - indexOf(b.id));
    return result;
  }, [activeId, products, sections, COLLAPSE_SECTION_IDS, collapseAllSections]);

  // Owner directive 2026-10-22 · Ask-Seller slice 4 · after the filter
  // resolves, advance the page to the one containing the highlighted
  // product so the buyer doesn't land on page 1 of a long catalog.
  // Guarded: only fires once per highlight id change · depends on the
  // filtered list stabilising first (hence running after filter memo).
  React.useEffect(() => {
    if (!highlightProductId) return;
    const idx = filtered.findIndex((p) => p.id === highlightProductId);
    if (idx < 0) return;
    const targetPage = Math.floor(idx / effectivePageSize);
    setPage(targetPage);
  }, [highlightProductId, filtered, effectivePageSize]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / effectivePageSize));
  const safePage = Math.min(page, totalPages - 1);
  const start = safePage * effectivePageSize;
  const visible = filtered.slice(start, start + effectivePageSize);

  // Owner directive 2026-12-01 · landing-overview render mode. When the
  // flagship landing is active (one representative row per section),
  // switch the grid for a stack of CoverCategoryLandingCard buttons so
  // each row reads as a category tile ("Scaffolders Rig Belts · 2
  // variants · from £24.99 · View range →") instead of a single
  // product's name/description/price. Tapping a card forwards the
  // section id via onActiveIdChange so the parent flips the catalog
  // into the per-section grid using the existing landscape card.
  const isAllTabForRender = activeId === "" || activeId === ALL_TAB_ID;
  const landingMode = collapseAllSections && isAllTabForRender;
  const sectionById = React.useMemo(() => {
    const m = new Map<string, CoverSection>();
    for (const s of sections) m.set(s.id, s);
    return m;
  }, [sections]);
  const openSection = React.useCallback(
    (sectionId: string) => {
      if (isControlled) {
        onActiveIdChange?.(sectionId);
      } else {
        setUncontrolledActiveId(sectionId);
      }
    },
    [isControlled, onActiveIdChange],
  );

  const handleTabSelect = React.useCallback(
    (nextId: string) => {
      // Toggle: tapping the highlighted tab clears the filter so the
      // buyer can see every product without needing an "All" tab.
      const resolved = activeId === nextId ? "" : nextId;
      if (isControlled) {
        onActiveIdChange?.(resolved);
      } else {
        setUncontrolledActiveId(resolved);
      }
    },
    [activeId, isControlled, onActiveIdChange],
  );

  return (
    <div>
      {!hideTabs && (
        <CoverCategoryTabs
          sections={sections}
          activeId={activeId}
          onSelect={handleTabSelect}
        />
      )}
      {landingMode ? (
        <div
          data-nex-cover-category-landing
          style={{
            display: "grid",
            gridTemplateColumns: "minmax(0, 1fr)",
            gap: 0,
          }}
        >
          {visible.map((p) => {
            const section = p.section_id ? sectionById.get(p.section_id) : null;
            if (!section) return null;
            return (
              <CoverCategoryLandingCard
                key={section.id}
                section={section}
                representative={p}
                allProducts={products}
                onOpen={openSection}
              />
            );
          })}
        </div>
      ) : (
        <CoverProductGrid
          products={visible}
          peerAccountId={peerAccountId}
          columns={columns}
          activeSectionId={ALL_TAB_ID}
          variant={variant}
          brandStripUrl={brandStripUrl}
          textOnly={textOnly}
        />
      )}
      {totalPages > 1 && (
        <Pagination
          page={safePage}
          totalPages={totalPages}
          onSelect={setPage}
        />
      )}
    </div>
  );
}

// ─── Pagination controls · themed via CSS vars ──────────────────────

function Pagination({
  page,
  totalPages,
  onSelect,
}: {
  page: number;
  totalPages: number;
  onSelect: (page: number) => void;
}) {
  const canPrev = page > 0;
  const canNext = page < totalPages - 1;

  /* Owner directive 2026-11-06 · "each template shop must have
     page previous and back and page count for template displaying".
     The numbered-pills row was dropped in favour of a compact
     "Page X of Y" readout between the arrows · same semantics,
     same tap targets, less pixel chrome on narrow shop surfaces. */

  return (
    <div
      role="navigation"
      aria-label="Product pages"
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        gap: 10,
        marginTop: 18,
      }}
    >
      <PageArrow
        direction="prev"
        disabled={!canPrev}
        onClick={() => canPrev && onSelect(page - 1)}
      />
      <span
        aria-live="polite"
        style={{
          display: "inline-flex",
          alignItems: "baseline",
          gap: 6,
          padding: "6px 14px",
          fontFamily: "var(--nex-font-body, inherit)",
          fontSize: 12,
          fontWeight: 800,
          letterSpacing: "0.08em",
          textTransform: "uppercase",
          color: "var(--nex-text)",
          background: "rgba(0,0,0,0.35)",
          borderRadius: 999,
          border: "1px solid var(--nex-accent-soft, rgba(198,161,91,0.35))",
        }}
      >
        <span style={{ color: "var(--nex-accent)", fontSize: 14 }}>
          {page + 1}
        </span>
        <span style={{ opacity: 0.6 }}>/</span>
        <span>{totalPages}</span>
      </span>
      <PageArrow
        direction="next"
        disabled={!canNext}
        onClick={() => canNext && onSelect(page + 1)}
      />
    </div>
  );
}

function PageArrow({
  direction,
  disabled,
  onClick,
}: {
  direction: "prev" | "next";
  disabled: boolean;
  onClick: () => void;
}) {
  // Founder direction 2026-09-30 · arrow chevrons render in solid black
  // so they stand off the accent-tinted pagination row · matches the
  // higher-contrast affordance the founder wants for the prev/next
  // controls (numbered pills stay accent-coloured for the active state).
  return (
    <button
      type="button"
      aria-label={direction === "prev" ? "Previous page" : "Next page"}
      onClick={onClick}
      disabled={disabled}
      style={{
        appearance: "none",
        width: 34,
        height: 34,
        borderRadius: "50%",
        border: "none",
        // Founder direction 2026-09-30 · black-filled arrow button
        // with the theme accent painting the chevron itself. Under
        // Pink Dream that's pink arrows on a black circle · under
        // any other theme the arrow adopts that theme's accent (ONE
        // NEX IDENTITY doctrine · single visual language flows
        // through every cover surface).
        background: "#000000",
        color: "var(--nex-accent, #FF3F9F)",
        fontFamily: "var(--nex-font-body, inherit)",
        fontSize: 18,
        fontWeight: 800,
        cursor: disabled ? "not-allowed" : "pointer",
        opacity: disabled ? 0.35 : 1,
        display: "grid",
        placeItems: "center",
        transition: "opacity 140ms ease",
        boxShadow:
          "0 2px 6px rgba(0,0,0,0.4), 0 0 0 1px rgba(0,0,0,0.6)",
      }}
    >
      {direction === "prev" ? "‹" : "›"}
    </button>
  );
}
