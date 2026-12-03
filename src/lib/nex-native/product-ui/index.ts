// src/lib/nex-native/product-ui/index.ts
//
// Barrel export for the shared product-page presentation layer.
// Every product-image surface (hero, gallery, storefront card, round
// variant, future surfaces) MUST import from here instead of
// hardcoding a `borderRadius`, a stock-pill colour, or a SKU
// formatter inline. See each sub-module for the rule anchor.

export { PRODUCT_IMAGE_RADIUS } from "./tokens";
export type { ProductImageRadiusKey } from "./tokens";

export {
  ProductStockBadge,
  resolveStockBadge,
} from "./stock-badge";
export type {
  ProductStockBadgeProps,
  StockBadgePresentation,
} from "./stock-badge";

export {
  ProductRefBadge,
  formatProductRefNumber,
} from "./ref-badge";
export type { ProductRefBadgeProps } from "./ref-badge";

export { ProductListingLink } from "./view-listing-link";
export type {
  ProductListingLinkProps,
  ProductListingLinkStatus,
} from "./view-listing-link";
