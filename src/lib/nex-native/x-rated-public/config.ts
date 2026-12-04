// src/lib/nex-native/x-rated-public/config.ts
//
// Owner directive 2026-12-05 · single source of truth for every
// customisable value the /x-rated public catalogue needs. Edit THIS
// file to update the business ID, the WhatsApp number, the contact
// email, the display phone and the section cover images. Every page
// + component on the public catalogue resolves against this module.
//
// Placeholders policy
// -------------------
// Owner-directive 2026-12-05 § 5 · "Use clearly identified
// placeholders until I provide the correct details. Make sure the
// contact buttons become functional when the real details are
// supplied." The constants below carry a `TODO_` prefix where the
// owner must supply the real value. `isConfigured()` reports whether
// a real value is in place so the UI can show a tasteful
// "Contact details pending" notice instead of a dead button.

/* ───────────────────── Business identity ───────────────────── */

/** Owner-sealed business row that /x-rated renders. Shared with HQ
 *  so the catalogue and the admin editor read + write the same
 *  nex_product / nex_product_section rows. */
export const XRATED_BUSINESS_ID =
  "22222222-2222-4222-8222-222222299902" as const;

/** The X-Rated public-facing brand name as shown in the header. */
export const XRATED_BRAND_NAME = "X-RATED BELTS" as const;

/** Path (under `public/`) of the X-Rated Belts wordmark logo used
 *  in the sticky header on every page AND on the home-page hero.
 *  Owner-supplied 2026-12-05 · metallic wordmark on transparent
 *  background · reads correctly on the cream catalogue page. */
export const XRATED_LOGO_URL = "/x-rated/x-rated-belts-logo.png" as const;

/** Hero headline + subheadline on the home page. Owner may edit
 *  here without touching components. */
export const XRATED_HERO_HEADLINE = "PREMIUM SCAFFOLDING BELT SOLUTIONS" as const;
export const XRATED_HERO_SUBLINE =
  "Built for the Trade. Designed to Perform." as const;

/* ─────────────────── Contact details (configurable) ─────────────────── */

/**
 * WhatsApp international number used by every "Enquire on WhatsApp"
 * button. Must be digits only (no `+`, no spaces, no dashes) as
 * `https://wa.me/<digits>` requires. Replace the TODO_ placeholder
 * with the real number before shipping.
 *
 * Example of a real value: "6281234567890" (Indonesia, no +)
 */
// Owner directive 2026-12-05 · real WhatsApp line supplied
// (+62 813 9200 0050). wa.me requires digits only — leading zeros +
// dialling '+' are stripped; "62" country prefix is kept.
export const XRATED_WHATSAPP_NUMBER = "6281392000050" as string;

/** Human-readable phone number shown on the enquiry screen (can
 *  include spaces, `+`, parentheses). Purely cosmetic; the
 *  wa.me link uses XRATED_WHATSAPP_NUMBER regardless. */
export const XRATED_DISPLAY_PHONE = "+62 813 9200 0050" as string;

/** True iff the string is a real value (not the TODO_ placeholder). */
export function isConfigured(value: string): boolean {
  return typeof value === "string" && value.length > 0 && !value.startsWith("TODO_");
}

/** True iff both contact fields (WhatsApp + phone) are set to real
 *  values. Email is OUT of scope · WhatsApp-only enquiry rail. */
export function isContactFullyConfigured(): boolean {
  return (
    isConfigured(XRATED_WHATSAPP_NUMBER) &&
    isConfigured(XRATED_DISPLAY_PHONE)
  );
}

/* ───────────────────── Cover-image overrides ───────────────────── */

/**
 * Owner-directive 2026-12-05 § 2 · every image position must have a
 * working source. Section / family cover images default to the first
 * product image in that section (so the catalogue is never visually
 * empty once products exist). An owner may pin a specific image here
 * to override the default. Values are plain image URLs.
 *
 * Keyed by section id (uuid). Add entries as desired.
 */
export const XRATED_SECTION_COVER_IMAGE: Readonly<Record<string, string>> = {
  // "<section-uuid>": "https://.../cover.jpg",
};

/**
 * Optional override for the home-page hero. If null the component
 * falls back to `nex_business.shop_cover_image_url` (migration 212),
 * then to a clean cream placeholder with an "Upload home cover in
 * HQ" admin hint.
 */
export const XRATED_HOME_HERO_OVERRIDE_URL: string | null =
  "/x-rated/home-hero-snowy-scaffolding-victory.png";

/* ─────────────────── Trust badges (home page) ─────────────────── */

/**
 * Owner directive 2026-12-05 · emoji glyphs replaced with a typed
 * `iconKind` enum so the home page can render crisp, detailed, solid
 * black SVG icons instead of platform-dependent emoji. See
 * `renderTrustBadgeIcon` in `src/app/x-rated/page.tsx`.
 */
export type XRatedTrustBadgeIconKind = "shield" | "toolbox" | "gear" | "seal";

export interface XRatedTrustBadge {
  readonly iconKind: XRatedTrustBadgeIconKind;
  readonly label: string;     // 2-3 words
}

export const XRATED_TRUST_BADGES: ReadonlyArray<XRatedTrustBadge> = [
  { iconKind: "shield", label: "Durable Steel" },
  { iconKind: "toolbox", label: "Trade Tested" },
  { iconKind: "gear", label: "Practical Design" },
  { iconKind: "seal", label: "Trusted Quality" },
];
