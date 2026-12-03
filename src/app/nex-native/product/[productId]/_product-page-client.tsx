"use client";

// src/app/nex-native/product/[productId]/_product-page-client.tsx
//
// Owner-authorised 2026-11-16 · product-page redesign.
// -----------------------------------------------------------------
// Replaces the slide-up product-detail slider with a full product
// page matching the sealed UI mock:
//
//   1. Large main image at the top.
//   2. Up to 4 real thumbnails below · tap to swap main image ·
//      hidden with only one image · clean placeholder with none.
//   3. Title + real price (stars suppressed · no rating backend).
//   4. 2-3 line description preview · "Read more" expands to the
//      full description PLUS the saved category-specific `spec`
//      fields rendered as a clean list. "Read less" collapses.
//   5. Prominent orange "Ask Seller" button → existing
//      openShopChatAction (product-context chat · product chip
//      painted above the composer).
//   6. "Add to Cart" button underneath → sealed AddToCartButton
//      (centered cart popup + header count pill unchanged).
//   7. Floating round back button with left arrow, bottom-right,
//      fixed position, with safe-area + lifted above the Add to
//      Cart sticky row so it never covers the primary CTAs.
//
// No new product system · no new chat system · no schema change.

import * as React from "react";
import { useRouter } from "next/navigation";
import type {
  NexProductSpec,
  NexProductStockStatus,
} from "@/lib/nex-native/types";
import { AddToCartButton, type AddToCartItemInit } from "../../_add-to-cart-button";
// Owner directive 2026-11-30 · the sealed `__colors` substrate (see
// src/lib/nex-native/catalogue/colors-spec.ts) carries the available
// colour swatches for this product. When present the product page
// paints a per-colour quantity stepper and the Add-to-Cart handler
// writes one cart line per non-zero colour (dedupe key varies by
// `variants: ["Colour: <name>"]` so each colour is its own line).
import { extractColors } from "@/lib/nex-native/catalogue/colors-spec";
import { extractSizes } from "@/lib/nex-native/catalogue/sizes-spec";
// Owner-sealed 2026-12-03 · Universal Multi-Buy Pricing Doctrine. The
// public quote prop (admin-safe shape · no approved unit cost inside)
// drives both the tier info panel above Add-to-Cart and the tier
// snapshot that travels on the cart line. `selectPublicTierForQuantity`
// mirrors the server rule 1-2→Buy1 · 3-9→Buy3 · 10+→Buy10 so the
// storefront and server verifier always pick the same tier for a
// given quantity.
import {
  selectPublicTierForQuantity,
  type PublicMultiBuyTier,
} from "@/lib/nex-native/multi-buy/public";
import { MULTI_BUY_STATUS } from "@/lib/nex-native/multi-buy/types";
import {
  NEX_CART_STORAGE_KEY,
  type NexCartItem,
} from "@/lib/nex-native/cart-types";
import { openShopChatAction } from "../../[businessSlug]/_open-shop-chat-action";
import { CartHeaderButton } from "@/components/nex-native/cart-header-button/cart-header-button-client";
// Shared product-page presentation layer sealed 2026-12-01 — radius
// tokens + stock badge + ref badge live in one module so every
// product-image surface across the storefront inherits the same
// treatment. See `src/lib/nex-native/product-ui/*` for the rule.
import {
  PRODUCT_IMAGE_RADIUS,
  ProductRefBadge,
  ProductStockBadge,
  resolveStockBadge,
  formatProductRefNumber,
} from "@/lib/nex-native/product-ui";
// Cycle 7 2026-11-24 · Launch Gap A · signed-out click-time gate on
// the product purchase affordances. Reuses the sealed 2026-11-21
// NexAuthGateBanner visual so a guest tapping Ask Seller / Add to Cart
// meets the owner-sealed sign-in banner with a correct `?next=` that
// resumes the intended action after authentication.
import { NexAuthGateBanner } from "@/components/nex-native/auth-gate/_nex-auth-gate-banner-client";
import { buildSignedOutNextPath } from "@/lib/nex-native/business-chat/anon-next-path";
// Owner directive 2026-11-30 · the inline <dl> that used to render the
// spec entries is replaced by a reusable, professional specification
// sheet component shared across NEX Shop. Same data (specEntries) ·
// new presentation (two-column, grouped, premium catalogue look).
import { ProductSpecificationSheet } from "@/lib/nex-native/catalogue/product-specification-sheet";
// Owner-authorised 2026-11-16 · MOCK-ONLY review-demo integration.
// Reviews state is read via a hook · when the explicit demo flag is
// off the hook returns a zero-count summary and the rating row stays
// gated exactly as before.
import {
  useIsReviewDemoOn,
  useProductReviewSummary,
} from "@/lib/nex-native/reviews/review-store-provider";
import { ReviewsListPopup } from "@/components/nex-native/reviews/ReviewsListPopup";

const ORANGE = "#FF7A00";
const ORANGE_DARK = "#E86A00";
const INK = "#1A1F2B";
const INK_DIM = "#5F6773";
const INK_SOFT = "#8A939E";
const PLACEHOLDER_BG = "#F2F3F5";
const STAR_GOLD = "#F6A51A";
// `STOCK_GREEN` removed 2026-12-01 · the hero stock pill now renders
// via the shared `<ProductStockBadge>` (see `product-ui/stock-badge.tsx`).
// Theme colours live inside that component so every product-image
// surface inherits them.

// Owner directive 2026-12-01 · thumbnail strip no longer caps at
// three · every image the founder has uploaded for a product
// surfaces as its own thumb. The strip is `overflowX: auto` so the
// extras scroll horizontally. The single-video-slot rule (first
// video only) is unchanged.
const MAX_THUMBS = Infinity;
const DESC_PREVIEW_CLAMP = 4; // lines · matches sealed 2026-11-16 mock

