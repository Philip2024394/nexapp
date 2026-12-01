// src/lib/nex-native/catalogue/sizes-spec.ts
//
// Owner-authorised 2026-11-30 · "we need option that user can order
// which color in 30k or 50kg and this header should be 30 kg - 50 kg
// Lifting Bag". Sealed `__sizes` substrate for products that need a
// discrete size axis with a per-size price (the size axis changes the
// unit price · the colour axis does not here).
//
// Storage: `nex_product.spec.__sizes` jsonb · seventh reserved
// substrate key alongside __market / __delivery / __identity /
// __wholesale / __returns / __colors. No new migration · same jsonb
// pattern as its siblings.
//
// Design notes:
//   · Each entry carries its own `price_pence`. When a size is
//     selected, the product's effective unit price is the size's
//     `price_pence`, overriding `nex_product.price_pence` (which is
//     used as the fall-back base price when no size is selected,
//     e.g. for category cards).
//   · Position-ordered so the seller controls which size appears
//     first (the first-position entry is the default selection on
//     the detail page).
//   · This substrate is independent of the generic
//     `nex_product_variant` axis="size" path for the same reason
//     `__colors` is independent of axis="colour": it lets the shop
//     render a rich segmented control with price-per-size without
//     requiring a variant row per (size × colour) combination.
//   · A product using `__sizes` and `__colors` together produces one
//     cart line per (size, colour) picked. The cart's existing
//     dedupe key (`shop_id::id::sorted(variants)`) already supports
//     this because `variants` is a free-form string array, so lines
//     like `["Size: 30 kg", "Colour: Red"]` and
//     `["Size: 50 kg", "Colour: Red"]` dedupe independently.

import { z } from "zod";

export const SizeEntry = z.object({
  /** Seller-authored label, shown verbatim · "30 kg", "Large",
   *  "250 ml". Must be non-empty · bounded to keep the UI readable. */
  name: z.string().min(1).max(60),
  /** Integer pence · same convention as every other NEX price. When
   *  this size is selected the product's effective unit price is
   *  this value, not `nex_product.price_pence`. */
  price_pence: z.number().int().nonnegative(),
  /** Position-based ordering · same convention as `__colors`. The
   *  first-position entry is the default selection in the UI. */
  position: z.number().int().nonnegative(),
  /** Owner directive 2026-12-01 · optional landscape pack image. When
   *  present, the product-page unit-selector renders this image in
   *  a 16:9 frame on top of the entry's name + price (XRTB-030 Site
   *  Walkie-Talkie: one image per pack size — solo / pair / crew).
   *  Absent → the card shows a "pack image" placeholder. */
  image_url: z.string().url().optional(),
});

export const SizesSpec = z.object({
  entries: z.array(SizeEntry).max(20),
});

export type SizeEntryT = z.infer<typeof SizeEntry>;
export type SizesT = z.infer<typeof SizesSpec>;

export const SIZES_SPEC_KEY = "__sizes";

export function extractSizes(spec: unknown): SizesT | null {
  if (!spec || typeof spec !== "object") return null;
  const s = (spec as Record<string, unknown>)[SIZES_SPEC_KEY];
  if (!s || typeof s !== "object") return null;
  const parsed = SizesSpec.safeParse(s);
  return parsed.success ? parsed.data : null;
}

export function mergeSizesIntoSpec(
  spec: Record<string, unknown>,
  sizes: SizesT,
): Record<string, unknown> {
  return { ...spec, [SIZES_SPEC_KEY]: sizes };
}
