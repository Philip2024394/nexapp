// src/app/nex-native/[businessSlug]/page.tsx
//
// Public shop surface · "/<slug>".
// Owner-authorised 2026-11-06.
// -----------------------------------------------------------------------------
// Re-architects the deleted /[businessSlug] route. Loads the business
// row by slug, its live products, the preferred chat theme, and
// renders the sealed CoverThemeSkin + CoverLayoutSwitch primitives
// using the owner's real nex_business content (which the burger menu
// + ShopChatFab + CoverIdentityBadge already read from the prior
// content-wiring commit).
//
// Flow for the buyer:
//   · GET /<slug> · server loads business + products
//   · if slug not found · redirect to /free-chat (soft landing)
//   · if business present but Setup Steps 1-6 not complete · still
//     renders · burger/overlay/identity fall back to mock per-field
//   · tap burger → About Us / Visit Us / Shipping & Returns / Services
//   · tap floating 💬 FAB → chat with owner (ownerHandle resolves to
//     slug deep-link)
//   · tap product → routes to /nex-native/chat/peer/<ownerId>?pending_
//     product=<productId> (existing peer-chat flow)

import type * as React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import * as businessService from "@/lib/nex-native/business-service";
import { extractColors } from "@/lib/nex-native/catalogue/colors-spec";
// Owner-sealed 2026-12-03 · Universal Multi-Buy Pricing Doctrine ·
// storefront grid chip. Compute the Buy-1/3/10 ladder server-side
// from the admin-only `__landed_cost` substrate, pick the DEEPEST
// READY tier (prefer Buy 10 · fall back to Buy 3) and pass just the
// public fields down to CoverProductCard. The scrub via
// `toPublicMultiBuyQuote` keeps the approved unit cost + gross profit
// off the public payload.
import { parseLandedCost } from "@/lib/nex-native/landed-cost/parse";
import { computeMultiBuyQuote } from "@/lib/nex-native/multi-buy/compute";
import { toPublicMultiBuyQuote } from "@/lib/nex-native/multi-buy/public";
import { MULTI_BUY_STATUS } from "@/lib/nex-native/multi-buy/types";
// Owner directive 2026-11-13 · the public shop country flag was
// hard-coded to "IE" so Indonesian shops (Rosa / Tri) rendered with
// the 🇮🇪 flag. Load the owner account so we can read their
// last_known_country_iso and derive the flag honestly.
import { getAccountById } from "@/lib/nex-native/account-service";
import {
  buildBreadcrumbList,
  buildLocalBusiness,
  renderJsonLd,
} from "@/lib/nex-native/seo/json-ld";
import { nexCanonicalUrl } from "@/lib/nex-native/seo/site-url-resolver";
import { buildShopProductJsonLdStrings } from "@/lib/nex-native/seo/shop-product-json-ld";
// Owner directive 2026-11-08 (round 5) · traffic analytics tracer ·
// fires once per server response (no client re-render double-count).
// Sandbox-only until migration 303 is applied in prod.
import {
  recordPageView,
  isLikelyBot,
  sha256Hex,
  resolveViewCountry,
} from "@/lib/nex-native/analytics/page-view-service";
import { resolveViewerToken } from "@/lib/nex-native/analytics/viewer-cookie";
import * as productService from "@/lib/nex-native/product-service";
import { listSectionsByBusiness } from "@/lib/nex-native/product-section-service";
import * as chatThemeService from "@/lib/nex-native/chat-theme-service";
// Owner directive 2026-11-06 readiness fill · surface an owner-only
// empty state when the shop is live but has zero products so the
// shop owner sees the gap on their public face.
import { resolveSessionWithDevOverride } from "@/lib/nex-native/app/dev-impersonation";
import { listThemeEmojis } from "@/lib/nex-native/theme-emoji-service";
import { getShopCoverContent } from "@/lib/nex-native/shop-cover-service";
import { projectPublicInfoPages } from "@/lib/nex-native/info-pages-service";
import { CoverThemeSkin } from "../cover/theme-skin";
import { CoverLayoutSwitch } from "../cover/layout-switch";
import { BurgerMenu } from "../cover/_burger-menu";
import { ShopChatFab } from "../cover/_shop-chat-fab";
// Owner directive 2026-11-27 · branded shop installation feature.
// §A standard install button + §B auto-appearing slide-in both live in
// `src/components/nex-native/shop-install/`. The burger-menu "Download
// App" row (§D) is wired inside `_burger-menu.tsx`; this import pair
// adds the remaining two surfaces to the public shop page.
import { InstallSlideIn } from "@/components/nex-native/shop-install/install-slide-in";
// Owner directive 2026-11-07 · ShopSideChatDrawer (top-left chat icon
// on the shop cover) retired · the bottom-right ShopChatFab already
// routes to the owner's chat page, so the duplicate top-left tap
// target was removed. The drawer file is preserved on disk in case
// we want to re-mount it later with a different trigger.
// import { ShopSideChatDrawer } from "../cover/_shop-side-chat-drawer";
import { ProductDetailSheet } from "../cover/_product-detail-sheet";
import { PhoneFrame } from "../cover/preview/_phone-frame";
import {
  COVER_LAYOUT_IDS,
  isValidCoverLayoutId,
  type CoverLayoutId,
} from "../cover/layout-ids";
import type {
  CoverProduct,
  CoverSection,
  CoverSocialLinks,
} from "../cover/primitives";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Fallback theme when the owner hasn't picked one (brand-new shop).
// Stays as nex-flat to match the themes-picker default.
const DEFAULT_THEME = "nex-flat";