// Owner directive 2026-11-28 · video must play inside the same main
// gallery area as the images, be a peer entry in `gallery_urls`, and
// enlarge in the lightbox just like an image. Detection is by URL
// extension so no schema change is needed — an uploaded video simply
// lives in `gallery_urls` alongside the images.
const VIDEO_EXT_RE = /\.(mp4|m4v|mov|webm|ogg|ogv)(\?|#|$)/i;
function isVideoUrl(u: string | null | undefined): boolean {
  return typeof u === "string" && VIDEO_EXT_RE.test(u);
}

export interface ProductPageClientProps {
  readonly product: {
    readonly id: string;
    readonly name: string;
    /** Owner directive 2026-11-29 (eleventh pass) · merchant SKU
     *  (e.g. "XRTB-019"). The hero gallery image stamps a small
     *  yellow "#NNN" badge derived from this value via
     *  `formatProductRefNumber`. Matches the storefront card. */
    readonly sku: string | null;
    readonly description: string | null;
    readonly image_url: string | null;
    readonly gallery_urls: string[] | null;
    readonly spec: NexProductSpec | null;
    readonly price_pence: number;
    readonly currency: string;
    readonly dispatch_time: string | null;
    readonly sample_request_time: string | null;
    /** Global product-page rule sealed 2026-12-01 § 2 · merchant
     *  stock status column (`nex_product.stock_status` from migration
     *  023, nullable, one of in_stock / low_stock / made_to_order /
     *  sold_out). The hero stock pill is rendered via the shared
     *  `<ProductStockBadge>` and displays nothing when this value is
     *  null — the UI must never invent an "In Stock" default. */
    readonly stock_status: NexProductStockStatus | null;
  };
  readonly business: {
    readonly id: string;
    readonly slug: string;
    readonly display_name: string;
    readonly owner_account_id: string;
    readonly logo_url?: string | null;
  };
  readonly priceLabel: string;
  readonly viewerIsOwner: boolean;
  readonly outOfStock: boolean;
  /** Cycle 7 2026-11-24 · true when the server-resolved session is
   *  null. Signed-out visitors are allowed to BROWSE the product
   *  page (sealed signed-out-browse rule) but must authenticate
   *  before Ask Seller or Add to Cart produce real side-effects.
   *  Defaulting to `false` keeps the preview / demo routes (which
   *  never render on the auth-protected buyer journey) unchanged. */
  readonly isGuest?: boolean;
  /** Owner-authorised 2026-11-16 · preview / demo mode. When true, Ask
   *  Seller + Add to Cart become no-op buttons that surface a small
   *  "preview" notice instead of posting to the real server action /
   *  writing to the real cart. Used by `/nex-native/product/preview`
   *  so the layout can be reviewed with mock data without wiring up a
   *  real seller or polluting the buyer's cart. The back FAB routes to
   *  the directory landing when there is no history. */
  readonly demoMode?: boolean;
  /** Owner-authorised 2026-11-16 · optional rating row. Rendered ONLY
   *  when real rating data is passed through. The live `nex_product`
   *  schema has no rating columns today, so the real product page
   *  does not pass this prop and the star row stays hidden. The
   *  preview route passes mock numbers so the sealed layout mock
   *  reviews truthfully. Fabricating rating data on the live page
   *  remains forbidden until a rating backend exists. */
  readonly rating?: {
    readonly score: number;
    readonly count: number;
  } | null;
  /** Owner directive 2026-11-28 (ninth pass) · when the product is
   *  sold in multiple colors AND the seller has uploaded a dedicated
   *  image per color, the gallery footer paints one round swatch per
   *  variant; tapping swaps the main image to that variant's image.
   *  Shape intentionally matches the per-variant row that the
   *  upload-form additions in delta F will populate · `color` is a
   *  valid CSS color string (hex / named / rgb) and `imageUrl` is
   *  the hosted image URL. Entries whose imageUrl is nullish or
   *  missing are skipped. Absent / empty prop → no footer renders.
   *  The real wiring is gated on adding `image_url` to
   *  `nex_product_variant` (sandbox migration awaiting owner approval
   *  phrase `APPROVE MIG XXX SANDBOX APPLY (REVISED 2026-11-27)`). */
  readonly colorVariants?: ReadonlyArray<{
    readonly color: string;
    readonly imageUrl: string;
    readonly label?: string | null;
  }> | null;
  /** Owner directive 2026-11-29 (second pass) · the storefront
   *  "Categories" (All) view collapses each product section to one
   *  card. Siblings in the same section surface here as a thumbnail
   *  strip under the main image so the buyer can pivot to any other
   *  item in the category without going back to the catalog.
   *  Each thumb navigates to that sibling's own detail page. Shape
   *  stays minimal (id + name + image_url) since this strip only
   *  renders a square image + alt text. Empty / absent → the strip
   *  does not render. */
  readonly siblingProducts?: ReadonlyArray<{
    readonly id: string;
    readonly name: string;
    readonly image_url: string | null;
  }>;
  /** Owner directive 2026-12-01 · Option 2 cross-sell (walkie-talkie
   *  belt pouch). When the product's `spec.related.accessory_product_id`
   *  resolves to a live sibling product the server hydrates this prop
   *  and the client renders a one-click "add matching accessory"
   *  checkbox between the pack picker and the Add to Cart button. When
   *  ticked the accessory joins the radio in the SAME Add to Cart
   *  write as a separate cart line via `AddToCartButton`'s `extras`
   *  prop. Null / absent → the checkbox row does not render and the
   *  product page behaves exactly as before. */
  readonly accessoryProduct?: {
    readonly id: string;
    readonly name: string;
    readonly image_url: string | null;
    readonly price_pence: number;
    readonly currency: string;
  } | null;
  /** Universal multi-buy pricing · owner-sealed 2026-12-03.
   *  When the server-side page resolves an APPROVED landed cost for
   *  this product (spec.__landed_cost.landedUnitCostPence present and
   *  isProvisional === false), it emits a public (cost-scrubbed)
   *  three-tier quote and passes it here. The client renders a
   *  quantity stepper that auto-selects Buy 1 / Buy 3 / Buy 10 per
   *  the sealed tier rule (q∈[1,2]→Buy1, q∈[3,9]→Buy3, q≥10→Buy10)
   *  and freezes the matching unit + total onto the cart line at
   *  Add-to-Cart. When this prop is null the product page falls back
   *  to the flat `product.price_pence` (menu items, non-X-Rated
   *  products, or X-Rated products whose cost is still PROVISIONAL).
   *  The raw approved cost NEVER leaves the server · only the
   *  computed tier prices cross the boundary. */
  readonly multiBuyQuote?: import("@/lib/nex-native/multi-buy/public").PublicMultiBuyQuote | null;
}

export function ProductPageClient({
  product,
  business,
  priceLabel,
  viewerIsOwner,
  outOfStock,
  demoMode = false,
  rating = null,
  isGuest = false,
  colorVariants = null,
  siblingProducts = [],
  accessoryProduct = null,
  multiBuyQuote = null,
}: ProductPageClientProps): React.JSX.Element {
  const router = useRouter();
  const [demoNotice, setDemoNotice] = React.useState<string | null>(null);
  // Cycle 7 2026-11-24 · click-time auth gate state. When a signed-out
  // visitor taps Ask Seller / Add to Cart, we render the sealed
  // NexAuthGateBanner over the page instead of invoking the real
  // action · `returnTo` is the sign-in `?next=` so authentication
  // deposits the buyer back on the correct resumed surface:
  //   · Add to Cart → the product page itself
  //   · Ask Seller  → the shop opener path with the product carried
  //     through (?open-chat=1&product=<id>) so the chat opens with
  //     the product chip painted.
  const [authGate, setAuthGate] = React.useState<{
    featureName: string;
    returnTo: string;
  } | null>(null);
  // Owner-authorised 2026-11-16 · MOCK-ONLY review-demo wiring. The
  // demo store is sealed off in production via `useIsReviewDemoOn` ·
  // when off, `summary.count === 0` and the live rating gate below
  // (`effectiveRating`) falls back to the explicit `rating` prop.
  const demoOn = useIsReviewDemoOn();
  const demoSummary = useProductReviewSummary(product.id);
  const effectiveRating = React.useMemo<
    { score: number; count: number } | null
  >(() => {
    if (demoOn && demoSummary.count > 0) {
      return { score: demoSummary.averageScore, count: demoSummary.count };
    }
    return rating;
  }, [demoOn, demoSummary, rating]);
  const [reviewsOpen, setReviewsOpen] = React.useState(false);
  React.useEffect(() => {
    if (!demoNotice) return;
    const t = window.setTimeout(() => setDemoNotice(null), 2600);
    return () => window.clearTimeout(t);
  }, [demoNotice]);

  // ---- Gallery -----------------------------------------------------
  //
  // Only the product's REAL images are used — never invented. The
  // main image seeds from product.image_url; the thumbnail strip
  // includes it + up to 3 gallery_urls entries (first four real
  // images total). Tapping a thumb swaps the main image.
  // `images` is a misnomer kept for minimal churn — it is the ordered
  // list of media URLs (images AND videos) that seeds the main gallery
  // area + lightbox. Thumbs below split it into three image slots +
  // one video slot per the sealed 2026-11-28 layout.
  const images = React.useMemo<string[]>(() => {
    const gallery = Array.isArray(product.gallery_urls)
      ? product.gallery_urls.filter(
          (u): u is string => typeof u === "string" && u.length > 0,
        )
      : [];
    const list: string[] = [];
    if (product.image_url) list.push(product.image_url);
    for (const u of gallery) {
      if (list.includes(u)) continue;
      list.push(u);
      // Cap at three image slots + one video slot (see layout below).
      // Anything beyond the first video + first three images is dropped
      // on purpose so the thumb strip stays consistent.
      if (
        list.filter((x) => !isVideoUrl(x)).length >= MAX_THUMBS &&
        list.some(isVideoUrl)
      )
        break;
    }
    return list;
  }, [product.image_url, product.gallery_urls]);

  // Image-only slice (3 slots) + first video slot entry.
  const imageMedia = React.useMemo(
    () => images.filter((u) => !isVideoUrl(u)).slice(0, MAX_THUMBS),
    [images],
  );
  const videoMediaUrl = React.useMemo(
    () => images.find((u) => isVideoUrl(u)) ?? null,
    [images],
  );

  const [activeImage, setActiveImage] = React.useState<string | null>(
    images[0] ?? null,
  );

  // ---- Lightbox (ninth-pass 2026-11-28) ---------------------------
  // Owner directive · tapping the main gallery image opens the image
  // in a larger centered container with left/right arrows to step
  // through the other real gallery images. No fabricated images ·
  // the lightbox walks the same `images` array that seeds the thumbs.
  // Owner directive 2026-12-01 · when the founder uploads more than
  // three thumbnails, the strip under the main image gains left /
  // right arrow controls so the buyer can scroll one page at a time
  // instead of relying on touch/trackpad drag alone. The arrows
  // scroll this ref programmatically; native overflow scroll still
  // works too.
  const thumbsScrollerRef = React.useRef<HTMLDivElement | null>(null);
  const scrollThumbs = React.useCallback((delta: number) => {
    const el = thumbsScrollerRef.current;
    if (!el) return;
    el.scrollBy({ left: delta, behavior: "smooth" });
  }, []);

  const [lightboxOpen, setLightboxOpen] = React.useState(false);
  const activeIndex = React.useMemo(() => {
    if (!activeImage) return 0;
    const i = images.indexOf(activeImage);
    return i < 0 ? 0 : i;
  }, [activeImage, images]);
  const openLightbox = React.useCallback(() => {
    if (images.length === 0) return;
    setLightboxOpen(true);
  }, [images.length]);
  // Owner directive 2026-12-01 · video-lightbox close defect fix.
  // ------------------------------------------------------------------
  // The prior implementation only flipped `lightboxOpen` to false,
  // which unmounted the fixed overlay but left `activeImage` pointing
  // at the video URL. That meant the MAIN gallery area (line 1068-1109
  // branch on `isVideoUrl(activeImage)`) kept rendering the inline
  // <video> element covering the hero image · customers couldn't see
  // the product after closing. Reopening a video was fine but the
  // "close" action felt broken.
  //
  // Fix: when closing in video mode, (a) explicitly pause any mounted
  // product-video element so playback stops instantly even before React
  // unmounts it, and (b) reset `activeImage` back to the primary
  // product image so the main gallery returns to the normal hero view.
  // Image-mode lightbox close is left untouched (requirement 8 ·
  // closing an image lightbox must not reset your gallery position).
  // Reopening the video thumb still works · tapping the thumb sets
  // activeImage back to the video URL and the <video key={activeImage}>
  // remounts (requirement 6).
  const closeLightbox = React.useCallback(() => {
    // (a) Pause any playing product-video elements. Belt-and-braces ·
    //     React will unmount them a frame later, but an explicit pause
    //     avoids a perceptible audio tail on slower devices.
    if (typeof document !== "undefined") {
      const vids = document.querySelectorAll<HTMLVideoElement>(
        "video[data-nex-product-lightbox-video], video[data-nex-product-gallery-main-video]",
      );
      vids.forEach((v) => {
        try {
          v.pause();
        } catch {
          // ignore · a video element that was never allowed to play
          // throws on .pause() in some browsers; we don't care here.
        }
      });
    }
    // (b) If the active media is a video, flip back to the primary
    //     product image so the main gallery no longer renders the
    //     inline <video>. Falls through to the first image slot, then
    //     the raw `product.image_url`, so even an unusual gallery
    //     ordering still lands on a real image.
    setActiveImage((cur) => {
      if (cur && isVideoUrl(cur)) {
        return imageMedia[0] ?? product.image_url ?? null;
      }
      return cur;
    });
    setLightboxOpen(false);
  }, [imageMedia, product.image_url]);
  const stepLightbox = React.useCallback(
    (delta: number) => {
      if (images.length === 0) return;
      const next =
        (activeIndex + delta + images.length) % images.length;
      setActiveImage(images[next] ?? null);
    },
    [activeIndex, images],
  );
  React.useEffect(() => {
    if (!lightboxOpen) return;
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === "Escape") closeLightbox();
      else if (e.key === "ArrowLeft") stepLightbox(-1);
      else if (e.key === "ArrowRight") stepLightbox(+1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [lightboxOpen, closeLightbox, stepLightbox]);

  // ---- Description / specs expand ---------------------------------
  const [descExpanded, setDescExpanded] = React.useState(false);
  // Add-to-cart quantity selector · stepper sits above the Add to
  // Cart button. Min 1; no hard max (stock pill is a soft signal
  // today · the sold-out branch is a separate flag). The chosen
  // quantity is passed into `cartItem.qty` so a single tap of
  // Add to Cart bumps the line by that amount via the existing
  // dedupe path in _add-to-cart-button.tsx.
  const [quantity, setQuantity] = React.useState(1);
  // Owner directive 2026-11-30 · per-colour quantity stepper state.
  // Keyed by canonical colour name (e.g. "Black"), value is the
  // chosen count. Starts empty so every swatch reads "0" until the
  // buyer taps +.  When `colorEntries.length > 0` this stepper
  // replaces the single global quantity + single Add-to-Cart button
  // so a buyer can pick multiple colours with distinct quantities in
  // one visit.
  const colorEntries = React.useMemo(
    () => extractColors(product.spec ?? null)?.entries ?? [],
    [product.spec],
  );
  const hasColorPicker = colorEntries.length > 0;

  // Owner directive 2026-11-30 · sealed `__sizes` substrate drives a
  // segmented "which size?" control that lives ABOVE the colours block
  // and overrides the unit price for every cart line a buyer builds.
  // Default selection is the lowest-position entry (seller-controlled);
  // the product base `price_pence` stays as the fall-back when no
  // size substrate exists.
  const sizeEntries = React.useMemo(
    () =>
      [...(extractSizes(product.spec ?? null)?.entries ?? [])].sort(
        (a, b) => a.position - b.position,
      ),
    [product.spec],
  );
  const hasSizePicker = sizeEntries.length > 0;
  const [selectedSizeName, setSelectedSizeName] = React.useState<string | null>(
    () => sizeEntries[0]?.name ?? null,
  );
  const selectedSize = React.useMemo(
    () =>
      sizeEntries.find((s) => s.name === selectedSizeName) ??
      sizeEntries[0] ??
      null,
    [sizeEntries, selectedSizeName],
  );
  // Owner-sealed 2026-12-03 · Universal Multi-Buy Pricing Doctrine ·
  // tier resolution + price override.
  //
  // The storefront is only ever handed a SCRUBBED `PublicMultiBuyQuote`
  // (the server stripped the approved unit cost before serialising) ·
  // the tier selection rule is 1-2→Buy1, 3-9→Buy3, 10+→Buy10. When the
  // product's cost is still PROVISIONAL the server emits an empty
  // quote with `status: "COST_PENDING"` so the panel below can render
  // the "COST PENDING" chip instead of a numeric tier.
  //
  // The base `price_pence` + sealed `__sizes` substrate stay the
  // authoritative BUY-1 PENCE PRICE for products WITHOUT a multi-buy
  // quote (menu items, non-X-Rated storefronts, legacy flat-price
  // products). When a READY tier is selected we override with the
  // tier's unit price so the price label, the Add-to-Cart snapshot
  // and the subtotal all agree on one number.
  const selectedMultiBuyTier = React.useMemo<PublicMultiBuyTier | null>(
    () => {
      if (!multiBuyQuote) return null;
      return selectPublicTierForQuantity(multiBuyQuote, quantity);
    },
    [multiBuyQuote, quantity],
  );
  const baseEffectivePricePence =
    selectedSize?.price_pence ?? product.price_pence;
  const effectivePricePence =
    selectedMultiBuyTier?.unitPricePence ?? baseEffectivePricePence;
  const effectivePriceLabel = React.useMemo(() => {
    // Owner-sealed 2026-12-03 · when either the sealed size substrate
    // OR a READY multi-buy tier overrides the base price we format the
    // overridden pence value in the buyer's locale. When neither is
    // present we keep the server-rendered `priceLabel` verbatim so
    // every non-X-Rated / non-multi-buy product keeps its exact prior
    // output (no visual regression).
    if (!hasSizePicker && !selectedMultiBuyTier) return priceLabel;
    try {
      return new Intl.NumberFormat("en-IE", {
        style: "currency",
        currency: product.currency,
        maximumFractionDigits: 2,
      }).format(effectivePricePence / 100);
    } catch {
      return `${product.currency} ${(effectivePricePence / 100).toFixed(2)}`;
    }
  }, [
    hasSizePicker,
    selectedMultiBuyTier,
    priceLabel,
    product.currency,
    effectivePricePence,
  ]);
  const [colorQuantities, setColorQuantities] = React.useState<
    Record<string, number>
  >({});
  // Owner directive 2026-11-30 · for size-bearing products (30 kg -
  // 50 kg Lifting Bag) the buyer must be able to build two separate
  // shops: "30 kg in the three colours" OR "50 kg in the three
  // colours". Clear per-colour quantities whenever the selected size
  // changes so colours chosen for 30 kg never silently fold into the
  // 50 kg Add-N-to-Cart press. Ignored when there is no size picker.
  React.useEffect(() => {
    if (!hasSizePicker) return;
    setColorQuantities({});
  }, [hasSizePicker, selectedSizeName]);
  const totalSelectedColorQty = React.useMemo(() => {
    let t = 0;
    for (const n of Object.values(colorQuantities)) t += n || 0;
    return t;
  }, [colorQuantities]);
  const [colorCartState, setColorCartState] = React.useState<
    "idle" | "pending" | "added" | "failed"
  >("idle");
  // Owner directive 2026-11-30 · ref attaches to the
  // ProductSpecificationSheet's outer <section> (HTMLElement) so the
  // 2026-11-16 scroll-into-view behaviour still works after the spec
  // block was reskinned.
  const specsRef = React.useRef<HTMLElement | null>(null);
  // Owner directive 2026-11-16 · when the buyer taps the chevron the
  // newly-revealed spec table lives below the viewport fold. Scroll it
  // into view so the user doesn't have to hunt for it. Runs after the
  // expansion commits so layout is settled.
  React.useEffect(() => {
    if (!descExpanded) return;
    const id = window.requestAnimationFrame(() => {
      specsRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    });
    return () => window.cancelAnimationFrame(id);
  }, [descExpanded]);
  const descriptionText = (product.description ?? "").trim();
  const hasDescription = descriptionText.length > 0;
  const specEntries = React.useMemo(
    () => {
      // Owner directive 2026-11-30 (seventh pass) · every spec sheet
      // starts with "Item Ref #<ref>" using the SAME ref-number
      // formatter the storefront card uses, so the product page and
      // the shop home page show the same ref. Replaces the removed
      // yellow badge that used to sit on the hero image.
      //
      // Owner directive 2026-12-01 (second pass) · the stock-status
      // pill is also removed from the hero overlay and surfaces here
      // as an "Availability" row driven from the SAME resolver the
      // storefront card uses, so the two reads are always consistent.
      // Null / unknown stock_status omits the row entirely (never
      // invents "In Stock").
      const entries = extractSpecEntries(product.spec ?? null, {
        dispatch_time: product.dispatch_time,
        sample_request_time: product.sample_request_time,
      });
      const ref = formatProductRefNumber(product.sku, product.id);
      const stock = resolveStockBadge(product.stock_status);
      const prefix: Array<{ label: string; value: string }> = [];
      if (ref) prefix.push({ label: "Item Ref #", value: ref });
      if (stock) prefix.push({ label: "Availability", value: stock.text });
      return prefix.length > 0 ? [...prefix, ...entries] : entries;
    },
    [
      product.spec,
      product.dispatch_time,
      product.sample_request_time,
      product.sku,
      product.id,
      product.stock_status,
    ],
  );
  const hasSpecs = specEntries.length > 0;
  const hasExpandable =
    hasSpecs || (hasDescription && descriptionText.length > 160);

  // ---- Back button -------------------------------------------------
  // Owner directive 2026-12-01 (second pass) · the header back button
  // always returns to the shop home page (the "home" for a product
  // inside that shop) rather than calling router.back(). Previous
  // behaviour re-ran history navigation which could land the buyer on
  // a chat drawer or an unrelated route if the tab history was deep.
  // Demo mode still routes to the directory landing since there is no
  // real shop behind a mock product.
  const handleBack = React.useCallback(() => {
    router.push(
      demoMode
        ? "/nex-native/directory/landing"
        : `/${business.slug}`,
    );
  }, [router, business.slug, demoMode]);

  // ---- Ask Seller form (bound server action) -----------------------
  const askSellerAction = React.useMemo(
    () => openShopChatAction.bind(null, business.slug),
    [business.slug],
  );

  // ---- Add to Cart item shape -------------------------------------
  // Owner directive 2026-12-01 · when the product carries the sealed
  // `__sizes` substrate the SELECTED size must flow into the single-
  // line cart write (previously only the multi-colour writer at
  // `addSelectedColorsToCart` honoured it, so a buyer who picked
  // "2 units · pair pack" on a size-only product got the base
  // price_pence written into the cart). `effectivePricePence` already
  // tracks the selected entry's price, and a `Size: <name>` variant
  // is added so the dedupe key separates different packs cleanly —
  // matching the convention established in the colour writer at
  // L517-525. Memoised so the identity stays stable across renders
  // and the AddToCartButton does not re-derive its state.
  const cartItem = React.useMemo<AddToCartItemInit>(
    () => ({
      kind: "product",
      id: product.id,
      shop_id: business.id,
      shop_slug: business.slug,
      shop_owner_account_id: business.owner_account_id,
      shop_display_name: business.display_name,
      name: product.name,
      price_pence: effectivePricePence,
      currency: product.currency,
      image_url: product.image_url,
      variants: selectedSize ? [`Size: ${selectedSize.name}`] : [],
      qty: quantity,
      // Owner-sealed 2026-12-03 · thread the public multi-buy quote
      // + (if any) the currently-selected tier through to the Add-
      // to-Cart button. The button re-selects the authoritative tier
      // against the SUMMED quantity (existing cart qty + this add)
      // so a buyer who already has two in the basket and taps + 1
      // crosses into Buy 3 for all three lines. The snapshot the
      // button writes onto the cart line (multi_buy_tier_quantity,
      // multi_buy_markup_bps, multi_buy_unit_price_pence,
      // multi_buy_total_price_pence, multi_buy_approved_at,
      // multi_buy_status) is the FROZEN agreed price · later product-
      // price changes must not retroactively rewrite an existing
      // customer's open basket or submitted order.
      multi_buy_quote: multiBuyQuote ?? undefined,
    }),
    [
      product.id,
      product.name,
      product.currency,
      product.image_url,
      business.id,
      business.slug,
      business.owner_account_id,
      business.display_name,
      effectivePricePence,
      selectedSize,
      quantity,
      multiBuyQuote,
    ],
  );

  // ---- Option 2 cross-sell · matching accessory checkbox ----------
  // Owner directive 2026-12-01 · when the product has a related
  // accessory (e.g. the walkie-talkie's matching belt pouch) render an
  // optional checkbox between the pack picker and Add to Cart. When
  // ticked, the accessory joins the main item in the SAME cart write
  // via `AddToCartButton`'s `extras` prop so one tap adds both lines.
  // State defaults to unchecked (never force an accessory onto the
  // buyer). No-op when `accessoryProduct` is null.
  // Owner directive 2026-12-01 (seventh pass) · the pouch cross-sell
  // is now an independent collapsible card. Default state shows only
  // the image + product name; tapping the header slides the detail
  // panel (description / price / quantity / Add to Cart / View
  // Listing) down. The accessory writes to the cart on its own
  // dedicated Add-to-Cart button rather than piggybacking on the
  // main product via `extras`, so buyers can take either CTA (or
  // both) independently.
  const [accessoryExpanded, setAccessoryExpanded] = React.useState(false);
  const [accessoryQty, setAccessoryQty] = React.useState(1);
  const [accessoryCartState, setAccessoryCartState] = React.useState<
    "idle" | "pending" | "added" | "failed"
  >("idle");
  const addAccessoryToCart = React.useCallback(() => {
    if (!accessoryProduct) return;
    if (
      accessoryCartState === "pending" ||
      accessoryCartState === "added"
    ) {
      return;
    }
    const qty = Math.max(1, Math.min(99, accessoryQty));
    setAccessoryCartState("pending");
    try {
      if (typeof window === "undefined" || !window.localStorage) {
        throw new Error("storage-unavailable");
      }
      const raw = window.localStorage.getItem(NEX_CART_STORAGE_KEY);
      let arr: NexCartItem[] = [];
      if (raw) {
        try {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) arr = parsed as NexCartItem[];
        } catch {
          /* corrupt blob · reset */
        }
      }
      const variants: string[] = [];
      const dedupeKey = `${business.id}::${accessoryProduct.id}::${variants
        .slice()
        .sort()
        .join("|")}`;
      const existingIdx = arr.findIndex(
        (x) =>
          x &&
          `${x.shop_id}::${x.id}::${(x.variants ?? [])
            .slice()
            .sort()
            .join("|")}` === dedupeKey,
      );
      if (existingIdx >= 0) {
        arr[existingIdx] = {
          ...arr[existingIdx]!,
          quantity: (arr[existingIdx]!.quantity || 1) + qty,
        };
      } else {
        arr.push({
          key:
            typeof crypto !== "undefined" && "randomUUID" in crypto
              ? crypto.randomUUID()
              : `${dedupeKey}::${Date.now()}`,
          kind: "product",
          id: accessoryProduct.id,
          shop_id: business.id,
          shop_slug: business.slug,
          shop_owner_account_id: business.owner_account_id,
          shop_display_name: business.display_name,
          shop_lat: null,
          shop_lng: null,
          name: accessoryProduct.name,
          price_pence: accessoryProduct.price_pence,
          currency: accessoryProduct.currency,
          image_url: accessoryProduct.image_url,
          quantity: qty,
          variants,
          perks: [],
          perks_note: null,
          note: null,
          added_at: Date.now(),
        });
      }
      window.localStorage.setItem(
        NEX_CART_STORAGE_KEY,
        JSON.stringify(arr),
      );
      try {
        window.dispatchEvent(new CustomEvent("nex-cart-changed"));
      } catch {
        /* non-fatal · storage write stands */
      }
      setAccessoryCartState("added");
      window.setTimeout(() => setAccessoryCartState("idle"), 1800);
    } catch (err) {
      console.error("[nex-cart] accessory add failed", err);
      setAccessoryCartState("failed");
      window.setTimeout(() => setAccessoryCartState("idle"), 2400);
    }
  }, [
    accessoryProduct,
    accessoryCartState,
    accessoryQty,
    business.id,
    business.slug,
    business.owner_account_id,
    business.display_name,
  ]);

  // ---- Multi-colour Add to Cart (per-colour quantity) -------------
  // Owner directive 2026-11-30 · when the product carries the
  // `__colors` substrate, the plain Add-to-Cart button is replaced by
  // this multi-line writer. Every colour with qty > 0 becomes its
  // own cart line (deduped against the existing storage schema via
  // `variants: ["Colour: <name>"]`). Mirrors the single-line write
  // logic in _add-to-cart-button.tsx so cart dedupe keys stay
  // compatible (shop_id::id::sorted(variants)).
  const addSelectedColorsToCart = React.useCallback(() => {
    if (colorCartState === "pending" || colorCartState === "added") return;
    const picked = colorEntries
      .map((e) => ({ name: e.name, qty: colorQuantities[e.name] ?? 0 }))
      .filter((p) => p.qty > 0);
    if (picked.length === 0) return;
    setColorCartState("pending");
    try {
      if (typeof window === "undefined" || !window.localStorage) {
        throw new Error("storage-unavailable");
      }
      const raw = window.localStorage.getItem(NEX_CART_STORAGE_KEY);
      let arr: NexCartItem[] = [];
      if (raw) {
        try {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) arr = parsed as NexCartItem[];
        } catch {
          /* corrupt blob · reset */
        }
      }
      for (const p of picked) {
        // Owner directive 2026-11-30 · when the product carries a
        // `__sizes` substrate, every cart line also records the
        // selected size. The cart dedupe key is
        // `shop_id::id::sorted(variants)`, so lines with different
        // sizes (e.g. 30 kg Red vs 50 kg Red) dedupe independently
        // and each carries its own effective unit price.
        const variants = selectedSize
          ? [`Size: ${selectedSize.name}`, `Colour: ${p.name}`]
          : [`Colour: ${p.name}`];
        const dedupeKey = `${business.id}::${product.id}::${variants
          .slice()
          .sort()
          .join("|")}`;
        const existingIdx = arr.findIndex(
          (x) =>
            x &&
            `${x.shop_id}::${x.id}::${(x.variants ?? [])
              .slice()
              .sort()
              .join("|")}` === dedupeKey,
        );
        if (existingIdx >= 0) {
          arr[existingIdx] = {
            ...arr[existingIdx]!,
            quantity: (arr[existingIdx]!.quantity || 1) + p.qty,
          };
        } else {
          arr.push({
            key:
              typeof crypto !== "undefined" && "randomUUID" in crypto
                ? crypto.randomUUID()
                : `${dedupeKey}::${Date.now()}`,
            kind: "product",
            id: product.id,
            shop_id: business.id,
            shop_slug: business.slug,
            shop_owner_account_id: business.owner_account_id,
            shop_display_name: business.display_name,
            shop_lat: null,
            shop_lng: null,
            name: product.name,
            price_pence: effectivePricePence,
            currency: product.currency,
            image_url: product.image_url,
            quantity: p.qty,
            variants,
            perks: [],
            perks_note: null,
            note: null,
            added_at: Date.now(),
          });
        }
      }
      window.localStorage.setItem(
        NEX_CART_STORAGE_KEY,
        JSON.stringify(arr),
      );
      try {
        window.dispatchEvent(new CustomEvent("nex-cart-changed"));
      } catch {
        /* dispatch failure is non-fatal · storage write stands */
      }
      setColorCartState("added");
      setColorQuantities({});
      window.setTimeout(() => setColorCartState("idle"), 1600);
    } catch (err) {
      console.error("[nex-cart] multi-colour add failed", err);
      setColorCartState("failed");
      window.setTimeout(() => setColorCartState("idle"), 2400);
    }
  }, [
    colorCartState,
    colorEntries,
    colorQuantities,
    selectedSize,
    effectivePricePence,
    business.id,
    business.slug,
    business.owner_account_id,
    business.display_name,
    product.id,
    product.name,
    product.currency,
    product.image_url,
  ]);

  return (
    <div
      data-nex-product-page-v2
      style={{
        display: "flex",
        flexDirection: "column",
        gap: 16,
        padding: "12px 14px 24px",
        color: INK,
        fontFamily: "Inter, system-ui, sans-serif",
      }}
    >
      {/* Owner directive 2026-11-30 (seventh pass) · heart-beat
          keyframes for the specs drop-down toggle. Pulsing scale +
          outer glow makes the orange pill breathe so buyers notice
          it. Honour prefers-reduced-motion: the pulse disables and
          the pill stays steady. */}
      <style>
        {`
          @keyframes nex-product-specs-heartbeat {
            0%, 100% {
              transform: scale(1);
              box-shadow: 0 0 0 0 rgba(255, 122, 0, 0.55),
                          0 2px 6px rgba(0, 0, 0, 0.18);
            }
            30% {
              transform: scale(1.08);
              box-shadow: 0 0 0 8px rgba(255, 122, 0, 0),
                          0 2px 10px rgba(0, 0, 0, 0.22);
            }
            50% {
              transform: scale(1.02);
              box-shadow: 0 0 0 0 rgba(255, 122, 0, 0.0),
                          0 2px 6px rgba(0, 0, 0, 0.18);
            }
            70% {
              transform: scale(1.05);
              box-shadow: 0 0 0 5px rgba(255, 122, 0, 0),
                          0 2px 8px rgba(0, 0, 0, 0.2);
            }
          }
          @media (prefers-reduced-motion: reduce) {
            [data-nex-product-read-toggle] {
              animation: none !important;
            }
          }
        `}
      </style>
      {/* ── Header · shop logo + name (left) · cart + back (right)
          Owner directive 2026-11-16 · per sealed mock the page header
          identifies the seller on the left and keeps the cart popup
          trigger + back control on the right. The back FAB that
          previously floated bottom-right is retired · the header's
          back button replaces it. */}
      <header
        data-nex-product-page-header
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 8,
          paddingBottom: 2,
          // The gallery below uses marginTop:-50 to pull the hero
          // image up closer to the header. Without a stacking
          // context here the hero button paints on top of the
          // header's right-hand controls (cart + back) and
          // intercepts their clicks. Lift the header above.
          position: "relative",
          zIndex: 2,
        }}
      >
        <a
          data-nex-product-shop-badge
          href={demoMode ? "#" : `/${business.slug}`}
          onClick={(e) => {
            if (demoMode) {
              e.preventDefault();
              setDemoNotice("Preview mode · shop link disabled");
            }
          }}
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 10,
            textDecoration: "none",
            color: INK,
            minHeight: 44,
            paddingRight: 8,
            borderRadius: 999,
          }}
        >
          {/* Owner directive 2026-12-01 · the shop profile avatar in
              the product-page header now pings an orange halo, same
              motion primitive as the sealed NexPingBadge (blue
              version lives in lib/nex-native/nex-ping-badge-client).
              Orange chosen to match the X-Rated / shop accent. The
              keyframe `nex-product-profile-ping` is scoped locally
              so multiple instances on the page share one animation
              and the reduced-motion media rule turns it off. */}
          <style>{`
            @keyframes nex-product-profile-ping {
              0%   { transform: scale(1);   opacity: 0.85; }
              80%  { transform: scale(1.6); opacity: 0;    }
              100% { transform: scale(1.6); opacity: 0;    }
            }
            .nex-product-profile-ping-ring {
              animation: nex-product-profile-ping 1.8s cubic-bezier(0.4, 0, 0.2, 1) infinite;
            }
            @media (prefers-reduced-motion: reduce) {
              .nex-product-profile-ping-ring { animation: none !important; }
            }
          `}</style>
          <span
            aria-hidden
            data-nex-product-shop-badge-avatar-wrap
            style={{
              position: "relative",
              width: 36,
              height: 36,
              flexShrink: 0,
              display: "inline-block",
            }}
          >
            <span
              aria-hidden
              className="nex-product-profile-ping-ring"
              data-nex-product-shop-badge-ping
              style={{
                position: "absolute",
                inset: 0,
                borderRadius: 999,
                border: `2px solid ${ORANGE}`,
                pointerEvents: "none",
              }}
            />
            <span
              aria-hidden
              style={{
                position: "relative",
                width: 36,
                height: 36,
                borderRadius: 999,
                overflow: "hidden",
                // Owner directive 2026-11-30 (seventh pass) · shop
                // profile avatar sits on a black backdrop so a logo
                // with transparent whitespace (or no logo at all)
                // reads as a solid disc instead of a white circle.
                background: "#000",
                // Owner directive 2026-12-01 · solid orange ring
                // around the avatar (the pulsing halo sits on top
                // and radiates outward) so the identity surface
                // reads as active brand even with reduced motion.
                border: `2px solid ${ORANGE}`,
                display: "grid",
                placeItems: "center",
                fontSize: 14,
                fontWeight: 900,
                color: "#fff",
                boxSizing: "border-box",
              }}
            >
              {business.logo_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={business.logo_url}
                  alt=""
                  style={{
                    width: "100%",
                    height: "100%",
                    objectFit: "cover",
                    display: "block",
                  }}
                />
              ) : (
                <span>
                  {(business.display_name || "?").trim().charAt(0).toUpperCase()}
                </span>
              )}
            </span>
          </span>
          <span
            style={{
              fontSize: 14,
              fontWeight: 800,
              letterSpacing: "-0.005em",
              overflow: "hidden",
              textOverflow: "ellipsis",
              whiteSpace: "nowrap",
              maxWidth: 170,
            }}
          >
            {/* Owner directive 2026-11-30 (eighth pass) · product page
                header shows the short name "Rated Belts" for the
                X-Rated Tool Belts shop. Other shops still render their
                own display_name verbatim. The business.display_name
                record itself is NOT edited — this is a product-page
                header label only. */}
            {business.slug === "x-rated-tool-belts"
              ? "Rated Belts"
              : business.display_name}
          </span>
        </a>

        <div
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 8,
            flexShrink: 0,
          }}
        >
          <CartHeaderButton variant="inline" />
          <button
            type="button"
            data-nex-product-header-back
            aria-label="Go back to the previous page"
            onClick={handleBack}
            style={{
              width: 30,
              height: 30,
              minWidth: 30,
              borderRadius: 999,
              background: "#111418",
              color: "#fff",
              border: "none",
              boxShadow: "0 2px 6px rgba(0,0,0,0.25)",
              cursor: "pointer",
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              padding: 0,
              fontSize: 15,
              lineHeight: 1,
            }}
          >
            <span aria-hidden>←</span>
          </button>
        </div>
      </header>

      {/* ── Gallery · main image (top, full width) + thumb row (below)
          Owner directive 2026-11-28 (ninth pass) · thumbs + video moved
          UNDER the main image so the main image can occupy the full
          width of the phone frame. Tapping the main image opens the
          lightbox (lightbox block mounted at the end of the page).
          Supersedes the forty-fourth-pass vertical-thumb-column layout.
          The thumb row always renders four fixed slots — three
          product-image thumbs + one video slot at the end — so the
          strip reads the same whether the seller has filled every slot
          or not. Empty image slots show a subtle outline; the video
          slot shows a play glyph until the seller attaches a product
          video. */}
      <div
        data-nex-product-gallery
        data-nex-product-gallery-layout="stacked"
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "stretch",
          // Owner directive 2026-11-30 (seventh pass) · pull the
          // thumb strip up tight under the main image (was 10px,
          // now 4px) so the gallery reads as one grouped block.
          gap: 4,
          // Owner directive 2026-12-01 · lift the main image + thumb
          // strip 50px closer to the page header so the gallery sits
          // higher inside the phone frame and the above-the-fold view
          // leads with product photography.
          marginTop: -50,
        }}
      >
        {/* Image branch keeps the owner-sealed <button> → tap-to-enlarge
            pattern unchanged. Video branch uses a <div> wrapper so the
            native <video controls> aren't nested inside an interactive
            <button> (invalid HTML + double-click behaviour), and adds
            a dedicated enlarge chip top-right so the video can still
            be sent to the lightbox without stealing clicks from the
            play / scrub / fullscreen controls. */}
        {activeImage && isVideoUrl(activeImage) ? (
          <div
            data-nex-product-gallery-main
            data-nex-product-gallery-main-kind="video"
            data-nex-product-gallery-main-interactive="true"
            style={{
              // Image slots are square because product photos are
              // square. Videos are not — forcing a 1:1 wrapper around
              // a landscape clip letterboxes the content and pushes
              // the native <video controls> strip into the cream gap
              // at the bottom of the square, so it looks like the
              // controls are missing. Let the <video> drive its own
              // height instead · controls then sit flush against the
              // video content edge.
              position: "relative",
              width: "100%",
              background: "transparent",
              // Global product-page rule sealed 2026-12-01 § 1 · hero
              // radius comes from the shared `PRODUCT_IMAGE_RADIUS`
              // token (hero = 16). Never hardcode a number here.
              borderRadius: PRODUCT_IMAGE_RADIUS.hero,
              overflow: "hidden",
              display: "block",
            }}
          >
            <video
              key={activeImage}
              src={activeImage}
              controls
              controlsList="nodownload"
              playsInline
              preload="metadata"
              data-nex-product-gallery-main-video
              aria-label={`${product.name} · product video`}
              style={{
                width: "100%",
                height: "auto",
                display: "block",
                background: "transparent",
                borderRadius: PRODUCT_IMAGE_RADIUS.hero,
              }}
            />
            <button
              type="button"
              data-nex-product-gallery-video-enlarge
              aria-label={`Enlarge video · ${product.name}`}
              onClick={openLightbox}
              style={{
                position: "absolute",
                top: 10,
                right: 10,
                width: 36,
                height: 36,
                borderRadius: 999,
                background: "rgba(0,0,0,0.6)",
                color: "#fff",
                border: "none",
                cursor: "zoom-in",
                display: "grid",
                placeItems: "center",
                padding: 0,
                lineHeight: 1,
              }}
            >
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="currentColor"
                aria-hidden
              >
                <path d="M3 3h7v2H5v5H3V3zm11 0h7v7h-2V5h-5V3zM3 14h2v5h5v2H3v-7zm16 0h2v7h-7v-2h5v-5z" />
              </svg>
            </button>
          </div>
        ) : (
          <button
            type="button"
            data-nex-product-gallery-main
            data-nex-product-gallery-main-kind="image"
            data-nex-product-gallery-main-interactive={activeImage ? "true" : "false"}
            aria-label={
              activeImage
                ? `${product.name} · tap to enlarge image`
                : `${product.name} · no image`
            }
            disabled={!activeImage}
            onClick={openLightbox}
            style={{
              width: "100%",
              // Owner directive 2026-12-01 · the hero container holds
              // a FIXED aspect ratio (1:1) so the main image area is
              // the same height on every product page, and tapping a
              // different thumbnail no longer resizes the container
              // (previous pass let the image drive the container
              // height · a portrait thumb would make it taller, a
              // landscape thumb shorter). The image itself is sized
              // `object-fit: contain` inside the square so no
              // cropping happens — tall or wide uploads just
              // letterbox with the shop backdrop reading through.
              aspectRatio: "1 / 1",
              background: "transparent",
              border: "none",
              // Global product-page rule sealed 2026-12-01 § 1 · hero
              // radius comes from the shared `PRODUCT_IMAGE_RADIUS`
              // token (hero = 16). overflow:hidden crops the inner
              // <img> into the rounded frame.
              borderRadius: PRODUCT_IMAGE_RADIUS.hero,
              overflow: "hidden",
              display: "grid",
              placeItems: "center",
              padding: 0,
              cursor: activeImage ? "zoom-in" : "default",
              // Owner directive 2026-11-29 (eleventh pass) · the
              // yellow "#NNN" ref badge below is absolute-positioned
              // · the hero button needs its own positioning context
              // so the badge anchors to the image frame rather than
              // flying up to the nearest positioned ancestor.
              position: "relative",
            }}
          >
            {activeImage ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={activeImage}
                alt={product.name}
                style={{
                  // Owner directive 2026-12-01 · image fits inside
                  // the fixed-ratio hero via `contain` so no crop and
                  // no container-size change when the buyer swaps
                  // thumbnails to a differently-proportioned shot.
                  width: "100%",
                  height: "100%",
                  maxWidth: "100%",
                  maxHeight: "100%",
                  objectFit: "contain",
                  display: "block",
                  // Global product-page rule sealed 2026-12-01 § 1 ·
                  // inner <img> picks up the same shared hero radius
                  // so the visible image rectangle reads rounded
                  // even when `contain` letterboxes a non-square
                  // photo inside the fixed 1:1 hero container.
                  borderRadius: PRODUCT_IMAGE_RADIUS.hero,
                }}
              />
            ) : (
              <span
                style={{
                  fontSize: 11,
                  fontWeight: 800,
                  letterSpacing: "0.1em",
                  textTransform: "uppercase",
                  color: INK_DIM,
                }}
              >
                Image coming soon
              </span>
            )}
            {/* Owner directive 2026-12-01 (second pass) · the REF and
                stock pills previously overlaid on the hero image are
                removed from the image frame. Both now live inside the
                product specification sheet further down the page (see
                `specEntries` build · "Item Ref #" + "Availability" rows).
                Keeps the hero visually clean and surfaces the data in
                the dedicated specs area the buyer expects. */}
          </button>
        )}

        {/* Owner directive 2026-11-29 (fifteenth pass) · thumb strip
            only renders real media. If the seller has uploaded a single
            image (so there's nothing to swap to) and no video, the
            strip collapses entirely — no empty dashed placeholder
            slots and no "coming soon" video tile. The strip reappears
            automatically the moment a second image or a video is
            uploaded. */}
        {imageMedia.length > 1 || videoMediaUrl ? (
          <div
            data-nex-product-gallery-thumbs-row
            style={{
              display: "flex",
              flexDirection: "row",
              alignItems: "center",
              // Owner directive 2026-12-01 · center the thumb-row
              // (arrows + strip) horizontally so the strip can cap
              // its visible width to 3-tiles worth (see inner div)
              // and still read balanced on wider screens.
              justifyContent: "center",
              gap: 6,
              width: "100%",
              // Owner directive 2026-12-01 · pull the thumbnail
              // strip 45px higher so it sits even tighter under the
              // main image (first pass -30, second pass -15 more =
              // -45 total · supersedes the gallery-column `gap: 4`
              // for this child only · hero container keeps its own
              // marginTop: -50 lift).
              marginTop: -45,
            }}
          >
            {/* Owner directive 2026-12-01 · left-arrow button appears
                only when the thumb strip has more than three tiles
                (image thumbs + optional video). Scrolls the strip
                one tile-page at a time. */}
            {imageMedia.length + (videoMediaUrl ? 1 : 0) > 3 ? (
              <button
                type="button"
                data-nex-product-gallery-thumbs-arrow="left"
                aria-label="Scroll thumbnails left"
                onClick={() => scrollThumbs(-192)}
                style={{
                  // Thumb-scroll arrow · solid black with white glyph.
                  // Radius comes from the shared token so both arrows
                  // and future gallery arrows stay in sync.
                  width: 28,
                  height: 56,
                  flexShrink: 0,
                  borderRadius: PRODUCT_IMAGE_RADIUS.thumbArrow,
                  background: "#000000",
                  border: "1px solid #000000",
                  color: "#FFFFFF",
                  cursor: "pointer",
                  display: "grid",
                  placeItems: "center",
                  padding: 0,
                  fontSize: 18,
                  lineHeight: 1,
                  fontWeight: 700,
                }}
              >
                <span aria-hidden>‹</span>
              </button>
            ) : null}
          <div
            ref={thumbsScrollerRef}
            data-nex-product-gallery-thumbs
            data-nex-product-gallery-thumbs-orientation="horizontal"
            role="list"
            aria-label="Product images"
            style={{
              display: "flex",
              flexDirection: "row",
              gap: 8,
              // Owner directive 2026-12-01 · cap the visible strip
              // at ~three tile widths (3 × 56 + 2 × 8 = 184px) so a
              // 4th / 5th thumbnail always overflows and the arrow
              // buttons have a real scroll range (previously the
              // strip stretched to fill the row, content fit, and
              // scrollBy() had nothing to move). Native touch /
              // trackpad scroll still works.
              width: 184,
              maxWidth: "100%",
              flex: "0 0 auto",
              overflowX: "auto",
              scrollBehavior: "smooth",
            }}
          >
            {imageMedia.map((src, i) => {
              const isActive = src === activeImage;
              return (
                <button
                  key={`thumb-${i}`}
                  type="button"
                  role="listitem"
                  data-nex-product-thumb-index={i}
                  aria-label={`Show image ${i + 1}`}
                  aria-pressed={isActive}
                  onClick={() => setActiveImage(src)}
                  style={{
                    // Owner directive 2026-11-30 (fifth pass) · tile
                    // fills with the product image · no white top/
                    // bottom bars.  Padding + "#fff" background gone,
                    // object-fit swapped to cover so a landscape
                    // image fills the tile instead of letter-boxing
                    // into it.
                    width: 56,
                    height: 56,
                    minWidth: 44,
                    minHeight: 44,
                    flexShrink: 0,
                    // Global product-page rule sealed 2026-12-01 § 1 ·
                    // thumbnail radii live in the shared tokens module
                    // (outer 12 / inner 10) so the two surfaces stay
                    // in sync forever.
                    borderRadius: PRODUCT_IMAGE_RADIUS.thumbOuter,
                    background: "transparent",
                    border: isActive
                      ? `2px solid ${ORANGE}`
                      : "1px solid rgba(0,0,0,0.08)",
                    padding: 0,
                    cursor: "pointer",
                    overflow: "hidden",
                    display: "block",
                  }}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={src}
                    alt=""
                    style={{
                      width: "100%",
                      height: "100%",
                      objectFit: "cover",
                      borderRadius: PRODUCT_IMAGE_RADIUS.thumbInner,
                      display: "block",
                    }}
                  />
                </button>
              );
            })}
            {/* Video tile · only rendered when a real product video
                exists. Owner directive 2026-11-29 (fifteenth pass) ·
                no "coming soon" placeholder. */}
            {videoMediaUrl ? (
              <button
                type="button"
                data-nex-product-gallery-video-slot
                data-nex-product-gallery-video-active={
                  videoMediaUrl === activeImage ? "true" : "false"
                }
                role="listitem"
                aria-label="Play product video"
                aria-pressed={videoMediaUrl === activeImage}
                onClick={() => setActiveImage(videoMediaUrl)}
                style={{
                  width: 56,
                  height: 56,
                  minWidth: 44,
                  minHeight: 44,
                  flexShrink: 0,
                  // Shared thumb-outer token · matches the image
                  // thumbs so the video tile reads as a peer slot.
                  borderRadius: PRODUCT_IMAGE_RADIUS.thumbOuter,
                  background: "#111418",
                  border:
                    videoMediaUrl === activeImage
                      ? `2px solid ${ORANGE}`
                      : "1px solid rgba(0,0,0,0.12)",
                  cursor: "pointer",
                  padding: 0,
                  position: "relative",
                  display: "grid",
                  placeItems: "center",
                  color: "#fff",
                  overflow: "hidden",
                }}
              >
                <video
                  src={videoMediaUrl}
                  muted
                  playsInline
                  preload="metadata"
                  aria-hidden
                  style={{
                    position: "absolute",
                    inset: 0,
                    width: "100%",
                    height: "100%",
                    objectFit: "cover",
                    opacity: 0.55,
                    pointerEvents: "none",
                  }}
                />
                <svg
                  width="22"
                  height="22"
                  viewBox="0 0 24 24"
                  fill="currentColor"
                  aria-hidden
                  style={{
                    position: "relative",
                    filter: "drop-shadow(0 1px 2px rgba(0,0,0,0.65))",
                  }}
                >
                  <path d="M8 5v14l11-7z" />
                </svg>
              </button>
            ) : null}
          </div>
            {/* Owner directive 2026-12-01 · right-arrow button, same
                reveal rule as the left arrow. */}
            {imageMedia.length + (videoMediaUrl ? 1 : 0) > 3 ? (
              <button
                type="button"
                data-nex-product-gallery-thumbs-arrow="right"
                aria-label="Scroll thumbnails right"
                onClick={() => scrollThumbs(192)}
                style={{
                  // Thumb-scroll arrow · shared token (see left arrow).
                  width: 28,
                  height: 56,
                  flexShrink: 0,
                  borderRadius: PRODUCT_IMAGE_RADIUS.thumbArrow,
                  background: "#000000",
                  border: "1px solid #000000",
                  color: "#FFFFFF",
                  cursor: "pointer",
                  display: "grid",
                  placeItems: "center",
                  padding: 0,
                  fontSize: 18,
                  lineHeight: 1,
                  fontWeight: 700,
                }}
              >
                <span aria-hidden>›</span>
              </button>
            ) : null}
          </div>
        ) : null}

        {/* Owner directive 2026-11-28 (ninth pass) · color-variant
            swatches footer. Renders only when the seller has uploaded
            per-color variant images · absent / empty → no footer. Tap
            a swatch to swap the main image (and keep the lightbox in
            sync via the shared activeImage state). */}
        {colorVariants && colorVariants.length > 0 ? (
          <div
            data-nex-product-gallery-color-variants
            role="list"
            aria-label="Color variants"
            style={{
              display: "flex",
              flexDirection: "row",
              flexWrap: "wrap",
              gap: 10,
              paddingTop: 4,
            }}
          >
            {colorVariants
              .filter(
                (v): v is { color: string; imageUrl: string; label?: string | null } =>
                  typeof v?.color === "string" &&
                  typeof v?.imageUrl === "string" &&
                  v.imageUrl.length > 0,
              )
              .map((v) => {
                const isActive = v.imageUrl === activeImage;
                return (
                  <button
                    key={`${v.color}-${v.imageUrl}`}
                    type="button"
                    role="listitem"
                    data-nex-product-color-variant
                    data-nex-product-color-variant-active={isActive ? "true" : "false"}
                    aria-label={`Color variant · ${v.label ?? v.color}`}
                    aria-pressed={isActive}
                    onClick={() => setActiveImage(v.imageUrl)}
                    style={{
                      width: 30,
                      height: 30,
                      borderRadius: 999,
                      background: v.color,
                      cursor: "pointer",
                      border: isActive
                        ? `3px solid ${ORANGE}`
                        : "1px solid rgba(0,0,0,0.12)",
                      padding: 0,
                      boxShadow: isActive ? "0 0 0 2px #fff inset" : "none",
                    }}
                  />
                );
              })}
          </div>
        ) : null}
      </div>

      {/* Owner directive 2026-11-29 (second pass) · sibling-product
          thumbnail strip. Sits directly under the main gallery so the
          buyer can pivot to another item in the same category without
          going back to the catalog (the Categories "All" view now
          collapses each section to a single lead card · siblings are
          surfaced here instead of there). Only renders when the
          server resolved at least one sibling with the SAME
          section_id. Each thumb is a plain anchor (full-page nav) so
          intent, scroll, cache and the product-page server render
          stay predictable. No fabricated images — a sibling with a
          null image_url shows a labelled placeholder tile. */}
      {siblingProducts.length > 0 ? (
        <div
          data-nex-product-sibling-thumbs
          role="list"
          aria-label="More in this category"
          style={{
            display: "flex",
            flexDirection: "row",
            gap: 8,
            width: "100%",
            overflowX: "auto",
            marginTop: 10,
            paddingBottom: 4,
          }}
        >
          {siblingProducts.map((sib) => (
            /* Owner directive 2026-11-30 (sixth pass) · sibling
               thumbnails no longer navigate to another product
               page. Tapping one swaps the MAIN gallery image to
               that sibling's image — same behaviour as tapping a
               thumbnail from the current product's own gallery
               strip. Keeps no-white, cover-fit, landscape-safe
               tiles from the fifth pass. The sibling with no
               image_url stays a disabled placeholder (nothing to
               swap in). */
            <button
              key={`sibling-${sib.id}`}
              type="button"
              onClick={() => {
                if (sib.image_url) setActiveImage(sib.image_url);
              }}
              disabled={!sib.image_url}
              role="listitem"
              data-nex-product-sibling-thumb
              aria-label={`Show ${sib.name} image`}
              style={{
                width: 72,
                height: 72,
                minWidth: 56,
                minHeight: 56,
                flexShrink: 0,
                borderRadius: 12,
                background: "transparent",
                border: "1px solid rgba(0,0,0,0.08)",
                padding: 0,
                overflow: "hidden",
                display: "block",
                cursor: sib.image_url ? "pointer" : "default",
              }}
            >
              {sib.image_url ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={sib.image_url}
                  alt={sib.name}
                  style={{
                    width: "100%",
                    height: "100%",
                    objectFit: "cover",
                    borderRadius: 11,
                    display: "block",
                  }}
                />
              ) : (
                <span
                  aria-hidden
                  style={{
                    width: "100%",
                    height: "100%",
                    display: "grid",
                    placeItems: "center",
                    fontSize: 10,
                    fontWeight: 700,
                    color: "#7D9BC0",
                    background: PLACEHOLDER_BG,
                    borderRadius: 11,
                  }}
                >
                  {sib.name.slice(0, 18)}
                </span>
              )}
            </button>
          ))}
        </div>
      ) : null}

      {/* ── Title · optional star row · price + stock pill ──────
          Star row is gated on a non-null `rating` prop · the live
          /nex-native/product/<id> route still passes nothing so the
          row stays hidden on the real page until a rating backend
          exists. The /nex-native/product/preview route passes a mock
          rating so this matches the sealed 2026-11-16 layout mock. */}
      {/* Owner directive 2026-11-29 · info block (title · description ·
          price · qty · stock · CTAs) sits tight under the thumbnail
          strip. The sixteenth-pass 28px gap is removed per owner
          instruction so there is no empty band between the gallery
          and the product name. */}
      <header style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 8 }}>
        <h1
          data-nex-product-title
          style={{
            margin: 0,
            fontSize: 22,
            fontWeight: 900,
            lineHeight: 1.2,
            letterSpacing: "-0.015em",
            color: INK,
            wordBreak: "break-word",
          }}
        >
          {product.name}
        </h1>

        {/* Owner directive 2026-11-29 · description sits directly under
            the image+title · moved up from its previous slot below the
            price/stock/qty row so buyers read what the product IS before
            price. 4-line clamp + chevron-drop behaviour unchanged. */}
        {hasDescription ? (
          <section
            data-nex-product-description
            aria-label="Product description"
          >
            <div
              style={{
                position: "relative",
                display: "flex",
                alignItems: "flex-start",
                gap: 8,
              }}
            >
              <p
                style={{
                  margin: 0,
                  flex: 1,
                  fontSize: 14,
                  lineHeight: 1.55,
                  color: INK_DIM,
                  whiteSpace: "pre-wrap",
                  display: descExpanded ? "block" : "-webkit-box",
                  WebkitLineClamp: descExpanded ? undefined : DESC_PREVIEW_CLAMP,
                  WebkitBoxOrient: "vertical",
                  overflow: "hidden",
                }}
              >
                {descriptionText}
              </p>
              {hasExpandable ? (
                <button
                  type="button"
                  data-nex-product-read-toggle
                  aria-expanded={descExpanded}
                  aria-label={
                    descExpanded
                      ? "Collapse description"
                      : "Expand description and specs"
                  }
                  onClick={() => setDescExpanded((v) => !v)}
                  style={{
                    flexShrink: 0,
                    width: 32,
                    height: 32,
                    minWidth: 32,
                    padding: 0,
                    marginTop: -2,
                    borderRadius: 999,
                    // Owner directive 2026-11-30 (seventh pass) ·
                    // specs toggle is now a heart-beat orange pill
                    // so buyers notice it. Pulses only while
                    // collapsed (prompting the open gesture) and
                    // goes solid once the sheet is expanded.
                    background: ORANGE,
                    border: "1px solid rgba(200,75,0,0.9)",
                    color: "#fff",
                    cursor: "pointer",
                    display: "inline-flex",
                    alignItems: "center",
                    justifyContent: "center",
                    transition: "transform 160ms ease",
                    transform: descExpanded ? "rotate(180deg)" : "rotate(0deg)",
                    animation: descExpanded
                      ? undefined
                      : "nex-product-specs-heartbeat 1.6s ease-in-out infinite",
                  }}
                >
                  <ChevronDown />
                </button>
              ) : null}
            </div>

            {/* Expanded block · real specs only · from product.spec +
                dispatch_time / sample_request_time (same fields the
                existing category/upload system persists). Nothing
                hard-coded. */}
            {descExpanded && hasSpecs ? (
              // Owner directive 2026-11-30 · the inline spec <dl> is
              // replaced by `ProductSpecificationSheet` · a premium,
              // grouped, two-column spec chart reused across NEX
              // Shop. Same data (specEntries) · new presentation.
              // Container still owns the scroll-into-view ref so the
              // 2026-11-16 open-and-scroll behaviour is preserved.
              <ProductSpecificationSheet
                scrollRef={specsRef}
                entries={specEntries}
              />
            ) : null}

          </section>
        ) : null}

        {effectiveRating ? (
          <button
            type="button"
            data-nex-product-rating
            data-nex-product-rating-source={demoOn && demoSummary.count > 0 ? "demo" : "prop"}
            aria-label={`Rated ${effectiveRating.score.toFixed(1)} out of 5 from ${formatReviewCount(effectiveRating.count)} reviews · tap to view reviews`}
            onClick={() => setReviewsOpen(true)}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 6,
              fontSize: 13,
              color: INK_DIM,
              background: "transparent",
              border: "none",
              padding: 0,
              cursor: "pointer",
              textAlign: "left",
              minHeight: 32,
            }}
          >
            <span aria-hidden style={{ display: "inline-flex", gap: 1 }}>
              {[0, 1, 2, 3, 4].map((i) => {
                const filled = effectiveRating.score - i;
                let fillPct: number;
                if (filled >= 1) fillPct = 100;
                else if (filled <= 0) fillPct = 0;
                else fillPct = Math.round(filled * 100);
                return <StarIcon key={i} fillPct={fillPct} />;
              })}
            </span>
            <span style={{ fontWeight: 800, color: INK }}>
              {effectiveRating.score.toFixed(1)}
            </span>
            <span>({formatReviewCount(effectiveRating.count)} reviews)</span>
          </button>
        ) : null}

        <div
          data-nex-product-price-row
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            flexWrap: "nowrap",
          }}
        >
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              gap: 4,
              minWidth: 0,
              flex: "1 1 auto",
            }}
          >
            <div
              data-nex-product-price
              style={{
                fontSize: 26,
                fontWeight: 900,
                color: ORANGE,
                lineHeight: 1,
              }}
            >
              {effectivePriceLabel}
            </div>
          </div>
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              alignItems: "flex-end",
              gap: 6,
              marginLeft: "auto",
              flex: "0 0 auto",
            }}
          >
            {outOfStock || hasColorPicker ? null : (
              <div
                data-nex-product-qty-row
                aria-label="Quantity"
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 6,
                }}
              >
                <button
                  type="button"
                  data-nex-product-qty-decrement
                  aria-label="Decrease quantity"
                  disabled={quantity <= 1}
                  onClick={() =>
                    setQuantity((q) => (q > 1 ? q - 1 : 1))
                  }
                  style={{
                    width: 32,
                    height: 32,
                    borderRadius: 999,
                    border: "1.5px solid #000000",
                    background: "#000000",
                    color: "#FFFFFF",
                    fontSize: 18,
                    fontWeight: 900,
                    lineHeight: 1,
                    cursor: quantity <= 1 ? "not-allowed" : "pointer",
                    opacity: quantity <= 1 ? 0.45 : 1,
                    display: "grid",
                    placeItems: "center",
                    padding: 0,
                  }}
                >
                  −
                </button>
                <span
                  data-nex-product-qty-value
                  aria-live="polite"
                  style={{
                    minWidth: 20,
                    textAlign: "center",
                    fontSize: 15,
                    fontWeight: 900,
                    color: INK,
                  }}
                >
                  {quantity}
                </span>
                <button
                  type="button"
                  data-nex-product-qty-increment
                  aria-label="Increase quantity"
                  onClick={() => setQuantity((q) => q + 1)}
                  style={{
                    width: 32,
                    height: 32,
                    borderRadius: 999,
                    border: "1.5px solid #000000",
                    background: "#000000",
                    color: "#FFFFFF",
                    fontSize: 18,
                    fontWeight: 900,
                    lineHeight: 1,
                    cursor: "pointer",
                    display: "grid",
                    placeItems: "center",
                    padding: 0,
                  }}
                >
                  +
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* ── Description moved up under the title · see comment above
            the hasDescription block inside the <header>. */}

      {/* ── Postal note + Multi-Buy section ─────────────────────
          Owner directive 2026-12-03 · "Postal Calculated At Check
          Out" is its own full-width row and the Multi-Buy section
          sits immediately underneath it, above every other CTA.
          The panel is hidden when the viewer is the shop owner
          (same visibility as the previous in-actions placement). */}
      <section
        data-nex-product-postage-multibuy
        style={{
          display: "flex",
          flexDirection: "column",
          gap: 8,
          marginTop: 0,
        }}
      >
        <div
          data-nex-product-postage-note
          style={{
            width: "100%",
            fontSize: 12,
            fontWeight: 700,
            color: INK_DIM,
            letterSpacing: "0.01em",
          }}
        >
          Postal Calculated At Check Out
        </div>
        {!viewerIsOwner ? (
          <MultiBuyTierPanel
            quote={multiBuyQuote}
            selectedTier={selectedMultiBuyTier}
            quantity={quantity}
            currency={product.currency}
            onSelectTier={(q) => setQuantity(q)}
          />
        ) : null}
      </section>

      {/* ── Primary CTAs ──────────────────────────────────────── */}
      <section
        data-nex-product-actions
        style={{
          display: "flex",
          flexDirection: "column",
          gap: 10,
          marginTop: 4,
        }}
      >
        {viewerIsOwner ? (
          <p
            data-nex-product-owner-notice
            style={{
              margin: 0,
              padding: "12px 14px",
              borderRadius: 12,
              border: "1px solid rgba(0,175,255,0.4)",
              background: "rgba(0,175,255,0.08)",
              color: "#0B3B5C",
              fontSize: 13,
              lineHeight: 1.45,
            }}
          >
            This is your product. Buyers see &ldquo;Ask Question&rdquo; and
            &ldquo;Add to Cart&rdquo; here. Edit it in your Shop dashboard.
          </p>
        ) : (
          <>
            {/* Owner directive 2026-12-01 (fifth pass) · the Ask
                Question button drops to the bottom of the CTA stack
                (below the pack picker, pouch cross-sell, running
                total and Add to Cart). Wrapper `order: 1` is enough
                because every other item in the flex-column uses the
                default order 0 or a lower negative order. The three
                mutually-exclusive Ask Question variants
                (demo/guest/signed-in form) share the same wrapper so
                the ordering is identical across audiences. */}
            <div
              data-nex-product-ask-seller-wrapper
              style={{ order: 1, width: "100%" }}
            >
            {demoMode ? (
              <button
                type="button"
                data-nex-product-ask-seller
                data-nex-product-demo
                aria-label="Ask question (preview mode)"
                onClick={() =>
                  setDemoNotice("Preview mode · Ask Question is disabled")
                }
                style={{
                  width: "100%",
                  minHeight: 52,
                  padding: "14px 18px",
                  borderRadius: 999,
                  background: ORANGE,
                  color: "#fff",
                  border: "none",
                  fontSize: 16,
                  fontWeight: 900,
                  letterSpacing: "0.01em",
                  cursor: "pointer",
                  boxShadow: `0 10px 24px ${ORANGE}55`,
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 8,
                }}
              >
                <span aria-hidden>💬</span>
                Ask Question
              </button>
            ) : isGuest ? (
              /* Owner directive 2026-11-30 · COMPOSE-FIRST entry · F3
                 supersedes the auth-gate modal on guest Ask Question.
                 Route directly to the product-context anon chat preview
                 so the composer is immediately usable. The registration
                 popup fires only AFTER the customer writes their
                 question and presses Send (inside _anon-preview.tsx),
                 never at open-chat time. Preserves product context via
                 the `product` query param consumed by the chat preview. */
              <button
                type="button"
                data-nex-product-ask-seller
                data-nex-product-ask-seller-guest
                aria-label="Ask question about this product"
                onClick={() =>
                  router.push(
                    `/nex-native/${business.slug}/chat?product=${encodeURIComponent(
                      product.id,
                    )}`,
                  )
                }
                style={{
                  width: "100%",
                  minHeight: 52,
                  padding: "14px 18px",
                  borderRadius: 999,
                  background: ORANGE,
                  color: "#fff",
                  border: "none",
                  fontSize: 16,
                  fontWeight: 900,
                  letterSpacing: "0.01em",
                  cursor: "pointer",
                  boxShadow: `0 10px 24px ${ORANGE}55`,
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 8,
                }}
              >
                <span aria-hidden>💬</span>
                Ask Question
              </button>
            ) : (
              <form action={askSellerAction} style={{ margin: 0 }}>
                <input type="hidden" name="product_id" value={product.id} />
                <button
                  type="submit"
                  data-nex-product-ask-seller
                  aria-label="Ask question about this product"
                  style={{
                    width: "100%",
                    minHeight: 52,
                    padding: "14px 18px",
                    borderRadius: 999,
                    background: ORANGE,
                    color: "#fff",
                    border: "none",
                    fontSize: 16,
                    fontWeight: 900,
                    letterSpacing: "0.01em",
                    cursor: "pointer",
                    boxShadow: `0 10px 24px ${ORANGE}55`,
                    display: "inline-flex",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 8,
                  }}
                  onMouseDown={(e) => {
                    (e.currentTarget as HTMLButtonElement).style.background =
                      ORANGE_DARK;
                  }}
                  onMouseUp={(e) => {
                    (e.currentTarget as HTMLButtonElement).style.background =
                      ORANGE;
                  }}
                >
                  <span aria-hidden>💬</span>
                  Ask Question
                </button>
              </form>
            )}
            </div>

            {/* Owner directive 2026-11-30 · segmented size picker
                for products carrying the sealed `__sizes` substrate
                (30 kg - 50 kg Lifting Bag: 30 kg £10.99 / 50 kg
                £12.99). Selecting a size swaps the displayed unit
                price AND the unit price of every cart line the buyer
                drops from the colour stepper below. Order -3 parks
                this control at the very top of the primary-CTA
                stack · above the colour block (-2) and the Add N to
                Cart button (-1). Rendered only when live, not demo. */}
            {hasSizePicker && !outOfStock && !demoMode ? (
              <div
                data-nex-product-sizes-block
                style={{
                  order: -3,
                  display: "flex",
                  flexDirection: "column",
                  gap: 10,
                  padding: "14px 14px 12px",
                  background: "#EEF1F4",
                  border: "1px solid rgba(0,0,0,0.08)",
                  borderRadius: 14,
                  boxShadow: "0 4px 10px rgba(0,0,0,0.04)",
                }}
              >
                {/* Owner directive 2026-12-01 (fourth pass) · the
                    "Selected" chip now heart-beats (two quick scale
                    pulses then a rest) and shows a looping running-
                    text ticker instead of a static "Selected". The
                    marquee uses two duplicate tracks offset by -50%
                    so the loop is seamless with no visible jump.
                    prefers-reduced-motion stops both animations. */}
                <style>{`
                  @keyframes nex-product-size-select-heartbeat {
                    0%   { transform: scale(1); }
                    14%  { transform: scale(1.06); }
                    28%  { transform: scale(1); }
                    42%  { transform: scale(1.06); }
                    70%  { transform: scale(1); }
                    100% { transform: scale(1); }
                  }
                  @keyframes nex-product-size-select-marquee {
                    0%   { transform: translateX(0); }
                    100% { transform: translateX(-50%); }
                  }
                  .nex-product-size-select-chip-heartbeat {
                    animation: nex-product-size-select-heartbeat 1.2s ease-in-out infinite;
                    transform-origin: 50% 50%;
                    will-change: transform;
                  }
                  .nex-product-size-select-marquee-track {
                    animation: nex-product-size-select-marquee 9s linear infinite;
                    will-change: transform;
                  }
                  @media (prefers-reduced-motion: reduce) {
                    .nex-product-size-select-chip-heartbeat { animation: none !important; }
                    .nex-product-size-select-marquee-track { animation: none !important; }
                  }
                `}</style>
                {/* Owner directive 2026-12-01 (fourteenth pass) · the
                    same size-picker block now serves two distinct
                    product classes: accessory PACKS (names like "1
                    unit · solo pack", "2 unit · duo pack") and
                    clothing SIZES (S, M, L, XL, XXL, XXXL). When every
                    entry name starts with a digit we stay in pack
                    mode (heading "Quantity", "free hands-free headset"
                    subline, landscape pack-image card with marquee).
                    When no entry starts with a digit we flip into
                    clothing mode (heading "Size", "Choose your size"
                    subline · compact circle grid · no outer
                    containers), matching the founder's "no containers
                    for size selecting · circles on row — 2 rows"
                    directive 2026-12-01 (second pass). */}
                {(() => {
                  const isClothingSizeMode = sizeEntries.every(
                    (e) => !/^\s*\d/.test(e.name),
                  );
                  return (
                    <div
                      style={{
                        display: "flex",
                        flexDirection: "column",
                        gap: 2,
                      }}
                      data-nex-product-size-mode={
                        isClothingSizeMode ? "clothing" : "pack"
                      }
                    >
                      <span
                        style={{
                          fontSize: 11,
                          fontWeight: 800,
                          color: INK,
                          letterSpacing: "0.08em",
                          textTransform: "uppercase",
                        }}
                      >
                        {isClothingSizeMode ? "Size" : "Quantity"}
                      </span>
                      <span
                        style={{
                          fontSize: 12,
                          fontWeight: 700,
                          color: INK_DIM,
                          lineHeight: 1.35,
                        }}
                      >
                        {isClothingSizeMode
                          ? "Choose your size"
                          : "Units sold with each accessory pack with free hands-free headset"}
                      </span>
                    </div>
                  );
                })()}
                <div
                  role="radiogroup"
                  aria-label="Unit"
                  data-nex-product-size-radiogroup
                  data-nex-product-size-radiogroup-mode={
                    sizeEntries.every((e) => !/^\s*\d/.test(e.name))
                      ? "clothing"
                      : "pack"
                  }
                  style={
                    // Owner directive 2026-12-01 (second pass) · clothing
                    // mode renders as a small compact circle grid that
                    // wraps to 2 rows. Pack mode keeps the single-column
                    // landscape-card stack from the 2026-12-01 directive.
                    sizeEntries.every((e) => !/^\s*\d/.test(e.name))
                      ? {
                          display: "flex",
                          flexDirection: "row",
                          flexWrap: "wrap",
                          gap: 10,
                          rowGap: 12,
                          alignItems: "flex-start",
                        }
                      : {
                          display: "grid",
                          gridTemplateColumns: "minmax(0, 1fr)",
                          gap: 10,
                        }
                  }
                >
                  {sizeEntries.map((s) => {
                    const active = selectedSize?.name === s.name;
                    const packImageUrl: string | null =
                      typeof (s as { image_url?: unknown }).image_url ===
                      "string"
                        ? ((s as { image_url?: string }).image_url ?? null)
                        : null;
                    let sizeLabel: string;
                    try {
                      sizeLabel = new Intl.NumberFormat("en-IE", {
                        style: "currency",
                        currency: product.currency,
                        maximumFractionDigits: 2,
                      }).format(s.price_pence / 100);
                    } catch {
                      sizeLabel = `${product.currency} ${(
                        s.price_pence / 100
                      ).toFixed(2)}`;
                    }
                    // Owner directive 2026-12-01 (fourteenth pass) ·
                    // when every entry is a clothing size (no digit
                    // prefix anywhere in the list) the row renders as
                    // a compact chip: size label on the left, price on
                    // the right, orange "Select" / green "Selected"
                    // pill underneath. No pack image, no marquee, no
                    // "N Unit" relabelling.
                    const isClothingSize = !/^\s*\d/.test(s.name);
                    const unitMatch = s.name.match(/^\s*(\d+)/);
                    const unitLabel = unitMatch
                      ? `${unitMatch[1]} Unit`
                      : s.name;

                    if (isClothingSize) {
                      // Owner directive 2026-12-01 (second pass) · the
                      // clothing-size button is now a BARE circle. No
                      // outer rounded-rectangle container, no two-row
                      // "name + price · Select pill" stack. The circle
                      // itself IS the control: unselected renders the
                      // size name inside an orange circle; selected
                      // flips to BLACK with a GREEN ✓. The entry's
                      // price lives directly beneath the circle as a
                      // small label, so the full size grid reads as a
                      // compact two-row section.
                      return (
                        <button
                          key={`size-${s.name}`}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          aria-label={`${s.name} · ${sizeLabel}${active ? " · selected" : ""}`}
                          data-nex-product-size
                          data-nex-product-size-name={s.name}
                          data-nex-product-size-active={active ? "1" : "0"}
                          onClick={() => setSelectedSizeName(s.name)}
                          style={{
                            display: "inline-flex",
                            flexDirection: "column",
                            alignItems: "center",
                            justifyContent: "flex-start",
                            gap: 4,
                            padding: 0,
                            margin: 0,
                            background: "transparent",
                            border: "none",
                            cursor: "pointer",
                            width: 56,
                          }}
                        >
                          <span
                            aria-hidden
                            data-nex-product-size-select-chip
                            data-nex-product-size-select-chip-active={
                              active ? "1" : "0"
                            }
                            style={{
                              display: "inline-flex",
                              alignItems: "center",
                              justifyContent: "center",
                              width: 48,
                              height: 48,
                              borderRadius: "50%",
                              background: active ? "#000000" : ORANGE,
                              border: active
                                ? "2px solid #FFFFFF"
                                : "2px solid rgba(255,255,255,0.75)",
                              color: active ? "#22C55E" : "#FFFFFF",
                              fontSize: active ? 22 : 14,
                              fontWeight: 900,
                              lineHeight: 1,
                              boxShadow: active
                                ? "0 3px 8px rgba(0,0,0,0.3)"
                                : "0 1px 3px rgba(0,0,0,0.15)",
                              letterSpacing: 0,
                              textTransform: "uppercase",
                              transition:
                                "background 120ms ease, color 120ms ease",
                            }}
                          >
                            {active ? "✓" : s.name}
                          </span>
                          <span
                            data-nex-product-size-price
                            style={{
                              fontSize: 11,
                              fontWeight: 900,
                              lineHeight: 1.1,
                              color: active ? ORANGE : INK_DIM,
                              whiteSpace: "nowrap",
                              textAlign: "center",
                            }}
                          >
                            {sizeLabel}
                          </span>
                        </button>
                      );
                    }
                    // Pack mode (walkie-talkie, lifting bag, etc)
                    // continues to render the landscape card with
                    // image + marquee below.
                    return (
                      <button
                        key={`size-${s.name}`}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        aria-label={`${s.name} · ${sizeLabel}${active ? " · selected" : ""}`}
                        data-nex-product-size
                        data-nex-product-size-name={s.name}
                        data-nex-product-size-active={active ? "1" : "0"}
                        onClick={() => setSelectedSizeName(s.name)}
                        style={{
                          display: "flex",
                          flexDirection: "column",
                          alignItems: "stretch",
                          justifyContent: "flex-start",
                          gap: 8,
                          padding: 10,
                          borderRadius: 14,
                          border: active
                            ? `2px solid ${ORANGE}`
                            : "1.5px solid rgba(0,0,0,0.14)",
                          background: active ? "#FFFFFF" : "#F7F8FA",
                          color: INK,
                          fontWeight: 900,
                          cursor: "pointer",
                          textAlign: "left",
                          boxShadow: active
                            ? `0 4px 10px ${ORANGE}33`
                            : "0 1px 2px rgba(0,0,0,0.04)",
                          transition:
                            "background 120ms ease, border-color 120ms ease, box-shadow 120ms ease",
                        }}
                      >
                        {/* Landscape pack image · 16:9 frame with a
                            selection indicator overlaid in the top-
                            right corner: a round black circle that
                            renders a green ✓ tick when the card is
                            selected. Uses the entry's `image_url`
                            when the owner has supplied it; otherwise
                            a light placeholder box reserves the
                            space. */}
                        <div
                          style={{
                            position: "relative",
                            width: "100%",
                          }}
                        >
                          {packImageUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={packImageUrl}
                              alt=""
                              style={{
                                width: "100%",
                                aspectRatio: "16 / 9",
                                objectFit: "cover",
                                borderRadius: 10,
                                background: PLACEHOLDER_BG,
                                display: "block",
                              }}
                            />
                          ) : (
                            <div
                              aria-hidden
                              style={{
                                width: "100%",
                                aspectRatio: "16 / 9",
                                borderRadius: 10,
                                background: PLACEHOLDER_BG,
                                display: "grid",
                                placeItems: "center",
                                color: INK_SOFT,
                                fontSize: 10,
                                fontWeight: 800,
                                letterSpacing: "0.1em",
                                textTransform: "uppercase",
                              }}
                            >
                              Pack image
                            </div>
                          )}
                          <span
                            aria-hidden
                            data-nex-product-size-indicator
                            data-nex-product-size-indicator-active={
                              active ? "1" : "0"
                            }
                            style={{
                              position: "absolute",
                              top: 8,
                              right: 8,
                              width: 28,
                              height: 28,
                              borderRadius: "50%",
                              background: "#000000",
                              border: "2px solid #FFFFFF",
                              display: "inline-flex",
                              alignItems: "center",
                              justifyContent: "center",
                              color: "#22C55E",
                              fontSize: 16,
                              fontWeight: 900,
                              lineHeight: 1,
                              boxShadow: "0 2px 6px rgba(0,0,0,0.3)",
                            }}
                          >
                            {active ? "✓" : ""}
                          </span>
                        </div>
                        <span
                          style={{
                            display: "flex",
                            flexDirection: "row",
                            alignItems: "center",
                            justifyContent: "space-between",
                            gap: 8,
                            padding: "2px 2px 0 2px",
                          }}
                        >
                          <span style={{ fontSize: 15, lineHeight: 1.1 }}>
                            {unitLabel}
                          </span>
                          <span
                            style={{
                              fontSize: 13,
                              fontWeight: 900,
                              color: active ? ORANGE : INK_DIM,
                              lineHeight: 1.1,
                              whiteSpace: "nowrap",
                            }}
                          >
                            {sizeLabel}
                          </span>
                        </span>
                        {/* Owner directive 2026-12-01 (second pass) ·
                            size-select chip below the pack image is a
                            round circle that matches the clothing-
                            mode chip: BLACK with a GREEN ✓ when the
                            pack is chosen · ORANGE "PICK" circle when
                            unselected. Replaces the previous capsule
                            marquee. The top-right corner indicator on
                            the pack image above is unchanged. Same
                            test hook preserved. */}
                        <span
                          aria-hidden
                          data-nex-product-size-select-chip
                          data-nex-product-size-select-chip-active={
                            active ? "1" : "0"
                          }
                          className={
                            active
                              ? "nex-product-size-select-chip-heartbeat"
                              : undefined
                          }
                          style={{
                            alignSelf: "center",
                            marginTop: 2,
                            display: "inline-flex",
                            alignItems: "center",
                            justifyContent: "center",
                            width: 40,
                            height: 40,
                            borderRadius: "50%",
                            background: active ? "#000000" : ORANGE,
                            border: active
                              ? "2px solid #FFFFFF"
                              : "2px solid rgba(255,255,255,0.65)",
                            color: active ? "#22C55E" : "#FFFFFF",
                            fontSize: active ? 20 : 11,
                            fontWeight: 900,
                            lineHeight: 1,
                            boxShadow: active
                              ? "0 2px 6px rgba(0,0,0,0.3)"
                              : "0 1px 3px rgba(0,0,0,0.15)",
                            letterSpacing: active ? 0 : "0.04em",
                            textTransform: "uppercase",
                          }}
                        >
                          {active ? "✓" : "PICK"}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : null}

            {/* Owner directive 2026-11-30 · per-colour quantity
                stepper for products carrying the sealed `__colors`
                substrate (Tool Safety Lanyards: Black / Yellow /
                Green / Red / Orange, £2.50 each). Each row is
                independent · the buyer can set any mix of per-colour
                quantities and one tap of the primary button drops
                every non-zero colour into the cart as its own line
                (dedupe key varies by `variants: ["Colour: <name>"]`
                so colours never fold together). Rendered only when
                not sold out and not in demo/owner preview. */}
            {hasColorPicker && !outOfStock && !demoMode ? (
              <div
                data-nex-product-colors-block
                style={{
                  // Owner directive 2026-11-30 (fourth pass) · the
                  // colour-stepper container sits at the top of the
                  // primary-CTA stack (order -2) with the "Add N to
                  // Cart" button rendered as a SIBLING below it
                  // (order -1), and Ask Question drops below that
                  // (default order 0). Parent section is flex-
                  // column so this order triple keeps the DOM clean.
                  order: -2,
                  display: "flex",
                  flexDirection: "column",
                  gap: 10,
                  padding: "14px 14px 12px",
                  // Owner directive 2026-11-30 (second pass) ·
                  // container light-grey panel, not pure white, so
                  // the orange stepper buttons read as the active
                  // elements.
                  background: "#EEF1F4",
                  border: "1px solid rgba(0,0,0,0.08)",
                  borderRadius: 14,
                  boxShadow: "0 4px 10px rgba(0,0,0,0.04)",
                }}
              >
                <div
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    gap: 2,
                  }}
                >
                  <span
                    style={{
                      fontSize: 14,
                      fontWeight: 900,
                      color: INK,
                      letterSpacing: "0.01em",
                    }}
                  >
                    {hasSizePicker && selectedSize
                      ? `Colors Available · ${selectedSize.name}`
                      : "Colors Available"}
                  </span>
                  <span
                    style={{
                      fontSize: 12,
                      fontWeight: 700,
                      color: INK_DIM,
                    }}
                  >
                    {totalSelectedColorQty === 0
                      ? hasSizePicker && selectedSize
                        ? `select quantity per color at ${selectedSize.name}`
                        : "select quantity per color"
                      : `${totalSelectedColorQty} selected`}
                  </span>
                </div>
                {colorEntries.map((entry) => {
                  const qty = colorQuantities[entry.name] ?? 0;
                  // Owner directive 2026-11-30 (third pass) · stepper
                  // buttons wear the row's own lanyard hex so each
                  // colour-row reads as a matched set. Pick a glyph
                  // colour (white vs dark ink) based on relative
                  // luminance so the "−" / "+" stay legible on every
                  // swatch (dark on Yellow, white on Black/Red/
                  // Green/Orange).
                  const stepperBg = entry.hex;
                  const stepperBorder = "rgba(0,0,0,0.18)";
                  const hexInt = parseInt(
                    entry.hex.replace("#", ""),
                    16,
                  );
                  const r = (hexInt >> 16) & 0xff;
                  const g = (hexInt >> 8) & 0xff;
                  const b = hexInt & 0xff;
                  const luminance =
                    0.299 * r + 0.587 * g + 0.114 * b;
                  const stepperGlyph = luminance > 165 ? INK : "#FFFFFF";
                  return (
                    <div
                      key={`color-row-${entry.name}`}
                      data-nex-product-color-row
                      data-nex-product-color-name={entry.name}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 10,
                      }}
                    >
                      <span
                        aria-hidden
                        style={{
                          width: 26,
                          height: 26,
                          borderRadius: 999,
                          background: entry.hex,
                          border:
                            entry.hex.toUpperCase() === "#FFFFFF"
                              ? "1px solid rgba(0,0,0,0.25)"
                              : "1px solid rgba(0,0,0,0.12)",
                          flexShrink: 0,
                        }}
                      />
                      <span
                        style={{
                          flex: 1,
                          fontSize: 14,
                          fontWeight: 700,
                          color: INK,
                        }}
                      >
                        {entry.name}
                      </span>
                      <div
                        aria-label={`Quantity for ${entry.name}`}
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: 6,
                        }}
                      >
                        <button
                          type="button"
                          data-nex-product-color-decrement
                          aria-label={`Decrease ${entry.name} quantity`}
                          disabled={qty <= 0}
                          onClick={() =>
                            setColorQuantities((prev) => {
                              const cur = prev[entry.name] ?? 0;
                              if (cur <= 0) return prev;
                              const next = { ...prev };
                              if (cur - 1 <= 0) delete next[entry.name];
                              else next[entry.name] = cur - 1;
                              return next;
                            })
                          }
                          style={{
                            // Owner directive 2026-11-30 (third
                            // pass) · stepper buttons wear this
                            // row's lanyard hex so each row reads
                            // as a matched set (black row → black
                            // buttons, yellow row → yellow, etc.).
                            width: 30,
                            height: 30,
                            borderRadius: 999,
                            border: `1.5px solid ${stepperBorder}`,
                            background: stepperBg,
                            color: stepperGlyph,
                            fontSize: 16,
                            fontWeight: 900,
                            lineHeight: 1,
                            cursor: qty <= 0 ? "not-allowed" : "pointer",
                            opacity: qty <= 0 ? 0.45 : 1,
                            display: "grid",
                            placeItems: "center",
                            padding: 0,
                            boxShadow: "0 2px 6px rgba(0,0,0,0.18)",
                          }}
                        >
                          −
                        </button>
                        <span
                          aria-live="polite"
                          data-nex-product-color-qty
                          style={{
                            minWidth: 22,
                            textAlign: "center",
                            fontSize: 14,
                            fontWeight: 900,
                            color: INK,
                          }}
                        >
                          {qty}
                        </span>
                        <button
                          type="button"
                          data-nex-product-color-increment
                          aria-label={`Increase ${entry.name} quantity`}
                          onClick={() =>
                            setColorQuantities((prev) => ({
                              ...prev,
                              [entry.name]: (prev[entry.name] ?? 0) + 1,
                            }))
                          }
                          style={{
                            // Owner directive 2026-11-30 (third
                            // pass) · increment matches decrement
                            // so both chips read as a single pair
                            // in the row's own lanyard colour.
                            width: 30,
                            height: 30,
                            borderRadius: 999,
                            border: `1.5px solid ${stepperBorder}`,
                            background: stepperBg,
                            color: stepperGlyph,
                            fontSize: 16,
                            fontWeight: 900,
                            lineHeight: 1,
                            cursor: "pointer",
                            display: "grid",
                            placeItems: "center",
                            padding: 0,
                            boxShadow: "0 2px 6px rgba(0,0,0,0.18)",
                          }}
                        >
                          +
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : null}

            {/* Owner directive 2026-11-30 (fourth pass) · the
                "Add N to Cart" button is now a sibling BELOW the
                colour-stepper container (not inside it). Order -1
                parks it between the colour block (-2) and Ask
                Question (default 0) in the flex-column CTA stack.
                Only renders when the colour picker itself is
                active. */}
            {hasColorPicker && !outOfStock && !demoMode ? (
              <button
                type="button"
                data-nex-product-add-colors
                disabled={
                  totalSelectedColorQty === 0 ||
                  colorCartState === "pending"
                }
                onClick={addSelectedColorsToCart}
                aria-label="Add selected colours to cart"
                style={{
                  order: -1,
                  width: "100%",
                  minHeight: 52,
                  padding: "14px 18px",
                  borderRadius: 999,
                  background:
                    colorCartState === "failed"
                      ? "linear-gradient(180deg, #FF4B5C 0%, #C8102E 100%)"
                      : colorCartState === "pending" ||
                          colorCartState === "added"
                        ? "linear-gradient(180deg, #166534 0%, #14532D 100%)"
                        : "#FFFFFF",
                  color:
                    colorCartState === "failed" ||
                    colorCartState === "pending" ||
                    colorCartState === "added"
                      ? "#fff"
                      : INK,
                  border:
                    colorCartState === "failed"
                      ? "1px solid rgba(200,16,46,0.65)"
                      : colorCartState === "pending" ||
                          colorCartState === "added"
                        ? "1px solid rgba(20,83,45,0.75)"
                        : "1px solid rgba(255,114,0,0.75)",
                  fontSize: 16,
                  fontWeight: 900,
                  letterSpacing: "0.01em",
                  cursor:
                    totalSelectedColorQty === 0 ||
                    colorCartState === "pending"
                      ? "not-allowed"
                      : "pointer",
                  opacity:
                    totalSelectedColorQty === 0 &&
                    colorCartState === "idle"
                      ? 0.55
                      : 1,
                  boxShadow: "0 4px 10px rgba(0,0,0,0.12)",
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 8,
                }}
              >
                <span aria-hidden>🛒</span>
                {colorCartState === "failed"
                  ? "Not added · tap to retry"
                  : colorCartState === "pending"
                    ? "Adding…"
                    : colorCartState === "added"
                      ? "✓ Added"
                      : totalSelectedColorQty === 0
                        ? "Add to Cart"
                        : `Add ${totalSelectedColorQty} to Cart`}
              </button>
            ) : null}

            {outOfStock ? (
              <p
                data-nex-product-sold-out
                style={{
                  margin: 0,
                  padding: "10px 12px",
                  borderRadius: 12,
                  border: "1px solid rgba(200, 16, 46, 0.4)",
                  background: "rgba(200, 16, 46, 0.08)",
                  color: "#7A0000",
                  fontSize: 12,
                  lineHeight: 1.45,
                }}
              >
                Sold out · you can&rsquo;t add this to your cart right
                now. You can still ask the seller above.
              </p>
            ) : demoMode ? (
              <button
                type="button"
                data-nex-product-demo-add
                onClick={() =>
                  setDemoNotice("Preview mode · Add to Cart is disabled")
                }
                style={{
                  width: "100%",
                  minHeight: 52,
                  padding: "14px 18px",
                  borderRadius: 999,
                  background: "#EDEEF1",
                  color: INK,
                  border: `1.5px solid ${ORANGE}`,
                  fontSize: 16,
                  fontWeight: 900,
                  letterSpacing: "0.01em",
                  cursor: "pointer",
                  boxShadow: "0 6px 16px rgba(0,0,0,0.08)",
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 8,
                }}
              >
                <span aria-hidden>🛒</span>
                Add to Cart
              </button>
            ) : (
              // Owner directive 2026-11-29 · Add to Cart is OPEN TO
              // GUESTS. The old click-time auth gate (Cycle 7
              // 2026-11-24) is removed on purpose · the cart is a
              // localStorage line-list and never persists to the DB
              // until the checkout handoff, so a guest can browse,
              // choose a quantity, and drop the Tool Rig Bag into
              // their cart without signing in. Identity + details
              // are collected only at /nex-native/cart checkout,
              // where the chat handoff to the shop is created.
              //
              // Owner directive 2026-11-30 · products carrying the
              // sealed `__colors` substrate (Tool Safety Lanyards)
              // use a per-colour stepper + multi-line writer
              // rendered elsewhere on the page. Suppress the plain
              // single-line Add-to-Cart button here so there is one
              // unambiguous call-to-action.
              hasColorPicker ? null : (
                <>
                  {/* Owner directive 2026-12-01 · Option 2 cross-sell
                      · matching accessory checkbox (walkie-talkie belt
                      pouch). Renders ONLY when the server hydrated a
                      live `accessoryProduct` from
                      `spec.related.accessory_product_id`. Unchecked by
                      default · tap the row OR the checkbox to toggle
                      · tap the "View" chip to open the accessory's
                      product page in-tab so the buyer can inspect
                      details + full description before deciding. When
                      ticked, the accessory joins the radio in the same
                      Add-to-Cart write via `extras`. When unticked,
                      only the radio line is written. */}
                  {accessoryProduct ? (
                    <>
                    {/* Owner directive 2026-12-01 (sixth pass) ·
                        "Add Ons" section heading sits directly above
                        the pouch cross-sell container so the card
                        reads as an optional add-on, not a required
                        choice. Rendered inside the same conditional
                        so it never orphans when no accessory is
                        wired. */}
                    <div
                      data-nex-product-add-ons-heading
                      style={{
                        marginTop: 4,
                        marginBottom: -2,
                        padding: "0 2px",
                        fontSize: 13,
                        fontWeight: 900,
                        color: INK,
                        letterSpacing: "0.1em",
                        textTransform: "uppercase",
                        lineHeight: 1.1,
                      }}
                    >
                      Purchased with above
                    </div>
                    {/* Owner directive 2026-12-01 (seventh pass) ·
                        collapsible add-on card. Default state shows
                        only the thumbnail + product name; tapping
                        the header toggles a slide-down panel with
                        the description, price, quantity stepper and
                        two orange CTAs (Add to Cart writes the pouch
                        directly to the cart on its own · View Listing
                        navigates to the pouch's product page). The
                        slide uses the `grid-template-rows: 0fr ↔ 1fr`
                        trick so height animates to actual content
                        size without a magic max-height. */}
                    <div
                      data-nex-product-accessory-crosssell
                      data-nex-product-accessory-crosssell-layout="collapsible"
                      data-nex-product-accessory-expanded={
                        accessoryExpanded ? "1" : "0"
                      }
                      style={{
                        display: "flex",
                        flexDirection: "column",
                        alignItems: "stretch",
                        padding: 10,
                        marginTop: 2,
                        borderRadius: 14,
                        border: `1.5px solid ${
                          accessoryExpanded ? ORANGE : "rgba(26,31,43,0.14)"
                        }`,
                        background: accessoryExpanded
                          ? "rgba(255,122,0,0.04)"
                          : "#FFFFFF",
                        boxShadow: accessoryExpanded
                          ? "0 4px 10px rgba(255,122,0,0.12)"
                          : "0 2px 6px rgba(0,0,0,0.04)",
                        transition:
                          "border-color 180ms ease, background 180ms ease, box-shadow 180ms ease",
                        overflow: "hidden",
                      }}
                    >
                      {/* Header row · always visible · image + name
                          + rotating chevron. Entire row is the click
                          target that toggles the expansion. */}
                      <button
                        type="button"
                        onClick={() =>
                          setAccessoryExpanded((v) => !v)
                        }
                        aria-expanded={accessoryExpanded}
                        aria-controls="nex-product-accessory-details"
                        data-nex-product-accessory-toggle
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: 12,
                          padding: 0,
                          background: "transparent",
                          border: "none",
                          cursor: "pointer",
                          width: "100%",
                          textAlign: "left",
                          fontFamily:
                            "Inter, ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif",
                          color: INK,
                        }}
                      >
                        {accessoryProduct.image_url ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={accessoryProduct.image_url}
                            alt=""
                            style={{
                              width: 96,
                              aspectRatio: "16 / 9",
                              objectFit: "cover",
                              borderRadius: 10,
                              background: PLACEHOLDER_BG,
                              display: "block",
                              flex: "0 0 auto",
                            }}
                          />
                        ) : (
                          <div
                            aria-hidden
                            style={{
                              width: 96,
                              aspectRatio: "16 / 9",
                              borderRadius: 10,
                              background: PLACEHOLDER_BG,
                              flex: "0 0 auto",
                            }}
                          />
                        )}
                        <span
                          style={{
                            flex: 1,
                            fontSize: 14,
                            fontWeight: 900,
                            color: INK,
                            lineHeight: 1.25,
                            minWidth: 0,
                          }}
                        >
                          {accessoryProduct.name}
                        </span>
                        <span
                          aria-hidden
                          style={{
                            flex: "0 0 auto",
                            width: 22,
                            height: 22,
                            borderRadius: 999,
                            background: accessoryExpanded
                              ? ORANGE
                              : "rgba(26,31,43,0.08)",
                            color: accessoryExpanded ? "#FFFFFF" : INK_DIM,
                            fontSize: 14,
                            fontWeight: 900,
                            lineHeight: 1,
                            display: "inline-flex",
                            alignItems: "center",
                            justifyContent: "center",
                            transition:
                              "transform 240ms ease, background 180ms ease, color 180ms ease",
                            transform: accessoryExpanded
                              ? "rotate(180deg)"
                              : "rotate(0deg)",
                          }}
                        >
                          ⌄
                        </span>
                      </button>

                      {/* Slide-down panel · grid-rows 0fr ↔ 1fr
                          animates the height to the real content
                          size. The inner div owns `overflow: hidden`
                          and `min-height: 0` so content is clipped
                          during the transition without pre-rendering
                          at zero height. */}
                      <div
                        id="nex-product-accessory-details"
                        data-nex-product-accessory-details
                        style={{
                          display: "grid",
                          gridTemplateRows: accessoryExpanded
                            ? "1fr"
                            : "0fr",
                          transition:
                            "grid-template-rows 280ms ease",
                        }}
                      >
                        <div
                          style={{
                            overflow: "hidden",
                            minHeight: 0,
                          }}
                        >
                          <div
                            style={{
                              display: "flex",
                              flexDirection: "column",
                              gap: 10,
                              paddingTop: 12,
                            }}
                          >
                            <span
                              style={{
                                fontSize: 13,
                                fontWeight: 800,
                                color: INK,
                                lineHeight: 1.25,
                              }}
                            >
                              Add matching{" "}
                              {accessoryProduct.name
                                .split("·")[0]
                                ?.trim() ?? "accessory"}
                            </span>
                            <span
                              style={{
                                fontSize: 12,
                                fontWeight: 600,
                                color: INK_DIM,
                                lineHeight: 1.4,
                              }}
                            >
                              Securely carry your radio on your belt ·
                              fits all belts up to 7 cm
                            </span>
                            <span
                              style={{
                                fontSize: 13,
                                fontWeight: 900,
                                color: ORANGE_DARK,
                              }}
                            >
                              {(() => {
                                const qty = Math.max(
                                  1,
                                  Math.min(99, accessoryQty),
                                );
                                const unit =
                                  accessoryProduct.price_pence;
                                const total = unit * qty;
                                const fmt = (pence: number) => {
                                  try {
                                    return new Intl.NumberFormat(
                                      "en-IE",
                                      {
                                        style: "currency",
                                        currency:
                                          accessoryProduct.currency,
                                        maximumFractionDigits: 2,
                                      },
                                    ).format(pence / 100);
                                  } catch {
                                    return `${accessoryProduct.currency} ${(pence / 100).toFixed(2)}`;
                                  }
                                };
                                return qty > 1
                                  ? `+ ${fmt(unit)} × ${qty} = ${fmt(total)}`
                                  : `+ ${fmt(unit)}`;
                              })()}
                            </span>

                            {/* Quantity stepper · black circular
                                buttons match the sealed main-product
                                stepper styling. */}
                            <div
                              data-nex-product-accessory-qty
                              style={{
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "space-between",
                                gap: 10,
                              }}
                            >
                              <span
                                style={{
                                  fontSize: 12,
                                  fontWeight: 800,
                                  color: INK_DIM,
                                  letterSpacing: "0.04em",
                                  textTransform: "uppercase",
                                }}
                              >
                                Quantity
                              </span>
                              <div
                                style={{
                                  display: "inline-flex",
                                  alignItems: "center",
                                  gap: 10,
                                }}
                              >
                                <button
                                  type="button"
                                  aria-label="Decrease accessory quantity"
                                  disabled={accessoryQty <= 1}
                                  onClick={() =>
                                    setAccessoryQty((q) =>
                                      Math.max(1, q - 1),
                                    )
                                  }
                                  style={{
                                    width: 32,
                                    height: 32,
                                    borderRadius: 999,
                                    border: "1.5px solid #000000",
                                    background: "#000000",
                                    color: "#FFFFFF",
                                    fontSize: 18,
                                    fontWeight: 900,
                                    lineHeight: 1,
                                    cursor:
                                      accessoryQty > 1
                                        ? "pointer"
                                        : "not-allowed",
                                    opacity:
                                      accessoryQty > 1 ? 1 : 0.45,
                                    padding: 0,
                                    display: "inline-flex",
                                    alignItems: "center",
                                    justifyContent: "center",
                                  }}
                                >
                                  −
                                </button>
                                <span
                                  aria-live="polite"
                                  data-nex-product-accessory-qty-value
                                  style={{
                                    minWidth: 22,
                                    textAlign: "center",
                                    fontSize: 15,
                                    fontWeight: 900,
                                    color: INK,
                                    lineHeight: 1,
                                  }}
                                >
                                  {accessoryQty}
                                </span>
                                <button
                                  type="button"
                                  aria-label="Increase accessory quantity"
                                  disabled={accessoryQty >= 99}
                                  onClick={() =>
                                    setAccessoryQty((q) =>
                                      Math.min(99, q + 1),
                                    )
                                  }
                                  style={{
                                    width: 32,
                                    height: 32,
                                    borderRadius: 999,
                                    border: "1.5px solid #000000",
                                    background: "#000000",
                                    color: "#FFFFFF",
                                    fontSize: 18,
                                    fontWeight: 900,
                                    lineHeight: 1,
                                    cursor:
                                      accessoryQty < 99
                                        ? "pointer"
                                        : "not-allowed",
                                    padding: 0,
                                    display: "inline-flex",
                                    alignItems: "center",
                                    justifyContent: "center",
                                  }}
                                >
                                  +
                                </button>
                              </div>
                            </div>

                            {/* Two orange CTAs side-by-side · Add
                                to Cart writes the accessory as its
                                own cart line (independent of the
                                main product), View Listing opens
                                the accessory's detail page. */}
                            <div
                              style={{
                                display: "flex",
                                gap: 8,
                              }}
                            >
                              <button
                                type="button"
                                data-nex-product-accessory-add
                                disabled={
                                  accessoryCartState === "pending" ||
                                  accessoryCartState === "added"
                                }
                                onClick={addAccessoryToCart}
                                style={{
                                  flex: "1 1 60%",
                                  minHeight: 44,
                                  padding: "12px 14px",
                                  borderRadius: 999,
                                  background:
                                    accessoryCartState === "failed"
                                      ? "linear-gradient(180deg, #FF4B5C 0%, #C8102E 100%)"
                                      : accessoryCartState === "added"
                                        ? "linear-gradient(180deg, #166534 0%, #14532D 100%)"
                                        : ORANGE,
                                  color: "#FFFFFF",
                                  border: "none",
                                  fontSize: 14,
                                  fontWeight: 900,
                                  letterSpacing: "0.01em",
                                  cursor:
                                    accessoryCartState === "pending"
                                      ? "not-allowed"
                                      : "pointer",
                                  boxShadow: `0 6px 14px ${ORANGE}55`,
                                  display: "inline-flex",
                                  alignItems: "center",
                                  justifyContent: "center",
                                  gap: 6,
                                  fontFamily:
                                    "Inter, ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif",
                                }}
                              >
                                <span aria-hidden>🛒</span>
                                {accessoryCartState === "failed"
                                  ? "Not added · retry"
                                  : accessoryCartState === "pending"
                                    ? "Adding…"
                                    : accessoryCartState === "added"
                                      ? "✓ Added"
                                      : "Add to Cart"}
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  router.push(
                                    `/nex-native/product/${accessoryProduct.id}`,
                                  )
                                }
                                aria-label={`View ${accessoryProduct.name} listing`}
                                data-nex-product-accessory-view
                                style={{
                                  flex: "1 1 40%",
                                  minHeight: 44,
                                  padding: "12px 14px",
                                  borderRadius: 999,
                                  background: ORANGE,
                                  color: "#FFFFFF",
                                  border: "none",
                                  fontSize: 13,
                                  fontWeight: 900,
                                  letterSpacing: "0.01em",
                                  cursor: "pointer",
                                  boxShadow: `0 6px 14px ${ORANGE}55`,
                                  display: "inline-flex",
                                  alignItems: "center",
                                  justifyContent: "center",
                                  gap: 6,
                                  fontFamily:
                                    "Inter, ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif",
                                }}
                              >
                                View Listing
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                    </>
                  ) : null}

                  {/* Owner directive 2026-12-01 (seventh pass) · the
                      accessory running-total block and the
                      `extras={accessoryExtras}` wiring are both gone.
                      The pouch now adds to the cart from its own
                      dedicated orange Add-to-Cart button inside the
                      slide-down panel of the cross-sell card, so the
                      combined-total preview is no longer meaningful
                      here (each line is added on its own tap).
                      Owner directive 2026-12-03 · the MultiBuyTierPanel
                      that used to live here moved UP to sit directly
                      under "Postal Calculated At Check Out" (see the
                      `data-nex-product-postage-multibuy` section after
                      the header). The panel now also exposes the three
                      selectable Buy 1 / Buy 3 / Buy 10 chips. */}
                  <AddToCartButton
                    item={cartItem}
                    label="Add to Cart"
                    tone="white"
                  />
                </>
              )
            )}
          </>
        )}

        {demoNotice ? (
          <div
            role="status"
            aria-live="polite"
            data-nex-product-demo-toast
            style={{
              position: "fixed",
              left: "50%",
              transform: "translateX(-50%)",
              bottom: "calc(env(safe-area-inset-bottom, 0px) + 184px)",
              padding: "10px 16px",
              borderRadius: 999,
              background: "rgba(26,31,43,0.94)",
              color: "#fff",
              fontSize: 13,
              fontWeight: 700,
              boxShadow: "0 10px 24px rgba(0,0,0,0.25)",
              zIndex: 72,
              whiteSpace: "nowrap",
            }}
          >
            {demoNotice}
          </div>
        ) : null}
      </section>

      {/* Owner-authorised 2026-11-16 · MOCK-ONLY reviews list popup.
          Opens from the tappable rating row. When demo flag is off and
          the `rating` prop is null, `effectiveRating` is null and the
          row never renders · so this popup is unreachable in prod. */}
      <ReviewsListPopup
        open={reviewsOpen}
        product={{
          id: product.id,
          name: product.name,
          thumbnailUrl: product.image_url ?? "",
        }}
        onClose={() => setReviewsOpen(false)}
      />

      {/* Cycle 7 2026-11-24 · Launch Gap A · signed-out click-time
          auth gate. Mounted only when a guest tapped Ask Seller /
          Add to Cart · the sealed 2026-11-21 NexAuthGateBanner shows
          the "Sign in required" alertdialog with the correct `next=`
          so authentication returns the buyer to a resumed state. The
          banner is `position:fixed; inset:0;` so it overlays the
          product page without disturbing layout. */}
      {authGate ? (
        // Cycle 7 2026-11-24 · the sealed NexAuthGateBanner is itself
        // `position:fixed; inset:0`. We mirror those dimensions on the
        // wrapper so Playwright's visibility heuristic treats
        // `[data-nex-auth-gate-banner]` as a visible, click-target-
        // sized element rather than a zero-box container. The attr
        // is the stable hook the T-4.6 spec locates.
        <div
          data-nex-auth-gate-banner
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 100,
            pointerEvents: "none",
          }}
        >
          <div style={{ pointerEvents: "auto" }}>
            <NexAuthGateBanner
              featureName={authGate.featureName}
              returnTo={authGate.returnTo}
            />
          </div>
        </div>
      ) : null}

      {/* Lightbox · ninth-pass 2026-11-28 · opens on main-image tap.
          Fixed overlay anchored to the sealed .nex-native-frame
          containing block (position:fixed inside the transformed
          ancestor renders inside the phone frame on desktop and
          full-viewport on <500px). Left / Right arrows + keyboard
          ←/→ step through the real gallery images. No fabricated
          images — walks the same `images` array that seeds the
          thumb strip. */}
      {lightboxOpen && activeImage ? (
        <div
          data-nex-product-lightbox
          role="dialog"
          aria-modal="true"
          aria-label={`${product.name} · ${isVideoUrl(activeImage) ? "video" : "image"} ${activeIndex + 1} of ${images.length}`}
          onClick={closeLightbox}
          style={{
            position: "fixed",
            inset: 0,
            // Owner directive 2026-12-01 (twelfth pass) · video mode
            // deepens the fade so the rest of the product page reads
            // as "behind" the video; image mode keeps the softer
            // panel-dim it has always had.
            background: isVideoUrl(activeImage)
              ? "rgba(2, 10, 20, 0.94)"
              : "rgba(10, 21, 38, 0.86)",
            zIndex: 110,
            display: "grid",
            placeItems: "center",
            padding: 12,
          }}
        >
          {/* Owner directive 2026-12-01 (fourteenth pass) · reduce the
              orange video-close pill back toward the standard close-
              button size (32px) and lift it above the video element
              with a strong z-index + pointerEvents:auto so the native
              <video controls> layer can never swallow the tap. Image
              mode keeps the translucent black pill, same size. */}
          <button
            type="button"
            data-nex-product-lightbox-close
            data-nex-product-lightbox-close-kind={
              isVideoUrl(activeImage) ? "video" : "image"
            }
            aria-label={
              isVideoUrl(activeImage)
                ? "Close enlarged video"
                : "Close enlarged image"
            }
            onClick={(e) => {
              e.stopPropagation();
              closeLightbox();
            }}
            onPointerDown={(e) => {
              // Stop the pointerdown too so the <video> element
              // underneath never gets a chance to react before the
              // click fires.
              e.stopPropagation();
            }}
            style={{
              position: "absolute",
              top: 12,
              right: 12,
              width: 32,
              height: 32,
              borderRadius: 999,
              background: isVideoUrl(activeImage)
                ? "#FF7A1F"
                : "rgba(0,0,0,0.6)",
              color: "#fff",
              border: "none",
              fontSize: 18,
              fontWeight: 900,
              cursor: "pointer",
              display: "grid",
              placeItems: "center",
              lineHeight: 1,
              boxShadow: isVideoUrl(activeImage)
                ? "0 4px 12px rgba(0,0,0,0.45)"
                : "none",
              zIndex: 20,
              pointerEvents: "auto",
            }}
          >
            <span aria-hidden>×</span>
          </button>

          {/* Owner directive 2026-12-01 (fourteenth pass) · stage +
              controls stack: image or video on top, arrows+counter
              row directly beneath (only when images.length > 1 and
              the active media is an image · video mode hides nav).
              Replaces the previous side-mounted absolute arrows and
              bottom-floating counter · the controls are now visibly
              bound to the image, not drifting off the backdrop. */}
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: "100%",
              maxWidth: 520,
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              gap: 10,
            }}
          >
            <div
              data-nex-product-lightbox-stage
              data-nex-product-lightbox-kind={
                isVideoUrl(activeImage) ? "video" : "image"
              }
              style={{
                width: "100%",
                // Images are square photos · videos use their natural
                // aspect ratio but are clamped to the viewport height
                // so the close button at top:12 stays reachable even
                // for tall portrait clips.
                aspectRatio: isVideoUrl(activeImage) ? "auto" : "1 / 1",
                maxHeight: isVideoUrl(activeImage) ? "78vh" : undefined,
                display: isVideoUrl(activeImage) ? "block" : "grid",
                placeItems: isVideoUrl(activeImage) ? undefined : "center",
              }}
            >
              {isVideoUrl(activeImage) ? (
                <video
                  key={activeImage}
                  src={activeImage}
                  controls
                  controlsList="nodownload"
                  autoPlay
                  playsInline
                  data-nex-product-lightbox-video
                  aria-label={`${product.name} · enlarged video`}
                  style={{
                    width: "100%",
                    maxHeight: "78vh",
                    height: "auto",
                    display: "block",
                    background: "transparent",
                  }}
                />
              ) : (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={activeImage}
                  alt={`${product.name} · image ${activeIndex + 1}`}
                  style={{
                    width: "100%",
                    height: "100%",
                    objectFit: "contain",
                    display: "block",
                    borderRadius: 16,
                  }}
                />
              )}
            </div>

            {images.length > 1 && !isVideoUrl(activeImage) ? (
              <div
                data-nex-product-lightbox-nav
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 14,
                }}
              >
                <button
                  type="button"
                  data-nex-product-lightbox-prev
                  aria-label="Previous image"
                  onClick={(e) => {
                    e.stopPropagation();
                    stepLightbox(-1);
                  }}
                  style={{
                    width: 40,
                    height: 40,
                    borderRadius: 999,
                    background: "rgba(0,0,0,0.6)",
                    color: "#fff",
                    border: "none",
                    fontSize: 22,
                    fontWeight: 900,
                    cursor: "pointer",
                    display: "grid",
                    placeItems: "center",
                    lineHeight: 1,
                  }}
                >
                  <span aria-hidden>‹</span>
                </button>
                <span
                  data-nex-product-lightbox-counter
                  style={{
                    color: "#fff",
                    fontSize: 13,
                    fontWeight: 800,
                    letterSpacing: "0.04em",
                    background: "rgba(0,0,0,0.55)",
                    padding: "6px 14px",
                    borderRadius: 999,
                    minWidth: 60,
                    textAlign: "center",
                  }}
                >
                  {activeIndex + 1} / {images.length}
                </span>
                <button
                  type="button"
                  data-nex-product-lightbox-next
                  aria-label="Next image"
                  onClick={(e) => {
                    e.stopPropagation();
                    stepLightbox(+1);
                  }}
                  style={{
                    width: 40,
                    height: 40,
                    borderRadius: 999,
                    background: "rgba(0,0,0,0.6)",
                    color: "#fff",
                    border: "none",
                    fontSize: 22,
                    fontWeight: 900,
                    cursor: "pointer",
                    display: "grid",
                    placeItems: "center",
                    lineHeight: 1,
                  }}
                >
                  <span aria-hidden>›</span>
                </button>
              </div>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}

