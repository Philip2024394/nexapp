// src/lib/nex-native/catalogue/product-family-overrides.ts
//
// Owner directive 2026-11-30 · within a section that currently
// collapses to one lead card (see `COLLAPSE_SECTION_IDS` in
// `src/app/nex-native/cover/CoverCatalog.tsx`), a product may belong
// to one of several *families*. The storefront catalog must render
// one lead card PER FAMILY, not one lead card per section.
//
// This module is the SINGLE source of truth for which products are
// grouped into which family, and which product is the lead for each
// family. It is consumed by:
//   · `CoverCatalog.tsx` — to collapse the catalog grid
//   · `product/[productId]/page.tsx` — to scope sibling thumbnails
//
// Keeping both surfaces on the same map prevents the catalog and the
// detail page disagreeing about who is a sibling of whom.
//
// Shape: `productId → familyLeadId`. If a product has no entry it is
// treated as its own family (self-lead). A product whose id equals
// its mapped lead IS the lead of its family. Products that are NOT
// leads are hidden from the catalog entirely — they surface only as
// sibling thumbnails on the lead product's detail page.
//
// This file follows the slug-gated-override convention used by the
// x-rated storefront customisations (image / brand-strip / header
// overrides keyed to business UUIDs in-place). It is intentionally
// a hand-maintained map until an owner-approved migration adds a
// first-class `product_family_id` column to `nex_product`.

// X-Rated Tool Belts · Tool Safety Lanyards · 4 products, 2 families
// -------------------------------------------------------------------
//   Family A · "Safety Elastic Lanyards"  (lead XRTB-021)
//     · XRTB-021 Safety Elastic Lanyards          (self, LEAD)
//     · XRTB-022 Heavy-Duty Adjustable Safety Lanyard
//     · XRTB-023 Reflective Safety Lanyard
//
//   Family B · "Spiral Lanyards"           (lead XRTB-028)
//     · XRTB-028 Spiral Lanyards                  (self, LEAD)
//
// Catalog result in that section: TWO lead cards, Family A first,
// Family B second (see `PRODUCT_FAMILY_LEAD_ORDER` below).

const XRTB_021 = "2c482a4f-9592-4839-98e6-328c835a7bd0"; // Safety Elastic Lanyards (lead)
const XRTB_022 = "1d825bd4-da48-4742-9280-23adef79099b"; // Heavy-Duty Adjustable
const XRTB_023 = "0af41f0b-37d1-4efc-9c63-ef9be685a5cf"; // Reflective
const XRTB_028 = "99de662f-d17e-472f-b12e-9486db62e847"; // Spiral Lanyards (lead)

/**
 * Lookup: product id → family lead id.
 *
 * Products NOT present in the map are "self-families" (each product
 * is its own lead). Products present in the map but whose id does
 * NOT equal their mapped lead are hidden from the catalog.
 */
export const PRODUCT_FAMILY_LEAD_BY_PRODUCT_ID: ReadonlyMap<string, string> =
  new Map([
    // Safety Elastic Lanyards family
    [XRTB_021, XRTB_021],
    [XRTB_022, XRTB_021],
    [XRTB_023, XRTB_021],
    // Spiral Lanyards family (single member — kept explicit so the
    // catalog knows this product is its own lead, not a non-lead
    // variant of something else).
    [XRTB_028, XRTB_028],
  ]);

/**
 * Ordered list of family lead ids that should appear FIRST in their
 * section's catalog grid, in the order declared here. Cards NOT in
 * this list keep their native `created_at DESC` order and render
 * AFTER the declared leads.
 *
 * Applied via a stable sort over the final catalog result.
 */
export const PRODUCT_FAMILY_LEAD_ORDER: ReadonlyArray<string> = [
  XRTB_021, // Safety Elastic Lanyards · first
  XRTB_028, // Spiral Lanyards · second
];

/**
 * Convenience · resolve the family lead id for a product. Products
 * with no declared family are their own lead (self-family).
 */
export function resolveFamilyLeadId(productId: string): string {
  return PRODUCT_FAMILY_LEAD_BY_PRODUCT_ID.get(productId) ?? productId;
}