// Fallback layout for owners who haven't run the themes picker yet.
const DEFAULT_LAYOUT: CoverLayoutId = "cafe";

interface PageProps {
  params: Promise<{ businessSlug: string }>;
  // Owner-sealed 2026-11-13 · `open-chat=1` triggers the signed-in
  // auto-redirect into the peer chat with the shop owner · set by
  // the registration popup so the visitor lands back on the shop
  // after sign-up / sign-in and immediately opens the chat.
  //
  // Stage 3 · 2026-11-14 · `product=<id>` is the optional product
  // reference forwarded from the Stage 1 "More Details" path when
  // the visitor arrived unauthenticated. The open-chat handler
  // below re-attaches it to the `/conversations/<id>` redirect so
  // the Shop Chat chip paints with the originally-selected product.
  searchParams?: Promise<{
    openChat?: string;
    "open-chat"?: string;
    product?: string;
    // Stage 8 · item 10 · 2026-11-14 · owner preview mode. When the
    // signed-in viewer IS the shop owner AND the URL carries
    // `?preview=1`, we suppress owner-only chrome (empty-state
    // prompt etc.) and paint a small "Preview" ribbon so the owner
    // can see EXACTLY what a visitor would see before deciding to
    // publish any pending changes. Non-owners that hit the URL with
    // `?preview=1` see the regular shop surface · the gate is the
    // viewer-is-owner check at the render site.
    preview?: string;
  }>;
}

// Owner directive 2026-11-11 (SEO B2) · dynamic per-shop metadata ·
// carries the business name + description + canonical URL so each shop
// renders a unique head in HTML, instead of inheriting the generic
// nex-native layout title. OG + Twitter cards emit the same unique
// strings · the per-shop OG image is wired in B4 via opengraph-image.tsx.
// Zero fabricated fields · if a shop hasn't supplied a description, the
// default is a neutral platform-level fallback that doesn't invent facts.
export async function generateMetadata({
  params,
}: PageProps): Promise<Metadata> {
  const { businessSlug } = await params;
  const business = await businessService
    .getBusinessBySlug(businessSlug)
    .catch(() => null);
  if (!business) {
    return { title: "Shop · NEX" };
  }
  // Owner directive 2026-11-28 (Option A · root-level shop URLs) · the
  // canonical public shop URL is now `/<slug>` (served via middleware
  // rewrite · see src/middleware.ts canonical-host block). The
  // implementation still lives at `/nex-native/[businessSlug]/` so the
  // nex-native layout wraps every shop render; only the user-visible /
  // search-indexed URL changed.
  const canonical = nexCanonicalUrl(`/${business.slug}`);
  const title = `${business.display_name} · NEX`;
  const descriptionRaw = business.description?.trim();
  const description =
    descriptionRaw && descriptionRaw.length > 0
      ? descriptionRaw
      : `${business.display_name} on NEX — online shop and business profile.`;
  return {
    title,
    description,
    alternates: { canonical },
    // Owner directive 2026-11-27 (Phase 1 branded install) · wire the
    // dynamic per-shop PWA manifest so Android Chromium's install
    // prompt binds to THIS merchant's identity (name + icon +
    // start_url). Scope stays `/nex-native/` so the single shared NEX
    // service worker continues to control every storefront — one app,
    // many branded shortcuts.
    // Option A · manifest ref is under the canonical shop URL so the
    // browser's install prompt binding matches the short URL the user
    // sees in the address bar. Middleware rewrites `/<slug>/manifest.
    // webmanifest` back to the implementation at `/nex-native/<slug>/
    // manifest.webmanifest` so the route handler still responds.
    manifest: `/${business.slug}/manifest.webmanifest`,
    openGraph: {
      type: "website",
      title,
      description,
      url: canonical,
      siteName: "NEX",
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
    },
  };
}

