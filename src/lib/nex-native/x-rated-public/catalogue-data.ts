// src/lib/nex-native/x-rated-public/catalogue-data.ts
//
// Owner directive 2026-12-05 · the single read-side helper for every
// /x-rated public page. Returns the business row + its live products
// + its sections, already grouped by section with family-lead
// collapse applied (owner rule: one lead card per family · non-lead
// siblings surface only on the lead product's detail page).
//
// Reuses the existing data layer so HQ edits appear on the public
// catalogue with zero code changes:
//   · business-service.getBusinessById(XRATED_BUSINESS_ID)
//   · product-service.listProductsByBusiness(id, "live")
//   · product-section-service.listSectionsByBusiness(id)
//   · catalogue/product-family-overrides for family grouping
//
// No DB writes · no cache beyond Next.js' request-scoped cache ·
// safe to call from a server component.

import "server-only";
import { getBusinessById } from "@/lib/nex-native/business-service";
import { listProductsByBusiness } from "@/lib/nex-native/product-service";
import { listSectionsByBusiness } from "@/lib/nex-native/product-section-service";
import type {
  NexBusinessRow,
  NexProductRow,
} from "@/lib/nex-native/types";
import type { NexProductSectionRow } from "@/lib/nex-native/product-section-service";
import {
  PRODUCT_FAMILY_LEAD_BY_PRODUCT_ID,
  PRODUCT_FAMILY_LEAD_ORDER,
  resolveFamilyLeadId,
} from "@/lib/nex-native/catalogue/product-family-overrides";
import { XRATED_BUSINESS_ID, XRATED_SECTION_COVER_IMAGE } from "./config";
import { resolveSectionDisplayName } from "./category-display-overrides";

export interface XRatedSection {
  readonly id: string;
  readonly name: string;
  readonly sortOrder: number;
  /** Lead products shown on this section's category page (one card
   *  per family · non-lead family members hidden). */
  readonly leadProducts: ReadonlyArray<NexProductRow>;
  /** Every product in this section · live-only. Used by the family
   *  detail page to resolve siblings and by the search page. */
  readonly allProducts: ReadonlyArray<NexProductRow>;
  /** Image resolved for this section's cover tile: (a) override from
   *  XRATED_SECTION_COVER_IMAGE, else (b) first lead product image,
   *  else (c) null (caller renders a placeholder). */
  readonly coverImageUrl: string | null;
}

export interface XRatedCatalogue {
  readonly business: NexBusinessRow | null;
  readonly sections: ReadonlyArray<XRatedSection>;
  /** Flat list of every live product in the business · used by the
   *  home page "Featured products" rail and the search page. */
  readonly allProducts: ReadonlyArray<NexProductRow>;
  /** Flat list of every family lead across the whole catalogue · the
   *  home page shows a few of these as "Featured products". */
  readonly allLeadProducts: ReadonlyArray<NexProductRow>;
}

/** Sort a list of products so declared family leads appear first in
 *  their declared order and everything else keeps its natural order. */
function sortWithFamilyLeadsFirst(
  products: ReadonlyArray<NexProductRow>,
): NexProductRow[] {
  const leadRank = new Map<string, number>();
  PRODUCT_FAMILY_LEAD_ORDER.forEach((id, i) => leadRank.set(id, i));
  const withIndex = products.map((p, i) => ({ p, i }));
  withIndex.sort((a, b) => {
    const ra = leadRank.get(a.p.id);
    const rb = leadRank.get(b.p.id);
    if (ra !== undefined && rb !== undefined) return ra - rb;
    if (ra !== undefined) return -1;
    if (rb !== undefined) return 1;
    return a.i - b.i;
  });
  return withIndex.map((x) => x.p);
}

/** Collapse a product list to its declared family leads (one card
 *  per family). Products whose id is NOT equal to their family lead
 *  id are hidden; products not present in the overrides map are
 *  self-leads and always included. */
function collapseToFamilyLeads(
  products: ReadonlyArray<NexProductRow>,
): NexProductRow[] {
  return products.filter((p) => {
    const lead = resolveFamilyLeadId(p.id);
    return lead === p.id;
  });
}

/** Load the whole X-Rated catalogue. Always safe to call from a
 *  server component · never throws on empty data; returns `business:
 *  null` when the business row is missing so the home page can show
 *  a graceful "Catalogue not yet available" message. */
