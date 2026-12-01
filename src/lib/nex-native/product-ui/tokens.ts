// src/lib/nex-native/product-ui/tokens.ts
//
// ONE source of truth for product-image rounded-corner radii across
// the storefront. Before this module, `borderRadius: 16` and friends
// were duplicated inline across the hero image, the hero video, the
// thumbnail strip, the storefront card, and the round variant. Each
// past "rounded corners" fix only patched one surface — so new
// products (and new surfaces) kept rendering unrounded until the
// owner noticed. Any new product-image surface MUST import a radius
// from here, never hard-code a number.
//
// Rule anchor: X-Rated Tool Belts · global product-page presentation
// rule sealed 2026-12-01 · §1 (rounded corners on main + gallery
// images via the shared product-image presentation layer).
//
// Changing a value here propagates to every product in the
// storefront automatically. Never tune per-product.

export const PRODUCT_IMAGE_RADIUS = {
  /** Main hero image on the product detail page (including the video
   *  wrapper and the inner <video>). 16px matches the owner-sealed
   *  2026-11-30 hero rounding. */
  hero: 16,
  /** Storefront card hero image (landscape editorial card). Same 16px
   *  as the detail-page hero so the two surfaces read as one shape. */
  card: 16,
  /** Grid-variant card image bottom corners (meta stack sits beneath). */
  cardGridBottom: 12,
  /** Landscape-variant card image · rounded right side only (meta
   *  column sits against the curve). */
  cardLandscapeOuter: 12,
  /** Thumbnail buttons under the hero (outer wrapper, before the
   *  `overflow:hidden` crop). 12px keeps a 2px visual gap from the
   *  inner image crop. */
  thumbOuter: 12,
  /** Inner <img> inside a thumbnail button · 10px so the crop reads
   *  as a rounded tile inside the 12px wrapper. */
  thumbInner: 10,
  /** Scroll arrow buttons flanking the thumb strip. */
  thumbArrow: 10,
  /** Round variant · circular image (storefront card). */
  round: "50%",
} as const;

export type ProductImageRadiusKey = keyof typeof PRODUCT_IMAGE_RADIUS;