export default async function PublicShopPage({
  params,
  searchParams,
}: PageProps): Promise<React.JSX.Element> {
  const { businessSlug } = await params;
  const business = await businessService.getBusinessBySlug(businessSlug);
  if (!business) {
    notFound();
  }
  // Owner-sealed 2026-11-13 · shop-to-customer return flow. When the
  // visitor arrives with `?open-chat=1` AND they're signed in, bounce
  // them straight into the peer chat with the shop owner. Keeps the
  // post-sign-in landing clean: the registration popup set
  // ?next=/nex-native/<slug>?open-chat=1 so the final destination is
  // this page WITH the param · the auth flow preserves it and this
  // guard completes the journey.
  const sp = (await searchParams) ?? {};
  const openChatIntent = sp.openChat === "1" || sp["open-chat"] === "1";

  // Parallel loads · all fail-soft so a transient Supabase blip
  // doesn't crash the shop surface.
  const [products, coverContent, themeRow, viewerSession, ownerAccount, productSections] =
    await Promise.all([
      productService
        .listProductsByBusiness(business.id, "live")
        .catch(() => []),
      getShopCoverContent(business.id).catch(() => null),
      chatThemeService.getThemeById(DEFAULT_THEME).catch(() => null),
      resolveSessionWithDevOverride().catch(() => null),
      // Owner directive 2026-11-13 · flag source · read the owner's
      // ISO so Indonesian shops render 🇮🇩 instead of 🇮🇪.
      getAccountById(business.owner_account_id).catch(() => null),
      // Owner directive 2026-11-28 (eleventh pass) · load the shop's
      // product sections so the Categories dropdown in Template 15
      // (product_hero_landscape) surfaces the owner's own category
      // names (e.g. "Tool Rig Bag"). Previously hardcoded to `[]`,
      // which hid every section from the dropdown even when one had
      // been authored. Fail-soft to [] so a Supabase blip doesn't
      // crash the shop page.
      listSectionsByBusiness(business.id).catch(() => []),
    ]);

  // Owner-sealed 2026-11-13 (iter 2) · complete the return journey
  // via the BUSINESS-SCOPED conversation system (nex_conversation
  // keyed by business_id) instead of the personal peer chat. Each
  // shop owns its own customer conversation thread · multiple shops
  // per owner get independent conversations. Falls through to the
  // normal shop page render when the viewer isn't signed in or is
  // the shop owner themselves (they skip the bounce).
  if (openChatIntent && viewerSession && viewerSession.account.id !== business.owner_account_id) {
    const { getOrCreateBusinessConversation } = await import(
      "@/lib/nex-native/business-message-service"
    );
    const { redirect } = await import("next/navigation");
    // Stage 3 · 2026-11-14 · when the visitor arrived via the Stage
    // 1 "More Details" → sign-up / sign-in round-trip, the open-
    // chat URL also carries `?product=<id>`. UUID-shape validated
    // here so junk input never reaches the conversation page's
    // resolver OR the DB FK on nex_conversation.about_product_id.
    const PRODUCT_UUID_SHAPE =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    const productIdRaw = typeof sp.product === "string" ? sp.product.trim() : "";
    const productId =
      productIdRaw.length > 0 && PRODUCT_UUID_SHAPE.test(productIdRaw)
        ? productIdRaw
        : null;
    // Owner directive 2026-11-29 · thread the selected product into
    // the service so merchant HQ's `first_product_id` reflects the
    // enquired-about product on fresh conversations. Only persisted
    // on create · existing threads keep their first-contact product.
    const conversationId = await getOrCreateBusinessConversation(
      viewerSession.account.id,
      business.id,
      business.owner_account_id,
      productId,
    );
    // Owner directive 2026-11-13 (iter 23) · draft stash migrated
    // off the URL. No draft param carried through · client reads
    // same-origin sessionStorage after mount.
    const dest = productId
      ? `/nex-native/conversations/${conversationId}?product=${encodeURIComponent(productId)}`
      : `/nex-native/conversations/${conversationId}`;
    redirect(dest);
  }

  // Owner directive 2026-11-13 · derive the shop's country flag from
  // the owner's last_known_country_iso. Previously hard-coded to "IE"
  // so Indonesian shops rendered the wrong flag. Fallback kept so the
  // MockCoverContent.countryCode stays a plain string.
  const ownerCountryIso: string =
    (ownerAccount as { last_known_country_iso?: string | null } | null)
      ?.last_known_country_iso ?? "IE";

  // Owner directive 2026-11-06 readiness fill · viewer-is-owner check
  // powers the "Your shop is empty · add products →" banner that only
  // the owner sees on their own public face. Everyone else sees the
  // template render exactly as before (empty catalog · no banner).
  const isOwnerViewer =
    viewerSession?.account.id === business.owner_account_id;
  // Stage 8 · item 10 · 2026-11-14 · owner preview mode. Owner can
  // hit `?preview=1` on their own shop URL to see exactly what a
  // visitor would see · we suppress the owner empty-state prompt
  // and paint a dismissible "Preview" ribbon at the top. Guarded by
  // isOwnerViewer so a random visitor can't fake the mode.
  const isPreviewMode = isOwnerViewer && sp.preview === "1";
  const shouldShowOwnerEmptyPrompt =
    isOwnerViewer && products.length === 0 && !isPreviewMode;

  // Owner directive 2026-11-08 (round 5) · page-view tracer.
  // Fires EXACTLY ONCE per server render · no client callback · a
  // browser re-mount triggers a fresh server request so the semantics
  // stay "one view per real HTTP GET from a human". The owner is NOT
  // counted when they view their own shop (prevents inflated
  // self-views).
  //
  // All of the tracer logic is fail-soft · a Supabase blip or a
  // missing migration 303 returns table_not_available and the page
  // continues to render normally. We do NOT await the result so the
  // tracer never blocks the user-visible render path.
  if (!isOwnerViewer) {
    try {
      const hdrs = await headers();
      const userAgent = hdrs.get("user-agent") ?? null;
      const botLikely = isLikelyBot(userAgent);
      const { tokenHash } = await resolveViewerToken();
      const country = resolveViewCountry({
        vercelIpCountry:
          hdrs.get("cf-ipcountry") ?? hdrs.get("x-vercel-ip-country"),
        envCountry: process.env.NEX_APP_COUNTRY,
      });
      void recordPageView({
        businessId: business.id,
        pageType: "business",
        country,
        viewerTokenHash: tokenHash,
        viewerAccountId: viewerSession?.account.id ?? null,
        userAgentHash: userAgent ? sha256Hex(userAgent) : null,
        botLikely,
      });
    } catch {
      /* fail-soft · analytics never blocks the shop surface */
    }
  }

  // Resolve layout + tint + wallpaper with sensible fallbacks.
  const layoutId: CoverLayoutId =
    business.cover_layout_id &&
    isValidCoverLayoutId(business.cover_layout_id)
      ? (business.cover_layout_id as CoverLayoutId)
      : DEFAULT_LAYOUT;
  const accentHex =
    business.shop_cover_tint_hex &&
    /^#[0-9A-Fa-f]{6}$/.test(business.shop_cover_tint_hex)
      ? business.shop_cover_tint_hex
      : (themeRow?.accent_hex ?? "#C6A15B");
  const wallpaperUrl =
    business.shop_cover_image_url ?? themeRow?.hero_image_url ?? null;

  // Shape the real business + products into the CoverLayoutSwitch
  // content contract. Fields the owner hasn't filled fall back to
  // sensible blanks so the template still reads as a finished page.
  //
  // Owner directive 2026-11-28 (thirty-second pass) · X-Rated Tool
  // Belts · the first product in the list gets a hardcoded image
  // override until the owner wires product-image uploads through the
  // shop settings surface. Same slug-gated pattern already in use for
  // brandStripUrl / headerLogoUrl above. The asset lives at
  // /nex-native/brand/x-rated-tool-belts-product-1.png.
  //
  // Owner directive 2026-11-28 (twelfth pass · Utility Duffel third
  // pass) · gate the index-0 override on `!p.image_url` so a product
  // that carries a real image in the DB (e.g. XRTB-018 Utility Duffel
  // when the Tool Rig Bag section is selected and the duffel becomes
  // the index-0 card) renders its own image instead of being
  // clobbered by the belt placeholder. XRTB-001 still has image_url
  // NULL so it continues to pick up the branded placeholder.
  // Owner-sealed 2026-12-03 · computed once per page load. Pure
  // function · same cost in = same tiers out. Non-X-Rated products
  // without `__landed_cost` resolve to `null` and skip the chip.
  const now = new Date();
  const coverProducts: CoverProduct[] = products.map((p, index) => ({
    id: p.id,
    slug: null,
    name: p.name,
    // Owner directive 2026-11-29 (eleventh pass) · thread the
    // merchant SKU so the storefront card can stamp the yellow
    // "#NNN" ref badge on every product image (CoverProductCard
    // renders the pill via formatProductRefNumber).
    sku: p.sku,
    price_pence: p.price_pence,
    currency: p.currency,
    image_url:
      business.slug === "x-rated-tool-belts" && index === 0 && !p.image_url
        ? "/nex-native/brand/x-rated-tool-belts-product-1.png"
        : p.image_url,
    stock_status: p.stock_status,
    section_id: p.section_id ?? null,
    description: p.description,
    // Owner directive 2026-11-30 · the storefront card now reads each
    // product's REAL `__colors` substrate first, so the 30 kg - 50 kg
    // Lifting Bag renders Red / Orange / Blue and the Safety Elastic
    // Lanyards render the seller-authored five. The 2026-11-28
    // slug-gated placeholder (four leather tones) is kept only as a
    // fall-back for X-Rated products that still have no `__colors`
    // authored, so the design never reads as an empty strip.
    colors: (() => {
      const real = extractColors(p.spec ?? null)
        ?.entries.slice()
        .sort((a, b) => a.position - b.position)
        .map((e) => e.hex);
      if (real && real.length > 0) return real;
      if (business.slug === "x-rated-tool-belts") {
        return ["#6B1E2C", "#4B2E1F", "#0A0A0A", "#B48A5E"];
      }
      return undefined;
    })(),
    // Owner-sealed 2026-12-03 · deepest READY tier for the compact
    // storefront chip. Parse admin-only `__landed_cost` substrate →
    // require a non-provisional approved unit cost (no provisional
    // chips rendered) → compute Buy-1/3/10 ladder → scrub via
    // `toPublicMultiBuyQuote` → pick Buy 10 when present, else Buy 3,
    // else null (Buy 1 alone means no savings worth advertising).
    multiBuyBestTier: (() => {
      const landed = parseLandedCost(p.spec ?? null);
      const approvedUnitCostPence =
        landed.isProvisional === false &&
        typeof landed.landedUnitCostPence === "number" &&
        landed.landedUnitCostPence > 0
          ? landed.landedUnitCostPence
          : null;
      if (approvedUnitCostPence === null) return null;
      const quote = toPublicMultiBuyQuote(
        computeMultiBuyQuote(approvedUnitCostPence, now),
      );
      if (quote.status !== MULTI_BUY_STATUS.READY) return null;
      const buy10 = quote.tiers.find((t) => t.quantity === 10);
      const buy3 = quote.tiers.find((t) => t.quantity === 3);
      const best = buy10 ?? buy3 ?? null;
      if (!best) return null;
      return {
        quantity: best.quantity as 3 | 10,
        unitPricePence: best.unitPricePence,
        savingVsBuy1Bps: best.savingVsBuy1Bps,
      };
    })(),
  }));

  // Owner directive 2026-11-28 (eleventh pass) · thread the real
  // nex_product_section rows through to CoverCatalog · the Categories
  // dropdown in Template 15 reads from this array. Shape pared down to
  // the CoverSection primitive (id + name + sort_order). CoverCategoryTabs
  // still hides itself when sections.length ≤ 1; the dropdown in
  // LayoutProductHeroLandscape does not gate on count, so a single
  // owner-authored section (e.g. "Tool Rig Bag") will surface there.
  const sections: CoverSection[] = productSections.map((s) => ({
    id: s.id,
    name: s.name,
    sort_order: s.sort_order,
  }));

  const themeEmojis = themeRow
    ? await listThemeEmojis(themeRow.id).catch(() => [])
    : [];

  // Owner directive 2026-11-13 · socialHandles typed as
  // CoverSocialLinks · optional string fields · previously inferred as
  // `string | undefined` which didn't match the interface and produced
  // a wide excess-property error on the content object assignment.
  const socialHandles: CoverSocialLinks = {
    ...(business.instagram_handle ? { instagram: business.instagram_handle } : {}),
    ...(business.tiktok_handle ? { tiktok: business.tiktok_handle } : {}),
    ...(business.facebook_handle ? { facebook: business.facebook_handle } : {}),
    ...(business.public_phone ? { whatsapp: business.public_phone } : {}),
    ...(business.website_url ? { website: business.website_url } : {}),
  };

  const content = {
    ownerAccountId: business.owner_account_id,
    businessName: business.display_name,
    handle: business.slug ? `@${business.slug}` : "",
    tagline: "",
    portraitUrl: business.logo_url ?? "",
    // Owner directive 2026-11-28 (sixth pass) · X-Rated Tool Belts
    // design iteration · the hero-logo badge shows "Yogyakarta,
    // Indonesia" directly under the logo. Slug-gated like the brand
    // strip + header logo so every other shop keeps city-only from
    // coverContent.city. A future shop-settings surface will let the
    // seller author their own city/country pair.
    location:
      business.slug === "x-rated-tool-belts"
        ? "Yogyakarta, Indonesia"
        : (coverContent?.city ?? ""),
    presenceOnline: true,
    social: socialHandles,
    sections,
    sectionTitle: null,
    // business.shipping_scope is typed as `string | null` in the DB
    // layer; MockCoverContent requires the sealed enum. Narrow cast is
    // honest because business-service validates against
    // NEX_SHIPPING_SCOPES on write.
    shippingScope: (business.shipping_scope ?? null) as
      | "local_delivery"
      | "local_and_export"
      | "international_only"
      | "pickup_only"
      | "dine_in"
      | "digital"
      | null,
    products: coverProducts,
    services: [],
    reviews: [],
    aboutUs: business.description ?? null,
    paymentMethodLabels: business.accepted_payment_methods ?? [],
    returnPolicyBody: business.return_policy?.notes ?? null,
    eventsBody: null,
    galleryUrls: [],
    isVenue: false,
    qrCodeImageUrl: business.qr_code_image_url ?? null,
    acceptsQrisDelivery:
      (business.accepted_payment_methods ?? []).includes("qris_delivery"),
    yearEstablished: business.year_established ?? null,
    ownerName: null,
    ownerPosition: null,
    ownerAvatarUrl: null,
    hoursByDay: null,
    galleryImages: [],
    hours: business.hours_display ?? "",
    address: business.address ?? "",
    atmosphereLine: "",
    countryCode: ownerCountryIso,
    // Owner directive 2026-11-28 · vertical brand-strip asset for the
    // "product_hero_landscape" template. No DB column exists yet (a
    // future migration will add `nex_business.brand_strip_url`) so
    // this is slug-gated until that lands. Non-matching shops get null
    // and the landscape cards fall back to Template 11 (no strip).
    //
    // 2026-11-28 (second pass) · Template 15 has since moved to a
    // text-only card variant that drops the brand strip entirely. The
    // value is still forwarded so sibling templates (11) that wire the
    // same field keep working, but Template 15 itself ignores it.
    brandStripUrl:
      business.slug === "x-rated-tool-belts"
        ? "/nex-native/brand/x-rated-tool-belts-vertical-logo.png"
        : null,
    // Owner directive 2026-11-28 (second pass) · shop-settings option:
    // display an uploaded logo image IN PLACE OF the typed shop name.
    // No DB column exists yet (a future migration will add
    // `nex_business.header_logo_url` + a boolean toggle). Slug-gated
    // until that lands so only the X-Rated Tool Belts shop renders
    // the header logo; every other shop still shows its typed name.
    headerLogoUrl:
      business.slug === "x-rated-tool-belts"
        ? "/nex-native/brand/x-rated-tool-belts-header-logo.png"
        : null,
    // Owner directive 2026-11-29 · DHL Cargo Jet cutout painted BEHIND
    // the right-side identity column so the X-Rated Tool Belts header
    // reads as a shipping brand story under the wordmark. Same slug-
    // gated pattern as headerLogoUrl / brandStripUrl above · awaits a
    // future `nex_business.header_background_url` column.
    headerBackgroundUrl:
      business.slug === "x-rated-tool-belts"
        ? "/nex-native/brand/x-rated-tool-belts-header-background.png"
        : null,
    themeEmojis: themeEmojis.map((row) => ({
      slug: row.slug,
      imageUrl: row.image_url,
      label: row.label,
    })),
  };

  // Owner directive 2026-11-11 (SEO B2) · emit LocalBusiness +
  // BreadcrumbList JSON-LD so Google + AI assistants can parse this shop.
  // Zero fabricated ratings / reviews / prices · only fields that exist
  // on the row are surfaced.
  const localBusinessLd = renderJsonLd(
    buildLocalBusiness({
      slug: business.slug,
      displayName: business.display_name,
      description: business.description,
      logoUrl: business.logo_url,
      coverImageUrl: null,
      address: business.address,
      publicPhone: business.public_phone,
      publicEmail: business.public_email,
      websiteUrl: business.website_url,
    }),
  );
  const breadcrumbLd = renderJsonLd(
    buildBreadcrumbList([
      { name: "NEX", path: "/nex-native" },
      { name: "Directory", path: "/nex-native/directory" },
      { name: business.display_name, path: `/${business.slug}` },
    ]),
  );

  // Owner directive 2026-11-11 (B2 closeout) · emit Product JSON-LD for
  // every LIVE product. Private/draft/archived statuses, missing names
  // and missing ids are silently dropped by the helper. Availability is
  // never inferred · only mapped when stock_status carries a known value.
  const productLds: readonly string[] = buildShopProductJsonLdStrings(
    business.slug,
    products,
  );

  return (
    <>
      {localBusinessLd ? (
        <script
          type="application/ld+json"
          // eslint-disable-next-line react/no-danger
          dangerouslySetInnerHTML={{ __html: localBusinessLd }}
        />
      ) : null}
      {breadcrumbLd ? (
        <script
          type="application/ld+json"
          // eslint-disable-next-line react/no-danger
          dangerouslySetInnerHTML={{ __html: breadcrumbLd }}
        />
      ) : null}
      {productLds.map((body, i) => (
        <script
          key={`product-ld-${i}`}
          type="application/ld+json"
          data-nex-seo="product"
          // eslint-disable-next-line react/no-danger
          dangerouslySetInnerHTML={{ __html: body }}
        />
      ))}
      <PhoneFrame>
        {/* Stage 8 · item 10 · 2026-11-14 · owner preview ribbon.
            Only renders when (a) the signed-in viewer IS the shop
            owner, AND (b) ?preview=1 is set. Dismiss returns to
            /manage/shop. Non-owners who hit `?preview=1` never see
            the ribbon · the gate above forces isPreviewMode=false. */}
        {isPreviewMode ? (
          <div
            data-nex-shop-preview-ribbon
            style={{
              position: "absolute",
              top: 0,
              left: 0,
              right: 0,
              zIndex: 75,
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              padding: "8px 12px calc(env(safe-area-inset-top, 0px) + 8px)",
              background: "rgba(198, 161, 91, 0.95)",
              color: "#0A1526",
              fontSize: 12,
              fontWeight: 900,
              letterSpacing: "0.04em",
              textTransform: "uppercase",
              boxShadow: "0 2px 8px rgba(0, 0, 0, 0.35)",
            }}
          >
            <span>Preview · you are viewing this shop as a visitor</span>
            <Link
              href="/nex-native/manage/shop"
              style={{
                color: "#0A1526",
                textDecoration: "underline",
                fontSize: 11,
                fontWeight: 800,
              }}
            >
              Back to Manage
            </Link>
          </div>
        ) : null}
        <CoverThemeSkin
          accentHex={accentHex}
          bubbleRimHex={themeRow?.bubble_rim_hex ?? accentHex}
          composerRimHex={themeRow?.composer_rim_hex ?? accentHex}
          wallpaperUrl={wallpaperUrl}
          wallpaperConfig={themeRow?.wallpaper_config ?? null}
          themeId={themeRow?.id ?? DEFAULT_THEME}
          layoutId={layoutId}
        >
          <CoverLayoutSwitch
            layoutId={layoutId}
            content={content}
            themeId={themeRow?.id ?? DEFAULT_THEME}
          />
        </CoverThemeSkin>
        <BurgerMenu
          ownerHandle={business.slug}
          address={business.address ?? null}
          hours={null}
          shopUrl={`/${business.slug}`}
          accentHex={accentHex}
          content={
            coverContent
              ? {
                  ...coverContent,
                  // Owner directive 2026-11-17 · server-side draft
                  // projection. BurgerMenu is a "use client" component,
                  // so the entire `content` prop is serialised into the
                  // RSC/HTML payload shipped to anonymous visitors.
                  // projectPublicInfoPages strips unpublished FAQ items
                  // (disabled rows, empty questions, empty answers) and
                  // disabled / unlabelled custom buttons BEFORE the
                  // object crosses the boundary · drafts never appear
                  // in the serialised payload for the public shop route.
                  infoPages: projectPublicInfoPages(coverContent.infoPages),
                }
              : coverContent
          }
        />
        {/* Owner-sealed 2026-11-13 · shop-to-customer contact flow ·
            tap routes signed-in visitors directly to peer chat with
            the owner; signed-out visitors see the registration popup
            that brings them back to /nex-native/<slug>?open-chat=1
            after authentication. */}
        <ShopChatFab
          ownerAccountId={business.owner_account_id}
          shopBusinessId={business.id}
          shopName={business.display_name}
          shopSlug={business.slug}
          shopLogoUrl={business.logo_url}
          shopAddress={business.address}
          heroBackgroundUrl={wallpaperUrl}
          isSignedIn={viewerSession !== null}
          accentHex={accentHex}
        />
        {/* Owner directive 2026-11-07 · ShopSideChatDrawer unmounted ·
            the top-left chat trigger was a duplicate entry point, the
            bottom-right ShopChatFab above already routes to the owner's
            chat page. File preserved in cover/_shop-side-chat-drawer.tsx
            for revert-safety but no longer rendered. */}
        {/* Owner directive 2026-11-06 readiness · owner-only empty-
            products prompt · sits above the sticky bottom of the
            shop surface, below the ShopChatFab. Only renders when
            viewer IS the shop owner AND products.length === 0.
            Everyone else sees the template render untouched. */}
        {shouldShowOwnerEmptyPrompt ? (
          <OwnerEmptyPrompt
            shopName={business.display_name}
            accentHex={accentHex}
          />
        ) : null}
        {/* Owner directive 2026-11-06 · product detail bottom sheet ·
            opens when the URL carries ?product=<id> · "Buy now · chat"
            routes the purchase into the owner's peer chat · Add to
            cart writes NEX_CART_STORAGE_KEY using the sealed
            NexCartItem shape so the HeaderCartIcon badge bumps
            immediately. */}
        {/* Owner directive 2026-11-27 · header install banner removed
            at owner request · the InstallSlideIn footer card below
            remains the sole install affordance to avoid duplicate
            Download prompts on the shop page. */}
        {/* Owner directive 2026-11-27 §B · auto-appearing right-edge
            slide-in. Spec §C 2-strike / 5-minute cooldown / permanent-
            suppression state machine lives inside the component. */}
        <InstallSlideIn
          shop={{
            slug: business.slug,
            displayName: business.display_name,
            logoUrl: business.logo_url ?? null,
            tintHex: business.shop_cover_tint_hex ?? null,
          }}
        />
        <ProductDetailSheet
          products={coverProducts.map((p) => ({
            id: p.id,
            name: p.name,
            price_pence: p.price_pence,
            currency: p.currency,
            image_url: p.image_url,
            description: p.description ?? null,
          }))}
          shopOwnerAccountId={business.owner_account_id}
          shopName={business.display_name}
          shopBusinessId={business.id}
          shopSlug={business.slug}
          acceptedPaymentMethods={
            (business.accepted_payment_methods ?? []) as ReadonlyArray<string>
          }
          acceptedPaymentLabels={
            (business.accepted_payment_methods ?? []) as ReadonlyArray<string>
          }
          shopQrCodeImageUrl={business.qr_code_image_url ?? null}
          accentHex={accentHex}
          /* Stage 4 · 2026-11-14 · when the viewer is NOT signed in,
             the "More Details" button opens an in-sheet registration
             popup (Create Free Account / Sign In) instead of doing a
             full-page bounce to /sign-in. Signed-in viewers skip the
             popup and submit straight through. */
          isSignedIn={viewerSession !== null}
        />
      </PhoneFrame>
    </>
  );
}