// ──────────────────────────────────────────────────────────────────
// Icon helpers · pure inline SVG · no external deps
// ──────────────────────────────────────────────────────────────────

function StarIcon({ fillPct }: { readonly fillPct: number }): React.JSX.Element {
  const id = React.useId();
  const clipId = `${id}-clip`;
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 20 20"
      aria-hidden
      style={{ display: "block" }}
    >
      <defs>
        <clipPath id={clipId}>
          <rect x="0" y="0" width={(fillPct / 100) * 20} height="20" />
        </clipPath>
      </defs>
      <path
        d="M10 1.5l2.6 5.3 5.9.86-4.27 4.16 1 5.88L10 14.95l-5.23 2.75 1-5.88L1.5 7.66l5.9-.86L10 1.5z"
        fill="#E0E3E7"
      />
      <g clipPath={`url(#${clipId})`}>
        <path
          d="M10 1.5l2.6 5.3 5.9.86-4.27 4.16 1 5.88L10 14.95l-5.23 2.75 1-5.88L1.5 7.66l5.9-.86L10 1.5z"
          fill={STAR_GOLD}
        />
      </g>
    </svg>
  );
}

// Locale-stable thousands formatter · avoids SSR/CSR hydration mismatch
// that `Intl.NumberFormat` / `toLocaleString()` can introduce when the
// server and client pick different default locales.
function formatReviewCount(n: number): string {
  return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

function ChevronDown(): React.JSX.Element {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 20 20"
      aria-hidden
      style={{ display: "block" }}
    >
      <path
        d="M5 7.5l5 5 5-5"
        stroke="currentColor"
        strokeWidth="2"
        fill="none"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

// ──────────────────────────────────────────────────────────────────
// Spec → display helpers
//
// Specs come from the existing category/subcategory/upload system
// (nex_product.spec jsonb · NexProductSpec). We reflect whatever
// keys the seller filled in · nothing hard-coded, nothing invented.
// Empty / null / empty-array values are skipped so the list stays
// clean. A plumbing service shows plumbing fields; a phone cover
// shows its own fields · each shop controls its own schema.
// ──────────────────────────────────────────────────────────────────

/**
 * Owner directive 2026-11-29 (fourteenth pass) · "less text and bullet
 * points and proper layout for specs". A spec entry now carries EITHER
 * a single string (rendered inline next to the label) OR an array of
 * strings (rendered as a true bulleted list under the label). Prior
 * implementation flattened arrays to comma-joined strings which read
 * as a wall of text on the product page.
 */
interface SpecEntry {
  readonly label: string;
  readonly value: string | readonly string[];
}

const UNIVERSAL_LABELS: Record<string, string> = {
  condition: "Condition",
  origin: "Origin",
  brand: "Brand",
  model: "Model",
  authenticity: "Authenticity",
  materials: "Materials",
  dimensions: "Dimensions",
  weight: "Weight",
  included: "Included",
  warranty: "Warranty",
  certifications: "Certifications",
  age_rating: "Age rating",
  year_produced: "Year produced",
  care_instructions: "Care instructions",
  duration: "Duration",
  service_location: "Service location",
  advance_booking: "Advance booking",
  age_range: "Age range",
  hs_code: "HS code",
  export_markets: "Export markets",
  factory_location: "Factory",
  production_capacity: "Production capacity",
  lead_time: "Lead time",
};

function prettyKey(key: string): string {
  return key
    .replace(/[_-]+/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function formatDimensions(
  d: NonNullable<NexProductSpec["dimensions"]>,
): string | null {
  const parts: string[] = [];
  if (typeof d.w === "number") parts.push(String(d.w));
  if (typeof d.h === "number") parts.push(String(d.h));
  if (typeof d.d === "number") parts.push(String(d.d));
  if (parts.length === 0) return null;
  return `${parts.join(" × ")}${d.unit ? ` ${d.unit}` : ""}`;
}

function formatWeight(
  w: NonNullable<NexProductSpec["weight"]>,
): string | null {
  if (typeof w.value !== "number" || !Number.isFinite(w.value)) return null;
  // Owner rule 2026-12-03 · an explicit zero is the researcher's
  // "figure unavailable" sentinel (see classifyWeightState in
  // hq-shop/readiness.ts). It passes the HQ readiness gate but must
  // NEVER render as "0 g" on the customer-facing spec sheet — that
  // would read as a real, falsifiable claim about a weightless item.
  // Suppress the row instead; the HQ surface is where the zero/
  // undefined distinction is visible.
  if (w.value <= 0) return null;
  return `${w.value}${w.unit ? ` ${w.unit}` : ""}`;
}

function extractSpecEntries(
  spec: NexProductSpec | null,
  extras: {
    readonly dispatch_time: string | null;
    readonly sample_request_time: string | null;
  },
): SpecEntry[] {
  const out: SpecEntry[] = [];
  if (spec) {
    const src = spec as Record<string, unknown>;
    for (const key of Object.keys(src)) {
      if (key === "additional") continue;
      const value = src[key];
      if (value === null || value === undefined) continue;

      if (key === "dimensions" && typeof value === "object") {
        const text = formatDimensions(
          value as NonNullable<NexProductSpec["dimensions"]>,
        );
        if (text) out.push({ label: UNIVERSAL_LABELS.dimensions, value: text });
        continue;
      }
      if (key === "weight" && typeof value === "object") {
        const text = formatWeight(
          value as NonNullable<NexProductSpec["weight"]>,
        );
        if (text) out.push({ label: UNIVERSAL_LABELS.weight, value: text });
        continue;
      }

      if (Array.isArray(value)) {
        const items = value
          .map((v) => (typeof v === "string" ? v.trim() : String(v)))
          .filter((s) => s.length > 0);
        if (items.length > 0) {
          // Owner directive 2026-11-29 (fourteenth pass) · keep arrays
          // as arrays so the renderer can paint real bullets instead
          // of smashing everything into one comma-joined string.
          out.push({
            label: UNIVERSAL_LABELS[key] ?? prettyKey(key),
            value: items,
          });
        }
        continue;
      }

      if (typeof value === "string") {
        const trimmed = value.trim();
        if (trimmed.length === 0) continue;
        out.push({
          label: UNIVERSAL_LABELS[key] ?? prettyKey(key),
          value: trimmed,
        });
        continue;
      }

      if (typeof value === "number" && Number.isFinite(value)) {
        out.push({
          label: UNIVERSAL_LABELS[key] ?? prettyKey(key),
          value: String(value),
        });
      }
    }

    // Freeform additional block · seller-controlled schema per shop.
    const additional = src.additional;
    if (additional && typeof additional === "object" && !Array.isArray(additional)) {
      for (const k of Object.keys(additional as Record<string, unknown>)) {
        const v = (additional as Record<string, unknown>)[k];
        if (typeof v !== "string") continue;
        const trimmed = v.trim();
        if (trimmed.length === 0) continue;
        out.push({ label: prettyKey(k), value: trimmed });
      }
    }
  }

  // Dispatch + sample request · same fields the seller edits via the
  // upload flow (nex_product.dispatch_time / sample_request_time).
  if (extras.dispatch_time && extras.dispatch_time.trim().length > 0) {
    out.push({ label: "Dispatch time", value: extras.dispatch_time.trim() });
  }
  if (
    extras.sample_request_time &&
    extras.sample_request_time.trim().length > 0
  ) {
    out.push({
      label: "Sample request",
      value: extras.sample_request_time.trim(),
    });
  }

  return out;
}

// ────────────────────────────────────────────────────────────────────
// Multi-Buy Tier Panel · owner-sealed 2026-12-03.
//
// Renders the applied tier's unit price · line total · savings-vs-Buy1
// directly above the storefront Add-to-Cart button. The panel is the
// single buyer-visible surface that mirrors the HQ admin landscape
// card's multi-buy block · the numbers displayed MUST be the same
// numbers that travel on the cart line and that the server verifier
// re-derives against the approved unit cost.
//
// Three render states:
//   1. quote === null                 → nothing (products without a
//      multi-buy quote, e.g. menu items, non-X-Rated products, or
//      legacy flat-price products keep their unchanged UI).
//   2. quote.status === COST_PENDING  → a neutral "COST PENDING" chip
//      so the buyer knows the owner has not yet sealed the approved
//      unit cost for this product. Add-to-Cart still works · the
//      cart line carries `multi_buy_status: "COST_PENDING"` and the
//      server-side `sendCartOrderAction` verifier will refuse the
//      submit with the COST_PENDING reason.
//   3. tier resolved                  → full tier card with the
//      Buy N badge, £unit /ea, £total, savings vs Buy 1 and (when
//      applicable) a hint about the NEXT tier threshold.
//
// All numeric formatting goes through Intl.NumberFormat so buyer locale
// matches the rest of the storefront. Falls back to a plain-pence
// string on exotic currencies that Intl refuses.
// ────────────────────────────────────────────────────────────────────
interface MultiBuyTierPanelProps {
  readonly quote?: import("@/lib/nex-native/multi-buy/public").PublicMultiBuyQuote | null;
  readonly selectedTier: PublicMultiBuyTier | null;
  readonly quantity: number;
  readonly currency: string;
  /**
   * Owner directive 2026-12-03 · when the buyer taps a "Buy 1 / Buy 3
   * / Buy 10" chip the panel reports the chosen tier quantity back to
   * the product page so the single source-of-truth quantity state
   * (used by the price header, the +/− selector, the cart-line snapshot
   * and the server verifier) updates in lockstep. Pricing is NEVER
   * computed in the chip handler · it is still resolved from the
   * server-generated `PublicMultiBuyQuote`.
   */
  readonly onSelectTier?: (quantity: 1 | 3 | 10) => void;
}

function MultiBuyTierPanel({
  quote,
  selectedTier,
  quantity,
  currency,
  onSelectTier,
}: MultiBuyTierPanelProps): React.JSX.Element | null {
  if (!quote) return null;

  const fmt = (pence: number): string => {
    try {
      return new Intl.NumberFormat("en-IE", {
        style: "currency",
        currency,
        maximumFractionDigits: 2,
      }).format(pence / 100);
    } catch {
      return `${currency} ${(pence / 100).toFixed(2)}`;
    }
  };

  // Shared pending-state renderer for COST_PENDING + RELEVANCE_PENDING.
  // Owner directive 2026-12-03 · when ANY of the three authoritative
  // tier prices is unavailable, show the pending state. Never fabricate.
  const renderPending = (
    headline: string,
    body: string,
    dataStatus: string,
  ): React.JSX.Element => (
    <div
      data-nex-product-multibuy-panel
      data-nex-product-multibuy-status={dataStatus}
      style={{
        marginTop: 8,
        marginBottom: 10,
        padding: "10px 12px",
        borderRadius: 10,
        border: "1px solid #E7E8EA",
        background: "#FAFAFB",
        color: INK_DIM,
        fontSize: 12.5,
        fontWeight: 700,
        letterSpacing: "0.01em",
      }}
    >
      Multi-buy pricing · <span style={{ color: INK }}>{headline}</span>
      <div
        style={{
          marginTop: 4,
          fontSize: 11.5,
          fontWeight: 500,
          color: INK_SOFT,
          lineHeight: 1.4,
        }}
      >
        {body}
      </div>
    </div>
  );

  if (quote.status === MULTI_BUY_STATUS.COST_PENDING) {
    return renderPending(
      "COST PENDING",
      "The shop owner has not yet sealed the approved unit cost for this product · tier prices will appear here once it is approved.",
      "cost_pending",
    );
  }

  if (quote.status === MULTI_BUY_STATUS.RELEVANCE_PENDING) {
    return renderPending(
      "RELEVANCE PENDING",
      "This product has not yet passed the industry-relevance check · multi-buy tier prices will appear here once it is approved.",
      "relevance_pending",
    );
  }

  // READY path · the tier should be set for any quantity ≥ 1.
  if (!selectedTier) return null;

  // Resolve the three tier rows in canonical order (Buy 1 / Buy 3 /
  // Buy 10). If any tier is missing from the quote the chip strip
  // degrades gracefully · the panel still shows whatever tiers the
  // server emitted and never fabricates a missing one.
  const tierByQty = (q: 1 | 3 | 10): PublicMultiBuyTier | null =>
    quote.tiers.find((t) => t.quantity === q) ?? null;
  const buy1Tier = tierByQty(1);
  const buy3Tier = tierByQty(3);
  const buy10Tier = tierByQty(10);

  const lineTotal = selectedTier.unitPricePence * quantity;

  // Hint about the NEXT tier for non-top tiers. We show the buyer how
  // many more units take them into the next tier so the quantity
  // stepper feels purposeful rather than arbitrary.
  const nextTier: PublicMultiBuyTier | null =
    selectedTier.quantity === 1
      ? quote.tiers.find((t) => t.quantity === 3) ?? null
      : selectedTier.quantity === 3
        ? quote.tiers.find((t) => t.quantity === 10) ?? null
        : null;
  const unitsToNextTier =
    nextTier != null ? Math.max(1, nextTier.quantity - quantity) : null;

  // Owner directive 2026-12-03 · chip-strip helper. Renders one of the
  // three Buy N chips. Highlights the currently-applied tier (derived
  // from the summed quantity), not whichever chip was tapped most
  // recently · if the buyer taps Buy 3 then +1 to 4 units the "Buy 3"
  // chip stays highlighted because Buy 3 is still the applied tier
  // (q=4 ∈ [3,9]). When the tier is missing from the server quote the
  // chip is disabled and visibly dimmed · never render a fabricated
  // price next to a chip that has no authoritative price.
  const renderChip = (
    tier: PublicMultiBuyTier | null,
    labelQty: 1 | 3 | 10,
  ): React.JSX.Element => {
    const isActive = selectedTier.quantity === labelQty;
    const disabled = tier === null;
    const borderCol = isActive ? ORANGE : "#D9DADD";
    const bg = isActive ? ORANGE : "#FFFFFF";
    const fg = isActive ? "#FFFFFF" : disabled ? INK_SOFT : INK;
    return (
      <button
        type="button"
        data-nex-product-multibuy-chip
        data-nex-product-multibuy-chip-qty={labelQty}
        data-nex-product-multibuy-chip-active={isActive ? "true" : "false"}
        aria-pressed={isActive}
        aria-label={
          disabled
            ? `Buy ${labelQty} · price pending`
            : `Buy ${labelQty} at ${fmt(tier!.unitPricePence)} each`
        }
        disabled={disabled}
        onClick={() => {
          if (disabled) return;
          onSelectTier?.(labelQty);
        }}
        style={{
          flex: "1 1 0",
          minWidth: 0,
          padding: "8px 6px",
          borderRadius: 10,
          border: `1.5px solid ${borderCol}`,
          background: bg,
          color: fg,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          gap: 2,
          cursor: disabled ? "not-allowed" : "pointer",
          opacity: disabled ? 0.55 : 1,
          lineHeight: 1.1,
          fontFamily:
            "Inter, ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif",
        }}
      >
        <span style={{ fontSize: 13, fontWeight: 900, letterSpacing: "0.01em" }}>
          Buy {labelQty}
        </span>
        <span style={{ fontSize: 11.5, fontWeight: 700 }}>
          {disabled ? "pending" : `${fmt(tier!.unitPricePence)} /ea`}
        </span>
      </button>
    );
  };

  return (
    <div
      data-nex-product-multibuy-panel
      data-nex-product-multibuy-status="ready"
      data-nex-product-multibuy-tier={selectedTier.quantity}
      style={{
        marginTop: 8,
        marginBottom: 10,
        padding: "10px 12px",
        borderRadius: 10,
        border: `1.5px solid ${ORANGE}`,
        background: "#FFF7EC",
        color: INK,
        fontSize: 13,
        fontWeight: 700,
        letterSpacing: "0.01em",
        display: "flex",
        flexDirection: "column",
        gap: 8,
      }}
    >
      <div
        data-nex-product-multibuy-chips
        role="group"
        aria-label="Multi-buy quantity choices"
        style={{
          display: "flex",
          gap: 6,
          width: "100%",
        }}
      >
        {renderChip(buy1Tier, 1)}
        {renderChip(buy3Tier, 3)}
        {renderChip(buy10Tier, 10)}
      </div>
      <div
        style={{
          display: "flex",
          alignItems: "baseline",
          justifyContent: "space-between",
          gap: 8,
        }}
      >
        <span
          data-nex-product-multibuy-tier-label
          style={{ color: ORANGE_DARK, fontWeight: 900 }}
        >
          Buy {selectedTier.quantity}
          {selectedTier.quantity === 10 ? "+" : ""} tier
        </span>
        <span
          data-nex-product-multibuy-unit-price
          style={{ color: INK, fontWeight: 900 }}
        >
          {fmt(selectedTier.unitPricePence)} /ea
        </span>
      </div>
      <div
        style={{
          display: "flex",
          alignItems: "baseline",
          justifyContent: "space-between",
          gap: 8,
          fontSize: 12.5,
          fontWeight: 600,
          color: INK_DIM,
        }}
      >
        <span>
          {quantity} × unit
        </span>
        <span
          data-nex-product-multibuy-line-total
          style={{ color: INK, fontWeight: 900, fontSize: 13.5 }}
        >
          {fmt(lineTotal)} total
        </span>
      </div>
      {selectedTier.savingVsBuy1Pence > 0 ? (
        <div
          data-nex-product-multibuy-saving
          style={{
            fontSize: 11.5,
            fontWeight: 700,
            color: "#1B7A3A",
            letterSpacing: "0.01em",
          }}
        >
          You save {fmt(selectedTier.savingVsBuy1Pence * quantity)} vs
          Buy 1 ({(selectedTier.savingVsBuy1Bps / 100).toFixed(1)}% off)
        </div>
      ) : null}
      {nextTier && unitsToNextTier != null ? (
        <div
          data-nex-product-multibuy-next-tier-hint
          style={{
            fontSize: 11,
            fontWeight: 500,
            color: INK_SOFT,
            marginTop: 2,
            lineHeight: 1.4,
          }}
        >
          Add {unitsToNextTier} more to unlock Buy {nextTier.quantity}
          {nextTier.quantity === 10 ? "+" : ""} · {fmt(nextTier.unitPricePence)} /ea
        </div>
      ) : null}
    </div>
  );
}