export async function loadXRatedCatalogue(): Promise<XRatedCatalogue> {
  const [business, products, sections] = await Promise.all([
    getBusinessById(XRATED_BUSINESS_ID).catch(() => null),
    listProductsByBusiness(XRATED_BUSINESS_ID, "live").catch(
      () => [] as NexProductRow[],
    ),
    listSectionsByBusiness(XRATED_BUSINESS_ID).catch(
      () => [] as NexProductSectionRow[],
    ),
  ]);

  const byId = new Map<string, NexProductRow>();
  products.forEach((p) => byId.set(p.id, p));

  // Index products by section_id (null → "All Products" virtual
  // section rendered at the end of the list).
  const productsBySection = new Map<string, NexProductRow[]>();
  const unsectioned: NexProductRow[] = [];
  for (const p of products) {
    if (p.section_id) {
      const arr = productsBySection.get(p.section_id) ?? [];
      arr.push(p);
      productsBySection.set(p.section_id, arr);
    } else {
      unsectioned.push(p);
    }
  }

  const sectionBlocks: XRatedSection[] = sections.map((s) => {
    const all = productsBySection.get(s.id) ?? [];
    const leadsSorted = sortWithFamilyLeadsFirst(collapseToFamilyLeads(all));
    const override = XRATED_SECTION_COVER_IMAGE[s.id] ?? null;
    const firstLeadImage = leadsSorted.find((p) => p.image_url)?.image_url ?? null;
    return {
      id: s.id,
      name: resolveSectionDisplayName(s.name),
      sortOrder: s.sort_order,
      leadProducts: leadsSorted,
      allProducts: all,
      coverImageUrl: override ?? firstLeadImage,
    };
  });

  // Append an "All Products" virtual section when there are
  // unsectioned products so the catalogue remains complete.
  if (unsectioned.length > 0) {
    const leadsSorted = sortWithFamilyLeadsFirst(collapseToFamilyLeads(unsectioned));
    sectionBlocks.push({
      id: "__all__",
      name: "All Products",
      sortOrder: 999999,
      leadProducts: leadsSorted,
      allProducts: unsectioned,
      coverImageUrl: leadsSorted.find((p) => p.image_url)?.image_url ?? null,
    });
  }

  // Global lead products across every section · for the home page.
  const allLeads = sortWithFamilyLeadsFirst(collapseToFamilyLeads(products));

  return {
    business,
    sections: sectionBlocks,
    allProducts: products,
    allLeadProducts: allLeads,
  };
}

/** Look up a single section by id (including the virtual "__all__"). */
export function findSection(
  catalogue: XRatedCatalogue,
  sectionId: string,
): XRatedSection | null {
  return catalogue.sections.find((s) => s.id === sectionId) ?? null;
}

/** Resolve a product id to the family-lead + its siblings. Used by
 *  the product detail page to show related products. */
export interface FamilyGroup {
  readonly lead: NexProductRow;
  readonly siblings: ReadonlyArray<NexProductRow>;
}

export function resolveFamily(
  catalogue: XRatedCatalogue,
  productId: string,
): FamilyGroup | null {
  const byId = new Map<string, NexProductRow>();
  catalogue.allProducts.forEach((p) => byId.set(p.id, p));
  const product = byId.get(productId);
  if (!product) return null;
  const leadId = resolveFamilyLeadId(productId);
  const lead = byId.get(leadId) ?? product;
  const siblings = catalogue.allProducts.filter((p) => {
    return p.id !== lead.id && resolveFamilyLeadId(p.id) === lead.id;
  });
  return { lead, siblings };
}

/** Case-insensitive substring search across name + description +
 *  SKU + spec. Used by the search page. Returns products in the
 *  original catalogue order. */
export function searchProducts(
  catalogue: XRatedCatalogue,
  query: string,
): ReadonlyArray<NexProductRow> {
  const q = query.trim().toLowerCase();
  if (!q) return catalogue.allLeadProducts;
  return catalogue.allLeadProducts.filter((p) => {
    const hay = [
      p.name ?? "",
      p.description ?? "",
      p.sku ?? "",
      JSON.stringify(p.spec ?? {}),
    ]
      .join(" ")
      .toLowerCase();
    return hay.includes(q);
  });
}

export { PRODUCT_FAMILY_LEAD_BY_PRODUCT_ID };