// Silence unused-import warnings in strict configs · COVER_LAYOUT_IDS
// is referenced only in the type guard call above.
void COVER_LAYOUT_IDS;

// ─── Owner-only empty-products prompt ─────────────────────────────────
// Owner directive 2026-11-06 readiness · when the owner views their
// own shop and products.length === 0, show a floating banner above
// the ShopChatFab with a direct link to /manage/products so they can
// add listings without hunting through the manage tree. Other
// viewers (customers · guests) see the template render as-is with
// an empty catalog — their path is to ask the owner in chat.

function OwnerEmptyPrompt({
  shopName,
  accentHex,
}: {
  shopName: string;
  accentHex: string;
}): React.JSX.Element {
  // Position : absolute scoped to the phone frame · sits above the
  // ShopChatFab (which is bottom-right 56×56 + safe-area). Non-blocking
  // pointer events outside the pill so the rest of the shop stays
  // tappable.
  return (
    <div
      aria-live="polite"
      data-nex-owner-empty-prompt
      style={{
        position: "absolute",
        left: 14,
        right: 86, // leave room for the ShopChatFab + its ring
        bottom: "calc(env(safe-area-inset-bottom, 0px) + 18px)",
        zIndex: 60,
        display: "flex",
        alignItems: "center",
        gap: 10,
        padding: "10px 14px",
        background: "rgba(5, 15, 28, 0.94)",
        border: `1px solid ${accentHex}`,
        borderRadius: 14,
        boxShadow: "0 12px 26px rgba(0,0,0,0.55)",
        fontFamily: "Inter, system-ui, sans-serif",
        color: "#F2F5F8",
      }}
    >
      <span aria-hidden style={{ fontSize: 18, lineHeight: 1 }}>
        🛍
      </span>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div
          style={{
            fontSize: 11.5,
            fontWeight: 900,
            color: "var(--nex-world-cream, #FAF8F4)",
            letterSpacing: "-0.005em",
          }}
        >
          {shopName} is live · no products yet
        </div>
        <div
          style={{
            fontSize: 10,
            color: "#B5C3D6",
            marginTop: 1,
            lineHeight: 1.35,
          }}
        >
          Customers can chat but can&rsquo;t buy until you list.
        </div>
      </div>
      <a
        href="/nex-native/manage/products"
        style={{
          display: "inline-flex",
          alignItems: "center",
          padding: "7px 12px",
          fontSize: 10,
          fontWeight: 900,
          letterSpacing: "0.1em",
          textTransform: "uppercase",
          color: "#1A120A",
          background: accentHex,
          borderRadius: 999,
          textDecoration: "none",
          flexShrink: 0,
        }}
      >
        + Add
      </a>
    </div>
  );
}
