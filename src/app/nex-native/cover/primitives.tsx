"use client";

// src/app/nex-native/_cover/primitives.tsx
//
// Cover primitive library · Founder-sealed 2026-09-30.
// -------------------------------------------------------------------
// Every primitive reads CSS custom properties exposed by
// <CoverThemeSkin>. No primitive hardcodes palette values, wallpaper,
// or bubble geometry — they all inherit the theme's visual DNA.
//
// Primitives (this file):
//   · CoverIdentityBadge  · portrait + ping ring + charm + name
//   · CoverChatCTA        · primary action button (accent-filled)
//   · CoverSecondaryCTA   · secondary button (accent-outlined)
//   · CoverSectionHeading · section header with accent underline
//   · CoverProductCard    · one product tile (inherits bubbleStyle)
//   · CoverProductGrid    · N-column responsive grid of cards
//   · CoverIdentityRail   · discovery rail (social + handle + location)
//   · CoverStickyBar      · bottom-fixed conversion bar
//
// Layouts (Café, Restaurant, etc.) COMPOSE these · they do not build
// their own visual primitives. That's the doctrine that keeps a
// Pink Dream × Café cover unmistakably Pink Dream.

import * as React from "react";
import Link from "next/link";
import { SocialBrandIcon } from "@/components/nex-native/social/brand-icon";
import {
  isSupportedCurrency,
  type ShopCurrencyCode,
} from "@/lib/nex-native/shop-locale/data";
import { useShopLocale } from "@/lib/nex-native/shop-locale/locale-context";
import { formatDisplayStockLabel } from "@/lib/nex-native/catalogue/display-stock";
// Shared product-image presentation layer sealed 2026-12-01 · see
// `src/lib/nex-native/product-ui/*` for the global rule anchor.
import {
  PRODUCT_IMAGE_RADIUS,
  ProductRefBadge,
} from "@/lib/nex-native/product-ui";

// ─── Charm glyph registry ────────────────────────────────────────────
// One SVG per theme "family." Themes without a bespoke charm get a
// generic diamond so the identity badge is never empty.

function CharmGlyph({
  themeId,
  size = 22,
}: {
  themeId: string;
  size?: number;
}): React.JSX.Element {
  const stroke = "var(--nex-accent)";
  const fill = "var(--nex-accent-faint)";
  const props = {
    width: size,
    height: size,
    viewBox: "0 0 24 24",
    fill: "none",
    "aria-hidden": true as const,
    style: { display: "block" },
  };

  // Match by family so 20+ themes don't all need a bespoke SVG.
  if (
    themeId === "pink-dream" ||
    themeId === "twilight-rose" ||
    themeId === "rose-garden" ||
    themeId === "coral-reef"
  ) {
    // Heart
    return (
      <svg {...props}>
        <path
          d="M12 20.5s-7-4.35-9.3-9.05C1.3 8.6 2.8 5.5 5.8 5.5c1.7 0 3.1 0.9 4.2 2.3C11.1 6.4 12.5 5.5 14.2 5.5c3 0 4.5 3.1 3.1 5.95C19 16.15 12 20.5 12 20.5z"
          stroke={stroke}
          strokeWidth="1.6"
          strokeLinejoin="round"
          fill={fill}
        />
      </svg>
    );
  }
  if (themeId === "theme-1" || themeId === "arctic-fjord" || themeId === "aurora-ridge" || themeId === "ice-crystal") {
    // Camera
    return (
      <svg {...props}>
        <path
          d="M4 9h3l1.5-2h7L17 9h3v10H4z"
          stroke={stroke}
          strokeWidth="1.6"
          strokeLinejoin="round"
          fill={fill}
        />
        <circle cx="12" cy="14" r="3.2" stroke={stroke} strokeWidth="1.6" fill="none" />
      </svg>
    );
  }
  if (themeId === "cyber-grid") {
    // </>
    return (
      <svg {...props}>
        <path d="M9 8l-4 4 4 4M15 8l4 4-4 4M13.5 6l-3 12" stroke={stroke} strokeWidth="1.7" strokeLinecap="round" fill="none" />
      </svg>
    );
  }
  if (themeId === "cafe" || themeId === "sahara-gold" || themeId === "copper-dusk" || themeId === "desert-ember") {
    // Coffee cup
    return (
      <svg {...props}>
        <path d="M5 10h11v6a3 3 0 01-3 3H8a3 3 0 01-3-3z" stroke={stroke} strokeWidth="1.6" strokeLinejoin="round" fill={fill} />
        <path d="M16 12h2.5a1.5 1.5 0 010 3H16" stroke={stroke} strokeWidth="1.6" strokeLinejoin="round" fill="none" />
        <path d="M8 7c0-1 1-1 1-2M12 7c0-1 1-1 1-2" stroke={stroke} strokeWidth="1.4" strokeLinecap="round" fill="none" />
      </svg>
    );
  }
  if (themeId === "forest-whisper" || themeId === "jade-meridian" || themeId === "emerald-city" || themeId === "ocean-depth") {
    // Leaf
    return (
      <svg {...props}>
        <path
          d="M5 19c0-7 4-13 14-14-1 10-7 14-14 14zm0 0c2-3 5-5 9-6"
          stroke={stroke}
          strokeWidth="1.6"
          strokeLinejoin="round"
          strokeLinecap="round"
          fill={fill}
        />
      </svg>
    );
  }
  if (themeId === "cosmic-purple" || themeId === "deep-space") {
    // Star
    return (
      <svg {...props}>
        <path
          d="M12 3l2.4 5.9L20 10l-4.6 3.6L17 20l-5-3.4L7 20l1.6-6.4L4 10l5.6-1.1z"
          stroke={stroke}
          strokeWidth="1.5"
          strokeLinejoin="round"
          fill={fill}
        />
      </svg>
    );
  }
  if (themeId === "neon-tokyo" || themeId === "volcanic" || themeId === "sunset-peak") {
    // Bolt
    return (
      <svg {...props}>
        <path
          d="M13 3L4 14h6l-1 7 9-11h-6z"
          stroke={stroke}
          strokeWidth="1.6"
          strokeLinejoin="round"
          fill={fill}
        />
      </svg>
    );
  }
  // Generic diamond fallback so identity is never charmless.
  return (
    <svg {...props}>
      <path
        d="M12 3l9 9-9 9-9-9z"
        stroke={stroke}
        strokeWidth="1.5"
        strokeLinejoin="round"
        fill={fill}
      />
    </svg>
  );
}

// ─── Identity badge ──────────────────────────────────────────────────

export interface CoverIdentityBadgeProps {
  portraitUrl: string | null;
  name: string;
  subtitle: string;
  themeId: string;
  presenceOnline?: boolean;
  size?: "hero" | "compact";
  /** Founder direction 2026-09-30 · ISO 3166-1 alpha-2 country code
   *  ("ID", "GB", "US"). Renders a small round flag badge in the
   *  bottom-right of the portrait circle where the theme charm used
   *  to sit. Optional · falls back to nothing when absent. */
  countryCode?: string | null;
  /** Owner directive 2026-11-06 · "this should be under business
   *  name 1 row · Dublin, Ireland and same on front shop page".
   *  Location city/region (e.g. "Dublin, Ireland") rendered as a
   *  single compact line directly under the business name with a
   *  small pin glyph. Optional · when null the row is skipped. */
  location?: string | null;
  /** Owner directive 2026-11-28 (second pass) · shop-settings option
   *  to display an uploaded logo IN PLACE OF the typed shop name.
   *  When non-null the badge renders an <img> inside strict max bounds
   *  (max-width 180 · max-height 52 · object-fit contain) and the
   *  typed name is suppressed. Subtitle · location · online status
   *  continue to render below the logo. Future migration will add
   *  nex_business.header_logo_url + a boolean toggle; until it lands
   *  this flows from the per-slug content gate in page.tsx. */
  headerLogoUrl?: string | null;
  /** Owner directive 2026-11-28 (third pass) · suppress the ping rings
   *  around the portrait on templates that want a calmer identity
   *  silhouette. Default false keeps the ping rings on existing
   *  templates. Template 15 (product_hero_landscape) passes true. */
  hidePing?: boolean;
  /** Owner directive 2026-11-28 (sixth pass) · X-Rated Tool Belts
   *  design iteration · hide the 📍 glyph on the location row so the
   *  city/country reads as plain text directly beneath the hero logo.
   *  Default false keeps the pin on every other template. */
  hideLocationPin?: boolean;
  /** Owner directive 2026-11-29 · optional decorative image painted
   *  BEHIND the right-side identity column (header logo / typed name
   *  / location row). X-Rated Tool Belts uses the DHL Cargo Jet
   *  cutout so the top-right of the hero header reads as a shipping
   *  brand story without obscuring the wordmark. Rendered as a CSS
   *  background on the right-side container · `background-size:
   *  contain · background-position: right center · no-repeat` so the
   *  child text/logo paints naturally above. Null / undefined skips
   *  the layer. */
  headerBackgroundUrl?: string | null;
}

/**
 * Convert an ISO 3166-1 alpha-2 country code to its flag emoji using
 * Unicode regional indicator symbols. Returns null for invalid codes.
 */
function countryCodeToFlagEmoji(code: string | null | undefined): string | null {
  if (!code) return null;
  const trimmed = code.trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(trimmed)) return null;
  const A = 0x1f1e6;
  const base = "A".charCodeAt(0);
  return (
    String.fromCodePoint(A + (trimmed.charCodeAt(0) - base)) +
    String.fromCodePoint(A + (trimmed.charCodeAt(1) - base))
  );
}

/**
 * Owner directive 2026-11-28 (fourth pass) · the id circle now renders
 * the country as a real flag image filling the badge instead of the
 * Unicode emoji. Windows/desktop Chromium does not ship regional-
 * indicator glyphs so the Indonesia emoji rendered as "ID" text ·
 * flagcdn PNG at w80 gives a crisp retina paint on the 29×29 badge.
 */
function countryCodeToFlagImageUrl(
  code: string | null | undefined,
): string | null {
  if (!code) return null;
  const trimmed = code.trim().toLowerCase();
  if (!/^[a-z]{2}$/.test(trimmed)) return null;
  return `https://flagcdn.com/w80/${trimmed}.png`;
}

export function CoverIdentityBadge(
  props: CoverIdentityBadgeProps,
): React.JSX.Element {
  // Owner directive 2026-11-12 (second pass) · portrait grown 20%
  // from 48 → 58. Still smaller than the sealed 80 reference but
  // noticeably bigger than the chat-header 48 so the shop identity
  // reads as the anchor on the template.
  const isHero = false;
  void props.size;
  const portraitSize = 58;
  return (
    <>
      <style>{`
        @keyframes nex-cover-ping {
          0%   { transform: scale(1);    opacity: 0.55; }
          80%  { transform: scale(1.7);  opacity: 0; }
          100% { transform: scale(1.7);  opacity: 0; }
        }
        [data-nex-cover-ping] {
          position: absolute;
          inset: -4px;
          border-radius: 50%;
          /* Owner directive 2026-11-28 · ping follows the shop's accent
             tint (shop_cover_tint_hex → --nex-accent) so X-Rated Tool
             Belts reads orange, pink themes read pink, etc. Supersedes
             the 2026-11-12 "ping locked to NEX presence green" rule ·
             presence is still signalled by the two-ring stagger. */
          border: 2px solid var(--nex-accent, #22C55E);
          animation: nex-cover-ping 2s cubic-bezier(0, 0, 0.2, 1) infinite;
          pointer-events: none;
        }
        [data-nex-cover-ping-2] { animation-delay: 1s; }
      `}</style>
      <div
        data-nex-cover-rise
        style={{
          display: "flex",
          alignItems: "center",
          gap: 10,
          // Owner directive 2026-11-29 (second pass) · the DHL cargo
          // jet cutout paints as an absolutely-positioned child
          // anchored to the right edge of the identity row (so it can
          // overflow the right-side flex column and read 5× larger
          // than the earlier "contain" render). position:relative
          // makes this row the positioning context.
          position: "relative",
        }}
      >
        {props.headerBackgroundUrl && (
          <img
            src={props.headerBackgroundUrl}
            alt=""
            aria-hidden
            data-nex-cover-header-background
            style={{
              position: "absolute",
              // Owner directive 2026-11-29 (third pass) · nudge the
              // cargo-jet 30px further right (so it hangs past the
              // card's right edge) and 60px down from the row's
              // vertical centre.
              right: -30,
              top: "50%",
              transform: "translateY(calc(-50% + 60px))",
              // Owner directive 2026-11-29 (second pass) · "5 times
              // bigger" ≈ the previous contain-fit maxed at ~58px
              // tall; this scales to ~290px tall so the cargo-jet
              // silhouette dominates the top-right of the hero
              // header and overflows the right flex column toward
              // the card's right edge.
              height: 290,
              width: "auto",
              maxWidth: "none",
              objectFit: "contain",
              objectPosition: "right center",
              pointerEvents: "none",
              // Keep behind the portrait + name/logo. First child in
              // paint order already draws under static siblings; the
              // explicit zIndex:0 makes the intent unambiguous.
              zIndex: 0,
            }}
          />
        )}
        <div
          style={{
            position: "relative",
            width: portraitSize,
            height: portraitSize,
            flexShrink: 0,
          }}
        >
          {/* Owner directive 2026-11-12 · shop portrait ALWAYS wears a
              green rim + green ping · supersedes the presence-gated
              model. Shop identity on NEX reads as "live and reachable"
              as a brand standard, not as a conditional presence cue.
              2026-11-28 (third pass) · ping suppressed on templates
              that pass hidePing (Template 15 product_hero_landscape)
              so the logo-first identity reads calmer. */}
          {!props.hidePing && (
            <>
              <span aria-hidden data-nex-cover-ping />
              <span aria-hidden data-nex-cover-ping data-nex-cover-ping-2 />
            </>
          )}
          <div
            aria-hidden
            style={{
              position: "relative",
              width: portraitSize,
              height: portraitSize,
              borderRadius: "50%",
              backgroundImage: props.portraitUrl
                ? `url(${props.portraitUrl})`
                : `linear-gradient(135deg, var(--nex-accent-soft) 0%, var(--nex-panel) 100%)`,
              backgroundSize: "cover",
              backgroundPosition: "center 30%",
              // Owner directive 2026-11-27 · rim follows the shop's
              // accent tint (shop_cover_tint_hex → --nex-accent) so
              // X-Rated Tool Belts reads orange, pink themes read
              // pink, etc. Supersedes the 2026-11-12 "rim locked to
              // NEX presence green" rule · green ping lives on the
              // outer ring above so presence is still signalled.
              border: "2px solid var(--nex-accent, #16D66B)",
              // Owner directive 2026-11-28 (twenty-fifth pass) · flat
              // portrait on every template · the legacy dark-cast +
              // green-glow bloom is dropped so the ping rings read on
              // their own. Clean rim + pulsing accent rings tell the
              // "live and reachable" story without competing shadows.
              boxShadow: "none",
              display: "grid",
              placeItems: "center",
              color: "var(--nex-text)",
              fontFamily: "var(--nex-font-display)",
              fontWeight: 700,
              fontSize: 30,
            }}
          >
            {!props.portraitUrl && initials(props.name)}
          </div>
          {/* Founder direction 2026-09-30 · the theme charm circle used
              to sit here. Replaced by a small round country-flag badge
              showing which country the seller/restaurant is from. Falls
              back to nothing when countryCode is absent (older mock
              rows). Kept the same bottom-right anchor and shadow so the
              silhouette of the portrait unit is preserved. */}
          {(() => {
            const flagImg = countryCodeToFlagImageUrl(props.countryCode);
            const flagEmoji = countryCodeToFlagEmoji(props.countryCode);
            if (!flagImg && !flagEmoji) return null;
            // Founder direction 2026-09-30 (revised) · flag circle
            // reduced 20% (36 -> 29) so it sits as a subtler accent
            // rather than a competing badge. Unified across every
            // template via the shared CoverIdentityBadge.
            // Owner directive 2026-11-28 (fourth pass) · the badge body
            // now paints a real flag image (flagcdn PNG) so Windows
            // Chromium, which doesn't ship country-flag emojis, no
            // longer shows "ID" text in place of the Indonesia flag.
            // Owner directive 2026-11-28 (fifth pass) · reduce the
            // whole badge ~30% (29 → 20) so it sits further back in
            // the identity hierarchy on templates that use an
            // uploaded header logo.
            const badgeSize = 20;
            return (
              <div
                aria-label={`Country ${props.countryCode}`}
                title={props.countryCode ?? undefined}
                data-nex-cover-flag-badge
                style={{
                  position: "absolute",
                  bottom: -4,
                  right: -4,
                  width: badgeSize,
                  height: badgeSize,
                  borderRadius: "50%",
                  background: "var(--nex-panel, #050f1e)",
                  border: "2px solid var(--nex-accent)",
                  display: "grid",
                  placeItems: "center",
                  boxShadow: "0 4px 12px rgba(0,0,0,0.55)",
                  overflow: "hidden",
                  fontSize: 19,
                  lineHeight: 1,
                }}
              >
                {flagImg ? (
                  <img
                    src={flagImg}
                    alt={`${props.countryCode} flag`}
                    data-nex-cover-flag-image
                    style={{
                      display: "block",
                      width: "100%",
                      height: "100%",
                      objectFit: "cover",
                    }}
                  />
                ) : (
                  flagEmoji
                )}
              </div>
            );
          })()}
        </div>
        <div
          style={{
            minWidth: 0,
            flex: 1,
            // Owner directive 2026-11-29 (second pass) · the DHL cargo
            // jet cutout is now rendered as an absolute child of the
            // outer row (see data-nex-cover-header-background above)
            // so it can scale 5× larger than the identity row and
            // anchor to the card's right edge. Keep the right column
            // at zIndex:1 so the logo / name / location paint cleanly
            // above the decorative layer.
            position: "relative",
            zIndex: 1,
          }}
        >
          {props.headerLogoUrl ? (
            // Owner directive 2026-11-28 (second pass) · when shop
            // settings have an uploaded header logo, render it in
            // place of the typed shop name. Strict bounds (max 180x52
            // + object-fit:contain) prevent an oversized upload from
            // blowing out the identity badge. Alt text still carries
            // the typed name for screen readers.
            // Thirty-eighth pass · logo max height bumped 10% (52→57)
            // so the X-Rated wordmark reads a touch bolder next to the
            // hero portrait.
            <img
              src={props.headerLogoUrl}
              alt={props.name}
              data-nex-cover-header-logo
              style={{
                display: "block",
                maxWidth: 180,
                maxHeight: 57,
                width: "auto",
                height: "auto",
                objectFit: "contain",
                objectPosition: "left center",
                // Owner directive 2026-11-28 (eighth pass) · the uploaded
                // PNG for X-Rated Tool Belts has transparent padding
                // baked into the bottom of the asset, which the <img>
                // box still reserves as layout space. The text below
                // could not visually rise into that band no matter how
                // negative its marginTop. Negative marginBottom lets
                // the next sibling overlap the transparent region —
                // nothing is drawn there, so there's no collision. If
                // a future shop uploads a logo with NO transparent
                // padding, drop this to 0 for that slug.
                marginTop: -6,
                marginBottom: -12,
              }}
            />
          ) : (
            <div
              style={{
                fontFamily: "var(--nex-font-display)",
                fontSize: 15,
                fontWeight: 700,
                letterSpacing: "-0.015em",
                lineHeight: 1.15,
                // Owner directive 2026-11-27 · business name wears the
                // shop's accent tint so brand identity reads through the
                // name as well as the rim and chrome.
                color: "var(--nex-accent)",
                textShadow: "0 2px 8px rgba(0,0,0,0.55)",
                // Founder direction 2026-09-30 (revised) · fit the whole
                // business name. One line ideally · wraps to a SECOND
                // line for extra-long names · never a third (clamped
                // with an ellipsis after two lines).
                display: "-webkit-box",
                WebkitLineClamp: 2,
                WebkitBoxOrient: "vertical",
                overflow: "hidden",
                wordBreak: "break-word",
              }}
            >
              {props.name}
            </div>
          )}
          {/* Owner directive 2026-11-28 (third pass) · when a header
              logo renders (Template 15 · product_hero_landscape), the
              "online now" + green dot sit DIRECTLY under the logo
              image so presence reads as part of the identity header.
              Templates without a header logo keep the legacy position
              (after subtitle · see block below). */}
          {props.headerLogoUrl && props.presenceOnline && (
            <div
              style={{
                marginTop: 4,
                display: "inline-flex",
                alignItems: "center",
                gap: 6,
                fontSize: 10,
                fontWeight: 700,
                color: "#22C55E",
                letterSpacing: "0.06em",
                textTransform: "uppercase",
              }}
            >
              <span
                aria-hidden
                style={{
                  width: 8,
                  height: 8,
                  borderRadius: "50%",
                  background: "#22C55E",
                  boxShadow: "0 0 10px rgba(34,197,94,0.55)",
                }}
              />
              online now
            </div>
          )}
          {/* Owner directive 2026-11-06 · location single-row under
              business name · pin glyph + city/country · same shape
              as the About Us overlay header so the two surfaces
              feel continuous. Rendered BEFORE the subtitle so the
              location anchors the identity even on taglines-empty
              mocks. */}
          {props.location && (
            <div
              style={{
                // Owner directive 2026-11-28 (seventh + eighth pass) ·
                // when the pin is hidden (X-Rated / Template 15), lift
                // the row closer to the hero logo, bump the text to
                // 12px, and drop the dark drop-shadow so the city/
                // country reads crisply on the cream/dark backdrop.
                // The header-logo <img> now carries its own negative
                // marginBottom (eats the transparent padding baked into
                // the PNG asset), so we no longer need an aggressive
                // negative marginTop here — the row now sits flush
                // under the glyph with a calm 2px gap. Other templates
                // keep the legacy 2 / 11 / shadowed treatment.
                //
                // Owner directive 2026-11-28 (thirty-fifth pass) · the
                // address row now carries its own SVG map pin even when
                // hideLocationPin is true (previously the "hide" flag
                // meant "no glyph at all" · we now hide the 📍 emoji
                // and render a proper map pin icon instead). The row
                // is nudged a touch to the right so it sits under the
                // hero logo rather than hugging the left edge.
                marginTop: 2,
                marginLeft: 8,
                display: "inline-flex",
                alignItems: "center",
                gap: 6,
                fontSize: props.hideLocationPin ? 12 : 11,
                color: "var(--nex-text-dim)",
                letterSpacing: "0.02em",
                lineHeight: 1.3,
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
                textShadow: props.hideLocationPin
                  ? "none"
                  : "0 1px 4px rgba(0,0,0,0.65)",
              }}
            >
              {props.hideLocationPin ? (
                <svg
                  aria-hidden
                  width={12}
                  height={12}
                  viewBox="0 0 24 24"
                  fill="currentColor"
                  style={{
                    color: "var(--nex-accent, #F97316)",
                    flexShrink: 0,
                  }}
                >
                  <path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5A2.5 2.5 0 0 1 9.5 9 2.5 2.5 0 0 1 12 6.5 2.5 2.5 0 0 1 14.5 9a2.5 2.5 0 0 1-2.5 2.5z" />
                </svg>
              ) : (
                <span
                  aria-hidden
                  style={{
                    color: "var(--nex-accent)",
                    fontSize: 12,
                    lineHeight: 1,
                  }}
                >
                  📍
                </span>
              )}
              {props.location}
            </div>
          )}
          <div
            style={{
              marginTop: 2,
              fontSize: 11,
              color: "var(--nex-text-dim)",
              letterSpacing: "0.02em",
              lineHeight: 1.35,
              overflow: "hidden",
              textOverflow: "ellipsis",
              whiteSpace: "nowrap",
              textShadow: "0 1px 4px rgba(0,0,0,0.65)",
            }}
          >
            {props.subtitle}
          </div>
          {!props.headerLogoUrl && props.presenceOnline && (
            <div
              style={{
                marginTop: 4,
                display: "inline-flex",
                alignItems: "center",
                gap: 6,
                fontSize: 10,
                fontWeight: 700,
                // Founder direction 2026-09-30 · online marker uses
                // the universal green (WhatsApp / iMessage convention)
                // rather than the theme accent · reads instantly as
                // "online" across every theme. Renders on both hero
                // and compact sizes.
                color: "#22C55E",
                letterSpacing: "0.06em",
                textTransform: "uppercase",
              }}
            >
              <span
                aria-hidden
                style={{
                  width: 8,
                  height: 8,
                  borderRadius: "50%",
                  background: "#22C55E",
                  boxShadow: "0 0 10px rgba(34,197,94,0.55)",
                }}
              />
              online now
            </div>
          )}
        </div>
      </div>
    </>
  );
}

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  const a = parts[0]?.[0] ?? "";
  const b = parts.length > 1 ? (parts[parts.length - 1]?.[0] ?? "") : "";
  return (a + b).toUpperCase();
}

// ─── CTAs ────────────────────────────────────────────────────────────

export function CoverChatCTA({
  href,
  children,
}: {
  href: string;
  children: React.ReactNode;
}): React.JSX.Element {
  return (
    <>
      <style>{`
        [data-nex-cover-chat-cta] {
          position: relative;
          transition: transform 220ms ease, box-shadow 220ms ease;
        }
        [data-nex-cover-chat-cta]:hover,
        [data-nex-cover-chat-cta]:focus-visible {
          transform: translateY(-1px);
          box-shadow: 0 14px 36px rgba(0,0,0,0.55), 0 0 22px var(--nex-accent-glow);
        }
        [data-nex-cover-chat-cta]:active {
          transform: translateY(1px);
        }
      `}</style>
      <Link
        href={href}
        data-nex-cover-chat-cta
        style={{
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          gap: 8,
          padding: "14px 24px",
          borderRadius: 999,
          background: "var(--nex-accent)",
          color: "#fff",
          fontFamily: "var(--nex-font-display)",
          fontSize: 15,
          fontWeight: 700,
          letterSpacing: "0.01em",
          textDecoration: "none",
          border: "1px solid var(--nex-accent)",
          boxShadow:
            "0 10px 26px rgba(0,0,0,0.45), 0 0 18px var(--nex-accent-glow)",
        }}
      >
        {children}
      </Link>
    </>
  );
}

export function CoverSecondaryCTA({
  href,
  children,
  onClick,
}: {
  href?: string;
  children: React.ReactNode;
  onClick?: () => void;
}): React.JSX.Element {
  const styleObj: React.CSSProperties = {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    padding: "10px 16px",
    borderRadius: 999,
    background: "transparent",
    color: "var(--nex-text)",
    fontFamily: "var(--nex-font-body)",
    fontSize: 13,
    fontWeight: 600,
    letterSpacing: "0.02em",
    textDecoration: "none",
    border: "1px solid var(--nex-accent-soft)",
    cursor: "pointer",
  };
  if (href) {
    return (
      <Link href={href} style={styleObj}>
        {children}
      </Link>
    );
  }
  return (
    <button type="button" onClick={onClick} style={styleObj}>
      {children}
    </button>
  );
}

// ─── Section heading ─────────────────────────────────────────────────

export function CoverSectionHeading({
  eyebrow,
  title,
  rightSlot,
}: {
  eyebrow?: string;
  title: string;
  /** Founder direction 2026-09-30 · optional right-aligned node
   *  rendered on the same row as the title (e.g. product count badge,
   *  status chip). Callers that don't provide it get the same layout
   *  as before. */
  rightSlot?: React.ReactNode;
}): React.JSX.Element {
  return (
    <div style={{ marginBottom: 14 }}>
      {eyebrow && (
        /* Owner directive 2026-11-06 · eyebrow upsized to 14 + 900
           weight so "Services" reads as a bold section marker, not
           a whispered caption. */
        <div
          style={{
            fontSize: 14,
            fontWeight: 900,
            letterSpacing: "0.1em",
            textTransform: "uppercase",
            color: "var(--nex-accent)",
            marginBottom: 6,
          }}
        >
          {eyebrow}
        </div>
      )}
      <div
        style={{
          display: "flex",
          alignItems: "baseline",
          justifyContent: "space-between",
          gap: 12,
        }}
      >
        {/* Founder direction 2026-09-30 · remove the small accent-coloured
            dash that used to sit before the title. Title now stands alone
            for a cleaner heading. */}
        <h2
          /* Owner directive 2026-11-06 · section-heading title shrunk
             from 20 → 12 · the heading sits alongside the (smaller)
             products beneath it and used to over-emphasise the
             shipping-scope label. */
          style={{
            margin: 0,
            fontFamily: "var(--nex-font-display)",
            fontSize: 12,
            fontWeight: 700,
            letterSpacing: "-0.01em",
            textShadow: "0 1px 4px rgba(0,0,0,0.55)",
            minWidth: 0,
          }}
        >
          {title}
        </h2>
        {rightSlot && (
          <div style={{ flex: "0 0 auto" }}>{rightSlot}</div>
        )}
      </div>
    </div>
  );
}

// ─── Product card + grid ─────────────────────────────────────────────

/**
 * Shared ref-number formatter · relocated to the shared product-UI
 * layer (sealed 2026-12-01). Re-exported here so existing callers
 * that import from `cover/primitives` keep working; new callers
 * should import directly from `@/lib/nex-native/product-ui`.
 */
export { formatProductRefNumber } from "@/lib/nex-native/product-ui";

export interface CoverProduct {
  id: string;
  slug: string | null;
  name: string;
  price_pence: number;
  currency: string;
  image_url: string | null;
  stock_status: string | null;
  section_id?: string | null;
  /** Owner directive 2026-11-29 (eleventh pass) · the merchant's
   *  internal product code (SKU · e.g. "XRTB-019"). Drives the
   *  small yellow "#NNN" ref badge the owner asked to have stamped
   *  on every product image on both the storefront card and the
   *  individual product detail page. Trailing digits of the SKU
   *  are what render inside the pill · the "XRTB-" prefix is
   *  trimmed server-side by `formatProductRefNumber`. */
  sku?: string | null;
  /** Short 2-line description shown on the CoverProductCard between
   *  name and price. Clamped visually to 2 lines. Optional · card
   *  hides the row when absent. */
  description?: string | null;
  /** Owner directive 2026-11-28 (fortieth pass) · available colour
   *  variants as CSS colour strings (hex, named, or any valid CSS
   *  colour). Rendered as small round circles to the LEFT of the
   *  price pill on Template 15's editorial variant. Absent / empty
   *  → no dots render. Template 15 only for now · other variants
   *  ignore the field. */
  colors?: readonly string[];
  /** Owner-sealed 2026-12-03 · Universal Multi-Buy Pricing Doctrine ·
   *  storefront card hook. The server picks the DEEPEST tier the
   *  buyer can unlock (prefers Buy 10 when READY · falls back to
   *  Buy 3) and passes just enough data for the card to paint a
   *  compact "10+ £13 each · save 13%" chip beside the price. The
   *  approved unit cost + gross-profit fields are never serialised
   *  here (passed through `toPublicMultiBuyQuote` on the server) so
   *  the admin-only landed cost never crosses to a public payload.
   *  Absent / null → no chip renders (products with no approved
   *  multi-buy quote keep their unchanged grid card appearance). */
  multiBuyBestTier?: {
    readonly quantity: 3 | 10;
    readonly unitPricePence: number;
    readonly savingVsBuy1Bps: number;
  } | null;
}

// ─── Category Tabs (sealed 2026-09-30) ────────────────────────────────
// Per-shop grouping displayed above the product/menu grid AND above the
// peer-chat shop slider. Same primitive · same UX · zero drift.
// One-word cap 3 rule enforced at form/service layer NOT here.

export interface CoverSection {
  id: string;
  name: string;
  sort_order?: number;
}

/**
 * ALL_TAB_ID is the sentinel used for the always-first "All" tab.
 * When active, filters are cleared and every card renders (including
 * uncategorised items with section_id === null).
 */
export const ALL_TAB_ID = "__all__";

export function CoverCategoryTabs({
  sections,
  activeId,
  onSelect,
  maxDisplay = 3,
}: {
  sections: CoverSection[];
  activeId: string;
  onSelect: (id: string) => void;
  maxDisplay?: number;
}): React.JSX.Element | null {
  // Founder ruling: 0-1 sections hide the picker entirely.
  if (sections.length <= 1) return null;

  const ordered = [...sections].sort(
    (a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0),
  );
  const visible = ordered.slice(0, maxDisplay);

  /* Owner directive 2026-11-06 · "change these to drop down slider
     Category 1 / Category 2 / Category 3". The horizontal underline-
     tabs pattern is gone · a native-styled <select> now carries the
     same semantics: empty value = unfiltered (All), picking a
     category id filters the grid. Matches the dropdown shape used
     on /manage/shop/backgrounds for consistency. Keeping the
     component name + prop shape so every layout keeps compiling. */

  return (
    <div
      style={{
        position: "relative",
        display: "flex",
        alignItems: "center",
        marginBottom: 14,
      }}
    >
      <select
        aria-label="Filter by category"
        value={activeId}
        onChange={(e) => onSelect(e.currentTarget.value)}
        data-nex-cover-category-select
        style={{
          appearance: "none",
          WebkitAppearance: "none",
          MozAppearance: "none",
          width: "100%",
          padding: "10px 36px 10px 14px",
          background: "rgba(5, 15, 28, 0.72)",
          color: "var(--nex-text)",
          border: "1px solid var(--nex-accent-soft, rgba(198,161,91,0.55))",
          borderRadius: 10,
          fontFamily: "var(--nex-font-body)",
          fontSize: 13,
          fontWeight: 700,
          letterSpacing: "0.02em",
          cursor: "pointer",
          textTransform: "capitalize",
        }}
      >
        <option value="">All categories · {ordered.length}</option>
        {visible.map((s) => (
          <option key={s.id} value={s.id}>
            {s.name}
          </option>
        ))}
      </select>
      <span
        aria-hidden
        style={{
          position: "absolute",
          right: 14,
          pointerEvents: "none",
          color: "var(--nex-accent)",
          fontSize: 10,
          fontWeight: 900,
        }}
      >
        ▼
      </span>
    </div>
  );
}

export function CoverProductCard({
  product,
  peerAccountId,
  eyebrow,
  variant = "grid",
  brandStripUrl = null,
  textOnly = false,
}: {
  product: CoverProduct;
  peerAccountId: string;
  eyebrow?: string | null;
  /** Founder direction 2026-09-30 · "grid" (default) renders the
   *  square-image tile stacked above the meta column. "landscape"
   *  renders the image on the LEFT (fixed square) and the meta column
   *  on the RIGHT · used by Template 11 (Product Seller · Landscape).
   *  "round" renders the image as a circle with a small magnifier
   *  button on the rim and the product name centred below · used by
   *  Template 14 (Personal Brand · Round Products). */
  variant?: "grid" | "landscape" | "round";
  /** Owner directive 2026-11-28 · when present AND variant === "landscape"
   *  AND NOT textOnly, render a vertical brand-strip image on the LEFT
   *  edge of the card (before the square product image). Null = no strip. */
  brandStripUrl?: string | null;
  /** Owner directive 2026-11-28 (third pass) · when true AND variant
   *  === "landscape": suppress the vertical brand strip, paint a
   *  light-gray background BEHIND THE TEXT COLUMN only (not the whole
   *  card), and keep the product image + view-product magnifier on
   *  the LEFT. Template 15 (product_hero_landscape) uses this · other
   *  landscape layouts stay unchanged. Earlier passes also hid the
   *  product image · reverted by owner in the third pass. */
  textOnly?: boolean;
}): React.JSX.Element {
  const soldOut = product.stock_status === "sold_out";
  // Owner directive 2026-11-28 (fourth pass) · when a ShopLocaleProvider
  // is in scope (Template 15 today), route the price through the
  // buyer-picked currency with approximate conversion · displays the
  // converted value with a leading "~" so no one reads it as exact.
  // When outside the provider, fall back to the original formatter
  // so every other template renders identically.
  const locale = useShopLocale();
  const fromCode: ShopCurrencyCode | null = isSupportedCurrency(
    product.currency,
  )
    ? (product.currency.toUpperCase() as ShopCurrencyCode)
    : null;
  const priceLabel =
    locale && fromCode
      ? locale.formatPrice(product.price_pence, fromCode).display
      : formatMoney(product.currency, product.price_pence);
  // Owner-sealed 2026-12-03 · Universal Multi-Buy Pricing Doctrine ·
  // compact storefront chip. The server already picked the deepest
  // READY tier and scrubbed admin-only fields via
  // `toPublicMultiBuyQuote`, so this card only re-formats what's
  // already public: tier quantity, approved unit price (converted
  // through the same shop-locale currency path so the chip and the
  // price label agree) and the saving-vs-Buy-1 percentage. Absent
  // field → null → no chip renders (back-compat with menu items +
  // every non-X-Rated product).
  const multiBuyChip: { readonly label: string; readonly saving: string } | null =
    product.multiBuyBestTier
      ? (() => {
          const tier = product.multiBuyBestTier;
          const tierPriceDisplay =
            locale && fromCode
              ? locale.formatPrice(tier.unitPricePence, fromCode).display
              : formatMoney(product.currency, tier.unitPricePence);
          const savingPct = Math.round(tier.savingVsBuy1Bps / 100);
          return {
            label: `Buy ${tier.quantity}+ ${tierPriceDisplay.replace(/^~\s*/, "")} ea`,
            saving: `save ${savingPct}%`,
          };
        })()
      : null;
  // Owner-authorised 2026-11-16 · product-detail-slider → full
  // product page migration. Tapping a product card now opens the
  // dedicated product page (`/nex-native/product/<id>`) carrying
  // gallery, read-more description, real specs, Ask Seller (which
  // still routes back into the sealed product-context chat), and
  // Add to Cart. The old `/chat/peer/<accountId>` routing is kept
  // as a fallback when product.id is somehow missing (defensive).
  // Owner directive 2026-11-14 · pending_product share-to-chat flow
  // retired on the previous iteration; the new product page offers
  // the explicit Ask Seller CTA instead.
  const chatHref = product.id
    ? `/nex-native/product/${product.id}`
    : `/nex-native/chat/peer/${peerAccountId}`;
  const isLandscape = variant === "landscape";
  const isRound = variant === "round";
  if (isRound) {
    return (
      <>
        <style>{`
          [data-nex-cover-product-round] {
            transition: transform 260ms cubic-bezier(0.22, 1, 0.36, 1);
          }
          [data-nex-cover-product-round]:hover,
          [data-nex-cover-product-round]:focus-visible {
            transform: translateY(-3px);
          }
          [data-nex-cover-product-round]:hover [data-nex-cover-round-image],
          [data-nex-cover-product-round]:focus-visible [data-nex-cover-round-image] {
            box-shadow:
              0 12px 28px rgba(0,0,0,0.55),
              0 0 20px var(--nex-accent-glow);
          }
        `}</style>
        <Link
          href={chatHref}
          data-nex-cover-product-round
          style={{
            display: "grid",
            gap: 8,
            justifyItems: "center",
            padding: "4px 2px",
            textDecoration: "none",
            color: "var(--nex-text)",
            opacity: soldOut ? 0.7 : 1,
          }}
        >
          {/* Founder direction 2026-09-30 (revised) · outer rim-anchor
              wrapper is position:relative WITHOUT overflow:hidden so
              the magnifier button can protrude past the circle rim.
              Circle image sits absolutely inset:0 inside it, keeping
              its own overflow:hidden for the placeholder cross clip. */}
          <div
            style={{
              position: "relative",
              width: "100%",
              aspectRatio: "1 / 1",
            }}
          >
            <div
              data-nex-cover-round-image
              aria-hidden={!!product.image_url}
              role={product.image_url ? undefined : "img"}
              aria-label={product.image_url ? undefined : "Image placeholder"}
              style={{
                position: "absolute",
                inset: 0,
                // Global product-page rule sealed 2026-12-01 § 1 ·
                // round variant radius from the shared token.
                borderRadius: PRODUCT_IMAGE_RADIUS.round,
                border: "1px solid var(--nex-accent-soft)",
                boxShadow: "0 6px 18px rgba(0,0,0,0.4)",
                overflow: "hidden",
                backgroundImage: product.image_url
                  ? `url(${product.image_url})`
                  : undefined,
                // Founder direction 2026-09-30 · SOLID navy fill for
                // the round placeholder · matches the Images tab tile
                // treatment · no accent gradient bleed.
                // Owner directive 2026-11-28 (eleventh pass) · when an
                // image_url IS set the tile must be TRANSPARENT so the
                // shop backdrop reads through and the product shows
                // complete (no coloured panel, no crop). Only the
                // empty-state placeholder keeps the navy fill.
                background: product.image_url ? "transparent" : "#0a1120",
                backgroundSize: "contain",
                backgroundRepeat: "no-repeat",
                backgroundPosition: "center",
                display: !product.image_url ? "grid" : undefined,
                placeItems: !product.image_url ? "center" : undefined,
                transition: "box-shadow 260ms cubic-bezier(0.22, 1, 0.36, 1)",
              }}
            >
              {!product.image_url && (
                <>
                  <svg
                    aria-hidden
                    width="100%"
                    height="100%"
                    viewBox="0 0 100 100"
                    preserveAspectRatio="none"
                    style={{
                      position: "absolute",
                      inset: 0,
                      opacity: 0.22,
                      color: "var(--nex-accent, #FF3F9F)",
                    }}
                  >
                    <line
                      x1="0"
                      y1="0"
                      x2="100"
                      y2="100"
                      stroke="currentColor"
                      strokeWidth="0.6"
                      vectorEffect="non-scaling-stroke"
                    />
                    <line
                      x1="100"
                      y1="0"
                      x2="0"
                      y2="100"
                      stroke="currentColor"
                      strokeWidth="0.6"
                      vectorEffect="non-scaling-stroke"
                    />
                  </svg>
                  <span
                    style={{
                      position: "relative",
                      fontSize: 8,
                      fontWeight: 800,
                      letterSpacing: "0.14em",
                      color: "var(--nex-text-dim)",
                      textAlign: "center",
                      padding: "1px 5px",
                      background: "#03101D",
                      borderRadius: 4,
                    }}
                  >
                    IMAGE HERE
                  </span>
                </>
              )}
              {soldOut && (
                <span
                  style={{
                    position: "absolute",
                    top: "50%",
                    left: 0,
                    right: 0,
                    transform: "translateY(-50%)",
                    padding: "3px 0",
                    fontSize: 9,
                    fontWeight: 800,
                    letterSpacing: "0.14em",
                    textTransform: "uppercase",
                    color: "#fff",
                    background: "rgba(180,40,40,0.9)",
                    textAlign: "center",
                  }}
                >
                  Sold out
                </span>
              )}
            </div>
            {/* Founder direction 2026-09-30 (revised) · magnifier button
                centred ON the rim at 45° · 50% inside the circle, 50%
                outside · positioned at 85%/85% of the container so the
                button's centre lands exactly on the circle boundary
                (rim at 45° = ~85.4% from top-left for a 100% circle).
                Whole card is still the <Link>; this is the visible
                affordance. */}
            <span
              aria-hidden
              style={{
                position: "absolute",
                left: "85%",
                top: "85%",
                transform: "translate(-50%, -50%)",
                width: 32,
                height: 32,
                borderRadius: "50%",
                background: "var(--nex-accent)",
                color: "#03101D",
                display: "grid",
                placeItems: "center",
                boxShadow: "0 4px 12px rgba(0,0,0,0.5)",
                border: "2px solid var(--nex-panel, #0a1120)",
                zIndex: 2,
              }}
            >
              <svg
                width={16}
                height={16}
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={2.2}
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden
              >
                <circle cx="11" cy="11" r="7" />
                <line x1="21" y1="21" x2="16.5" y2="16.5" />
              </svg>
            </span>
          </div>
          <div
            style={{
              fontSize: 12,
              fontWeight: 700,
              lineHeight: 1.25,
              letterSpacing: "-0.005em",
              textAlign: "center",
              minWidth: 0,
              display: "-webkit-box",
              WebkitLineClamp: 2,
              WebkitBoxOrient: "vertical",
              overflow: "hidden",
              wordBreak: "break-word",
              maxWidth: "100%",
            }}
          >
            {product.name}
          </div>
          <div
            style={{
              fontSize: 11,
              fontWeight: 800,
              color: "var(--nex-accent)",
              letterSpacing: "0.01em",
              fontVariantNumeric: "tabular-nums",
              textAlign: "center",
            }}
          >
            {priceLabel}
          </div>
        </Link>
      </>
    );
  }
  return (
    <>
      <style>{`
        [data-nex-cover-product-card] {
          transition: transform 260ms cubic-bezier(0.22, 1, 0.36, 1),
                      box-shadow 260ms cubic-bezier(0.22, 1, 0.36, 1);
        }
        [data-nex-cover-product-card]:hover,
        [data-nex-cover-product-card]:focus-visible {
          transform: translateY(-3px);
          box-shadow: 0 18px 40px rgba(0,0,0,0.55), 0 0 18px var(--nex-accent-glow);
        }
      `}</style>
      <Link
        href={chatHref}
        data-nex-cover-product-card
        data-product-id={product.id}
        data-text-only={textOnly ? "true" : undefined}
        style={{
          // Owner directive 2026-11-28 (twenty-ninth pass) · Template 15
          // drops the cream card entirely · each product renders as a
          // full-width image on top with a name/price/description block
          // underneath, directly on top of the shop backdrop. A hairline
          // separates products so the list doesn't become a wall. The
          // old landscape-row + flex layout only applies when textOnly
          // is false (the generic landscape variant used elsewhere).
          display: isLandscape && textOnly ? "block" : isLandscape ? "flex" : "block",
          flexDirection: isLandscape && !textOnly ? "row" : undefined,
          alignItems: isLandscape && !textOnly ? "stretch" : undefined,
          position: "relative",
          borderRadius: isLandscape && textOnly ? 0 : "var(--nex-card-radius)",
          border: isLandscape && textOnly ? "none" : "var(--nex-card-border)",
          background: isLandscape && textOnly ? "transparent" : "var(--nex-card-bg)",
          color: isLandscape && textOnly ? "var(--nex-text)" : "var(--nex-text)",
          backdropFilter: isLandscape && textOnly ? "none" : "blur(14px) saturate(1.1)",
          WebkitBackdropFilter: isLandscape && textOnly ? "none" : "blur(14px) saturate(1.1)",
          overflow: isLandscape && textOnly ? "visible" : "hidden",
          textDecoration: "none",
          boxShadow: isLandscape && textOnly ? "none" : "0 8px 22px rgba(0,0,0,0.4)",
          padding: isLandscape && textOnly ? "0 0 16px 0" : undefined,
          borderBottom:
            isLandscape && textOnly ? "1px solid rgba(255,255,255,0.14)" : undefined,
          marginBottom: isLandscape && textOnly ? 16 : undefined,
          opacity: soldOut ? 0.7 : 1,
        }}
      >
        {isLandscape && brandStripUrl && !textOnly ? (
          <div
            aria-hidden
            data-nex-cover-brand-strip
            style={{
              flex: "0 0 36px",
              width: 36,
              alignSelf: "stretch",
              backgroundImage: `url(${brandStripUrl})`,
              backgroundSize: "cover",
              backgroundPosition: "center",
              backgroundRepeat: "no-repeat",
              backgroundColor: "var(--nex-accent, #0a1120)",
              borderTopLeftRadius: 12,
              borderBottomLeftRadius: 12,
            }}
          />
        ) : null}
        <div
          aria-hidden={!!product.image_url}
          role={product.image_url ? undefined : "img"}
          aria-label={product.image_url ? undefined : "Image placeholder"}
          style={{
            // Owner directive 2026-11-28 (twenty-ninth pass) · Template 15
            // editorial layout · image spans the full width of the row
            // (no card chrome, no inset panel). Thirtieth pass · image
            // height halved from a 1:1 square to a 2:1 landscape banner
            // so the row breathes and the name/description read sooner
            // on the fold.
            // Owner directive 2026-11-29 · reverted back to 1:1 for the
            // editorial row · owner request "image on category home page
            // must be full width image" · the 2.5:1 banner squeezed
            // portrait product shots into the middle of a short strip
            // and the card no longer read as a product image. Width
            // stays 100% so the square now spans the full row at full
            // size. Generic landscape branch keeps its 112px thumbnail.
            // Grid branch stays square 100%.
            // Owner directive 2026-11-29 (tenth pass) · "container
            // should not be bigger then the image we have uploaded and
            // images are set container size". For editorial textOnly
            // cards WITH an uploaded image_url, the container no
            // longer forces a 1:1 square — it drops its aspect ratio
            // so the child <img> (rendered below with width:100% +
            // height:auto) drives the box height to match the photo's
            // natural proportions. Editorial textOnly cards WITHOUT
            // an image keep aspectRatio: 1/1 so the empty placeholder
            // slot still has a visible footprint. Non-editorial grid
            // / landscape variants keep 1/1 since those use a
            // background-image paint and would collapse otherwise.
            aspectRatio:
              isLandscape && textOnly && product.image_url
                ? undefined
                : "1 / 1",
            width:
              isLandscape && textOnly
                ? "100%"
                : isLandscape
                  ? 112
                  : "100%",
            flex:
              isLandscape && textOnly
                ? undefined
                : isLandscape
                  ? "0 0 112px"
                  : undefined,
            height: isLandscape && !textOnly ? 112 : undefined,
            // Keep every background-* property as a long-hand so React
            // never has to reconcile a `background` shorthand against
            // sibling long-hands (mixing the two fires a dev warning
            // and can drop the long-hands on rerender).
            // Owner directive 2026-11-29 (tenth pass) · editorial
            // textOnly cards WITH an image paint via a real <img>
            // child (see below) · the div paints no backgroundImage
            // so the container sizes to the photo. Empty editorial
            // cards still gradient-fill. Non-editorial variants keep
            // the original background-image paint behaviour.
            backgroundImage:
              isLandscape && textOnly && product.image_url
                ? undefined
                : product.image_url
                  ? `url(${product.image_url})`
                  : `linear-gradient(135deg, var(--nex-accent-faint), var(--nex-panel))`,
            // Owner directive 2026-11-28 (twelfth pass) · Template 15
            // editorial row uses `contain` so transparent-background
            // product PNGs (e.g. background-removed tool bags) keep
            // their transparent margins intact and the shop wallpaper
            // reads through on the sides. `cover` on a 2.5:1 landscape
            // frame with a near-square PNG scales the subject up and
            // crops away ALL transparency, which hid the cutout look
            // the owner expected. Grid + generic landscape keep `cover`
            // because their 1:1 / small-thumb framing is designed for
            // photo-style product shots that should fill the tile.
            // Owner directive 2026-11-28 (eleventh pass · gallery spec) ·
            // ALL storefront product cards now use `contain` so the
            // product is shown complete without cropping, consistent
            // with the individual product detail page.
            backgroundSize: "contain",
            backgroundPosition: "center",
            backgroundRepeat: "no-repeat",
            position: "relative",
            // Global product-page rule sealed 2026-12-01 § 1 · radii
            // come from the shared `PRODUCT_IMAGE_RADIUS` token (card
            // 16 / cardGridBottom 12 / cardLandscapeOuter 12). Grid
            // mode rounds the bottom corners (meta stack sits under a
            // curve); landscape (non-editorial) rounds the right side
            // (meta column against the curve); editorial-landscape
            // rounds all four sides.
            borderRadius:
              isLandscape && textOnly ? PRODUCT_IMAGE_RADIUS.card : undefined,
            borderBottomLeftRadius:
              isLandscape && textOnly
                ? PRODUCT_IMAGE_RADIUS.card
                : isLandscape
                  ? 0
                  : PRODUCT_IMAGE_RADIUS.cardGridBottom,
            borderBottomRightRadius:
              isLandscape && textOnly
                ? PRODUCT_IMAGE_RADIUS.card
                : isLandscape
                  ? PRODUCT_IMAGE_RADIUS.cardLandscapeOuter
                  : PRODUCT_IMAGE_RADIUS.cardGridBottom,
            borderTopLeftRadius:
              isLandscape && textOnly ? PRODUCT_IMAGE_RADIUS.card : undefined,
            borderTopRightRadius:
              isLandscape && textOnly
                ? PRODUCT_IMAGE_RADIUS.card
                : isLandscape
                  ? PRODUCT_IMAGE_RADIUS.cardLandscapeOuter
                  : 0,
            overflow: "hidden",
            display: !product.image_url ? "grid" : undefined,
            placeItems: !product.image_url ? "center" : undefined,
          }}
        >
          {/* Owner directive 2026-11-29 (tenth pass) · editorial
              textOnly variant · real <img> element so the container
              height follows the photo's intrinsic aspect ratio
              instead of being forced to a 1:1 square that letterboxes
              non-square uploads. width:100% + height:auto + block
              display sizes the container to the image exactly. */}
          {isLandscape && textOnly && product.image_url ? (
            <img
              src={product.image_url}
              alt={product.name}
              style={{
                display: "block",
                width: "100%",
                height: "auto",
              }}
            />
          ) : null}
          {/* Founder direction 2026-09-30 · when the seller hasn't
              uploaded an image, the card renders the same IMAGE HERE
              placeholder pattern used in the Personal Brand Images
              tab. Diagonal cross-through + translucent "IMAGE HERE"
              caption so the tile reads as an empty slot rather than
              a filled but blank card.
              Owner directive 2026-11-29 (eighth pass) · "all product
              cards home page image same height as first scaffolders
              belt rig". The aspect-ratio already enforces identical
              box heights across every editorial card, but the empty
              diagonal-X + "IMAGE HERE" affordance made the un-imaged
              cards READ as shorter because their visual mass was tiny
              text pinned to centre. In the Template 15 editorial
              variant the placeholder is now suppressed so every
              un-imaged card paints a clean uniform-height gradient
              tile at the same 1:1 height as the filled first card.
              Grid + non-editorial landscape variants keep the
              "IMAGE HERE" affordance so merchants editing those
              templates still see which product slots are empty. */}
          {!product.image_url && !(isLandscape && textOnly) && (
            <>
              <svg
                aria-hidden
                width="100%"
                height="100%"
                viewBox="0 0 100 100"
                preserveAspectRatio="none"
                style={{
                  position: "absolute",
                  inset: 0,
                  opacity: 0.22,
                  color: "var(--nex-accent, #FF3F9F)",
                }}
              >
                <line
                  x1="0"
                  y1="0"
                  x2="100"
                  y2="100"
                  stroke="currentColor"
                  strokeWidth="0.6"
                  vectorEffect="non-scaling-stroke"
                />
                <line
                  x1="100"
                  y1="0"
                  x2="0"
                  y2="100"
                  stroke="currentColor"
                  strokeWidth="0.6"
                  vectorEffect="non-scaling-stroke"
                />
              </svg>
              <span
                style={{
                  position: "relative",
                  fontSize: isLandscape ? 8 : 10,
                  fontWeight: 800,
                  letterSpacing: "0.16em",
                  color: "var(--nex-text-dim)",
                  textAlign: "center",
                  padding: isLandscape ? "1px 4px" : "2px 6px",
                  background: "#03101D",
                  borderRadius: 4,
                }}
              >
                IMAGE HERE
              </span>
            </>
          )}
          {eyebrow && (
            <span
              style={{
                position: "absolute",
                top: 8,
                left: 8,
                padding: "2px 8px",
                borderRadius: 3,
                fontSize: 10,
                fontWeight: 700,
                letterSpacing: "0.08em",
                textTransform: "uppercase",
                color: "#fff",
                background: "var(--nex-accent)",
                boxShadow: "0 4px 10px rgba(0,0,0,0.4)",
              }}
            >
              {eyebrow}
            </span>
          )}
          {/* Global product-page rule sealed 2026-12-01 § 2 · storefront
              card REF pill rendered via the shared `<ProductRefBadge>`
              so hero, card, and spec-sheet all pull from one formatter
              with one theme. */}
          <ProductRefBadge
            sku={product.sku}
            productId={product.id}
            positionStyle={{ top: eyebrow ? 36 : 8, left: 8 }}
            testHook="cover-card"
          />
          {(() => {
            const stockLabel = formatDisplayStockLabel({
              id: product.id,
              sku: product.sku,
              name: product.name,
              soldOut,
            });
            if (!stockLabel) return null;
            return (
              <span
                aria-label={`Stock ${stockLabel}`}
                data-nex-cover-stock-badge
                style={{
                  position: "absolute",
                  top: 8,
                  right: 8,
                  padding: "2px 8px",
                  borderRadius: 999,
                  fontSize: 10,
                  fontWeight: 800,
                  letterSpacing: "0.04em",
                  color: "#02131F",
                  background: "#7BE0FF",
                  boxShadow: "0 2px 6px rgba(0,0,0,0.25)",
                  lineHeight: 1.4,
                }}
              >
                {stockLabel}
              </span>
            );
          })()}
          {soldOut && (
            <span
              style={{
                position: "absolute",
                // Owner directive 2026-12-01 · soldOut stays below the
                // top-right slot (now occupied by the cyan stock pill;
                // when soldOut, stock pill is suppressed, so this
                // keeps the 36-offset slot free of collision).
                top: 36,
                right: 8,
                padding: "2px 8px",
                borderRadius: 3,
                fontSize: 10,
                fontWeight: 700,
                letterSpacing: "0.08em",
                textTransform: "uppercase",
                color: "#fff",
                background: "rgba(180,40,40,0.85)",
              }}
            >
              Sold out
            </span>
          )}
          {/* Owner directive 2026-11-06 · "small view product button
              move to the image lower right side · this allows price
              1 row". The magnifier now sits as an overlay on the
              image, freeing the meta stack below so the price gets
              its own row and no longer shares with the icon.
              Owner directive 2026-11-28 (twenty-eighth pass) · the
              glossy-cream landscape variant replaces this in-image
              magnifier with an orange cart button pinned to the
              right edge of the whole card · hide this overlay in
              that mode so we don't double-stamp a View affordance. */}
          {!(isLandscape && textOnly) && (
            <span
              aria-hidden
              data-nex-cover-view-product
              style={{
                position: "absolute",
                bottom: 8,
                right: 8,
                width: 28,
                height: 28,
                borderRadius: "50%",
                background: "var(--nex-accent)",
                color: "#03101D",
                display: "grid",
                placeItems: "center",
                boxShadow: "0 4px 10px rgba(0,0,0,0.35)",
              }}
            >
              <svg
                width={15}
                height={15}
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={2}
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden
              >
                <circle cx="11" cy="11" r="7" />
                <line x1="21" y1="21" x2="16.5" y2="16.5" />
              </svg>
            </span>
          )}
          {/* Owner directive 2026-11-28 (thirty-sixth pass) · the
              standalone round View button on the image was removed ·
              the price pill in the text row below now carries the
              "open product page" affordance so the image stays clean. */}
        </div>
        {/* Founder direction 2026-09-30 (revised) · card meta stack ·
              name → 2-line description → price + round magnifier.
            The magnifier signals tap-to-open without a text pill
            hogging horizontal space (previous "VIEW" pill overflowed
            on narrow cards with long prices). Whole card is still the
            <Link>; the magnifier is the visible affordance.
            Owner directive 2026-11-28 (twenty-ninth pass) · Template
            15 editorial layout · meta block now sits BELOW the
            full-width image, name on the left with price top-right of
            the same row, description underneath. No card chrome · the
            shop backdrop shows through. */}
        <div
          data-nex-cover-meta-column
          style={{
            // Owner directive 2026-11-29 (seventeenth pass) · the
            // editorial (textOnly) card had 0 top-padding, putting
            // the product name hard against the bottom of the hero
            // image. Add 8px of top padding so the title drops down
            // a touch and the eye has room to breathe between image
            // and name.
            padding:
              isLandscape && textOnly
                ? "8px 2px 0 2px"
                : isLandscape
                  ? "10px 12px"
                  : "10px 12px 12px",
            // Owner directive 2026-11-29 (thirteenth pass) · "why their
            // is no product name on home page card for 019 tool belt
            // and 2 lines of description". The previous passes pulled
            // the meta block up with a negative margin (-30 → -40) to
            // "close the gap" between image and text, but because
            // the editorial image div now sizes to the <img>'s
            // natural height with no padding underneath, there is NO
            // gap to close · the negative margin instead drags the
            // meta column INTO the bottom of the image, painting the
            // black name text over the dark product photo where it
            // reads as invisible. Resetting marginTop to 0 so the
            // name + description + price block sits cleanly below
            // the image. The previous 0-top-padding on the meta
            // column (owner's "move up under the image") is kept so
            // the text still sits directly flush under the image
            // with no extra breathing space.
            marginTop: isLandscape && textOnly ? 0 : undefined,
            display: "grid",
            gap: 6,
            minWidth: 0,
            flex: isLandscape && !textOnly ? "1 1 auto" : undefined,
            alignContent: isLandscape && !textOnly ? "center" : undefined,
            background: undefined,
            color: undefined,
          }}
        >
          <div
            style={{
              fontSize: isLandscape && textOnly ? 15 : 14,
              fontWeight: 700,
              lineHeight: 1.25,
              letterSpacing: "-0.005em",
              color: isLandscape && textOnly ? "#000000" : undefined,
              minWidth: 0,
              display: "-webkit-box",
              WebkitLineClamp: 1,
              WebkitBoxOrient: "vertical",
              overflow: "hidden",
              wordBreak: "break-word",
            }}
          >
            {product.name}
          </div>
          {product.description && product.description.trim().length > 0 && (
            <div
              style={{
                // Owner directive 2026-12-03 · live product-card description
                // renders as a flowing paragraph (no 2-line clamp) at
                // standard body size with tight, gap-free leading. The
                // previous WebkitLineClamp scaffolding is removed so the
                // full description paints inside the card meta column.
                fontSize: 14,
                lineHeight: 1.4,
                color: "var(--nex-text-dim)",
                minWidth: 0,
                margin: 0,
                padding: 0,
                wordBreak: "break-word",
              }}
            >
              {product.description}
            </div>
          )}
          {/* Owner directive 2026-11-06 · magnifier moved to the
              image (bottom-right overlay) · price now owns its own
              full row · no flex-wrapper needed · long prices wrap
              naturally without fighting for space with an icon.
              Owner directive 2026-11-28 (twenty-ninth pass) · editorial
              Template 15 moved the price into the name row above, so
              this standalone price block only renders in the other
              variants (grid + non-editorial landscape). */}
          {!(isLandscape && textOnly) && (
            <div
              style={{
                fontSize: 13,
                fontWeight: 800,
                color: "var(--nex-accent)",
                letterSpacing: "0.01em",
                lineHeight: 1.25,
                marginTop: 2,
                wordBreak: "break-word",
                overflowWrap: "anywhere",
              }}
            >
              {priceLabel}
            </div>
          )}
          {/* Owner-sealed 2026-12-03 · Universal Multi-Buy Pricing
              Doctrine · storefront chip. Renders under the price in
              every non-editorial variant (grid + landscape). Sits on
              its own row so long tier labels can't shove the price
              out of the card. Chip hidden when the product has no
              approved multi-buy quote (server passes `null`). */}
          {!(isLandscape && textOnly) && multiBuyChip && (
            <div
              data-nex-cover-multibuy-chip
              style={{
                marginTop: 4,
                display: "inline-flex",
                alignItems: "center",
                gap: 6,
                padding: "2px 8px",
                background: "rgba(249,115,22,0.10)",
                color: "var(--nex-accent, #F97316)",
                fontSize: 11,
                fontWeight: 700,
                letterSpacing: "0.01em",
                lineHeight: 1.25,
                borderRadius: 999,
                whiteSpace: "nowrap",
                maxWidth: "100%",
                overflow: "hidden",
                textOverflow: "ellipsis",
              }}
            >
              <span>{multiBuyChip.label}</span>
              <span
                aria-hidden
                style={{
                  width: 3,
                  height: 3,
                  borderRadius: "50%",
                  background: "currentColor",
                  opacity: 0.6,
                  flexShrink: 0,
                }}
              />
              <span style={{ opacity: 0.85 }}>{multiBuyChip.saving}</span>
            </div>
          )}
          {/* Owner directive 2026-11-28 (thirty-seventh pass) · editorial
              Template 15 · price + "open product page" affordance merged
              into a single orange pill · positioned UNDER the 2-line
              description (previously sat top-right of the name row).
              Leading "~" stripped so the pill reads as a clean price ·
              the chevron signals navigation to the product page. The
              outer <Link> handles the actual nav · pill is a visual
              cue, not a nested anchor. */}
          {isLandscape && textOnly && (
            <div
              style={{
                marginTop: 6,
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                gap: 10,
                minWidth: 0,
              }}
            >
              {/* Owner directive 2026-12-05 · colours now render ABOVE
                  the price+View-Product pill, both horizontally centred
                  under the description. Previous layout had swatches on
                  the left and pill on the right; owner wanted the pill
                  centred under the colour variants. Max five swatches
                  inline · beyond that a "+N" chip signals overflow. */}
              <div
                aria-hidden
                data-nex-cover-color-swatches
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 6,
                  minWidth: 0,
                  flexWrap: "wrap",
                }}
              >
                {(product.colors ?? []).slice(0, 5).map((c, i) => (
                  <span
                    key={`${c}-${i}`}
                    title={c}
                    style={{
                      // Owner directive 2026-11-28 (forty-first pass) ·
                      // swatches now match the price-pill height (24px)
                      // and use a crisp solid border instead of a
                      // dual-shadow halo (which read as a blur against
                      // the editorial backdrop). Pure, sharp rims.
                      display: "inline-block",
                      width: 24,
                      height: 24,
                      borderRadius: "50%",
                      background: c,
                      border: "1px solid rgba(0,0,0,0.35)",
                      flexShrink: 0,
                    }}
                  />
                ))}
                {(product.colors?.length ?? 0) > 5 && (
                  <span
                    style={{
                      fontSize: 11,
                      fontWeight: 700,
                      color: "var(--nex-text-dim)",
                      flexShrink: 0,
                    }}
                  >
                    +{(product.colors?.length ?? 0) - 5}
                  </span>
                )}
              </div>
              {/* Owner directive 2026-12-04 · category-view card affordance ·
                  the previous chevron-only pill was not readable as a CTA.
                  Owner said: "the buttons on the cards should be view
                  product". Pill now carries explicit "View Product" text
                  alongside the price so a buyer scanning a category grid
                  sees exactly what tapping the card does. Outer <Link>
                  still handles navigation · this span remains a visual
                  affordance, not a nested anchor. */}
              <span
                aria-hidden
                data-nex-cover-price-cta
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 8,
                  padding: "5px 12px",
                  background: "var(--nex-accent, #F97316)",
                  color: "#FFFFFF",
                  fontSize: 12,
                  fontWeight: 800,
                  letterSpacing: "0.02em",
                  lineHeight: 1.1,
                  borderRadius: 999,
                  whiteSpace: "nowrap",
                  flexShrink: 0,
                  textTransform: "uppercase",
                  boxShadow: "0 4px 10px rgba(0,0,0,0.25)",
                }}
              >
                <span style={{ fontSize: 13, textTransform: "none" }}>
                  {priceLabel.replace(/^~\s*/, "")}
                </span>
                <span
                  aria-hidden
                  style={{
                    width: 1,
                    height: 12,
                    background: "rgba(255,255,255,0.45)",
                  }}
                />
                <span>View Product</span>
                <svg
                  width={11}
                  height={11}
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={3}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden
                >
                  <polyline points="9 6 15 12 9 18" />
                </svg>
              </span>
            </div>
          )}
          {/* Owner-sealed 2026-12-03 · Universal Multi-Buy Pricing
              Doctrine · chip sits BELOW the editorial pill so the
              pill width can keep breathing. Same visual language as
              the grid/landscape chip for one consistent hint across
              every card variant. */}
          {isLandscape && textOnly && multiBuyChip && (
            <div
              data-nex-cover-multibuy-chip-editorial
              style={{
                marginTop: 6,
                display: "inline-flex",
                alignItems: "center",
                gap: 6,
                padding: "2px 8px",
                background: "rgba(249,115,22,0.10)",
                color: "var(--nex-accent, #F97316)",
                fontSize: 11,
                fontWeight: 700,
                letterSpacing: "0.01em",
                lineHeight: 1.25,
                borderRadius: 999,
                whiteSpace: "nowrap",
                maxWidth: "100%",
                overflow: "hidden",
                textOverflow: "ellipsis",
                alignSelf: "flex-start",
              }}
            >
              <span>{multiBuyChip.label}</span>
              <span
                aria-hidden
                style={{
                  width: 3,
                  height: 3,
                  borderRadius: "50%",
                  background: "currentColor",
                  opacity: 0.6,
                  flexShrink: 0,
                }}
              />
              <span style={{ opacity: 0.85 }}>{multiBuyChip.saving}</span>
            </div>
          )}
        </div>
      </Link>
    </>
  );
}

export function CoverProductGrid({
  products,
  peerAccountId,
  columns = 2,
  activeSectionId = ALL_TAB_ID,
  variant = "grid",
  brandStripUrl = null,
  textOnly = false,
}: {
  products: CoverProduct[];
  peerAccountId: string;
  columns?: 1 | 2 | 3;
  /**
   * When ALL_TAB_ID (default) all products render including uncategorised
   * (section_id === null). Any other value filters to strict match.
   */
  activeSectionId?: string;
  /** Founder direction 2026-09-30 · "landscape" forces a single-column
   *  list and asks each card to render horizontally · used by
   *  Template 11 Product Seller · Landscape. "round" forces 3 columns
   *  and asks each card to render as a circle · used by Template 14
   *  Personal Brand · Round Products. */
  variant?: "grid" | "landscape" | "round";
  /** Owner directive 2026-11-28 · Template 15 (product_hero_landscape)
   *  vertical brand-strip. Forwarded verbatim to each CoverProductCard.
   *  Only rendered when variant === "landscape". */
  brandStripUrl?: string | null;
  /** Owner directive 2026-11-28 (second pass) · when true + landscape
   *  variant, each card hides its brand strip + product image and paints
   *  a light-gray surface behind the text column. Used by Template 15. */
  textOnly?: boolean;
}): React.JSX.Element {
  const visible =
    activeSectionId === ALL_TAB_ID
      ? products
      : products.filter((p) => p.section_id === activeSectionId);
  const effectiveColumns =
    variant === "landscape"
      ? 1
      : variant === "round"
        ? 3
        : columns;
  return (
    <div
      style={{
        display: "grid",
        gridTemplateColumns: `repeat(${effectiveColumns}, minmax(0, 1fr))`,
        // Owner directive 2026-11-29 (seventh pass) · close the gap
        // between editorial product cards so the list reads as a
        // continuous stack of products rather than widely-spaced
        // tiles. Only the Template 15 editorial variant (landscape +
        // textOnly) uses the tight 4px gap · other variants keep the
        // original 12px so grid and horizontal rows stay legible.
        gap: variant === "landscape" && textOnly ? 4 : 12,
      }}
    >
      {visible.map((p) => (
        <CoverProductCard
          key={p.id}
          product={p}
          peerAccountId={peerAccountId}
          variant={variant}
          brandStripUrl={brandStripUrl}
          textOnly={textOnly}
        />
      ))}
    </div>
  );
}

// ─── Identity rail ───────────────────────────────────────────────────

export interface CoverSocialLinks {
  instagram?: string;
  tiktok?: string;
  facebook?: string;
  // Owner directive 2026-11-12 · X + YouTube added so the sealed
  // 5-platform brand-icon sprite can render everywhere. The DB
  // (nex_account_profile, nex_business) already stores these handles
  // (migrations 026/027 + 339) · they were never wired into the cover
  // render until now.
  x?: string;
  youtube?: string;
  whatsapp?: string;
  website?: string;
  other?: { label: string; url: string }[];
}

export function CoverIdentityRail({
  handle,
  location,
  social,
  themeId,
}: {
  handle: string | null;
  location: string | null;
  social: CoverSocialLinks | null;
  themeId: string;
}): React.JSX.Element {
  // Owner directive 2026-11-12 · shop templates render ONLY the 5
  // branded platforms (Instagram, TikTok, X, YouTube, Facebook) via
  // the owner-provided sprite. WhatsApp + Website rows are removed
  // per owner feedback: "we dont have on shop templates - website url
  // or whats app". Other-link (uncommon custom links) also drops.
  // Backend columns stay intact · this is a render cut, not a data
  // cut · they can be re-shown later if needed.
  const icons = social
    ? [
        social.instagram && { kind: "brand" as const, key: "ig", platform: "instagram" as const, label: "Instagram", url: `https://instagram.com/${strip(social.instagram)}` },
        social.tiktok    && { kind: "brand" as const, key: "tt", platform: "tiktok"    as const, label: "TikTok",    url: `https://tiktok.com/@${strip(social.tiktok).replace(/^@/, "")}` },
        social.x         && { kind: "brand" as const, key: "x",  platform: "x"         as const, label: "X",         url: `https://x.com/${strip(social.x).replace(/^@/, "")}` },
        social.youtube   && { kind: "brand" as const, key: "yt", platform: "youtube"   as const, label: "YouTube",   url: `https://youtube.com/@${strip(social.youtube).replace(/^@/, "")}` },
        social.facebook  && { kind: "brand" as const, key: "fb", platform: "facebook"  as const, label: "Facebook",  url: `https://facebook.com/${strip(social.facebook)}` },
      ].filter(Boolean)
    : [];
  return (
    <div
      data-nex-cover-rise
      style={{
        display: "grid",
        gap: 10,
        padding: "20px 4px 4px",
        // Founder direction 2026-09-30 · dashed top border removed ·
        // identity rail now flows straight up into the pagination row
        // above without a divider line.
      }}
    >
      {/* Owner-sealed 2026-11-13 · handle line retired from the footer
          · the shop identity header already carries the shop name ·
          @handle in the footer was duplicating the burger-menu
          "@handbags-direct" line. `handle` prop kept for API stability
          so every call-site can stay unchanged. */}
      {false && handle ? <span /> : null}
      {icons.length > 0 && (
        <div
          style={{
            display: "flex",
            gap: 8,
            // Owner directive 2026-11-09 · Social Links on 1 row only.
            // `minWidth: 0` is the key fix · without it the grid child
            // expands past its column (default `min-width: auto`) and
            // icons on the right end up clipped. With `minWidth: 0` the
            // row respects the parent column width and `overflowX: auto`
            // takes over · scrolling horizontally when needed.
            minWidth: 0,
            flexWrap: "nowrap",
            overflowX: "auto",
            overflowY: "hidden",
            scrollbarWidth: "none",
            paddingRight: 4,
          }}
        >
          {icons.map((it) => {
            if (!it) return null;
            // Owner directive 2026-11-12 · only the 5 branded
            // platforms render here · the sprite image is the icon,
            // so the link is a bare wrapper with no gold pill.
            return (
              <a
                key={it.key}
                href={it.url}
                target="_blank"
                rel="noreferrer noopener"
                aria-label={it.label}
                title={it.label}
                style={{
                  flexShrink: 0,
                  display: "inline-flex",
                  textDecoration: "none",
                  lineHeight: 0,
                }}
              >
                <SocialBrandIcon platform={it.platform} size={30} />
              </a>
            );
          })}
        </div>
      )}
      {/* Owner-sealed 2026-11-13 · footer location line (📍 city)
          retired · address now lives only in the burger menu's Visit
          Us slider · `location` prop kept for API stability. */}
      {false && location ? <span /> : null}
      <div
        style={{
          marginTop: 4,
          display: "flex",
          alignItems: "center",
          gap: 6,
          fontSize: 10,
          fontWeight: 600,
          letterSpacing: "0.14em",
          textTransform: "uppercase",
          color: "var(--nex-text-dim)",
        }}
      >
        <CharmGlyph themeId={themeId} size={12} />
        Powered by NEX
      </div>
    </div>
  );
}

function strip(v: string): string {
  return v.trim().replace(/^https?:\/\//, "").replace(/\/$/, "");
}

// ─── Sticky action bar (conversion only) ─────────────────────────────

export function CoverStickyBar({
  chatHref,
  menuHref,
  cartHref,
  chatLabel = "Chat",
  menuLabel = "Menu",
  cartLabel = "Cart",
}: {
  chatHref: string;
  menuHref?: string | null;
  cartHref?: string;
  chatLabel?: string;
  menuLabel?: string;
  cartLabel?: string;
}): React.JSX.Element {
  return (
    <div
      data-nex-cover-sticky-bar
      style={{
        position: "fixed",
        left: 0,
        right: 0,
        bottom: 0,
        zIndex: 30,
        padding: "10px 16px calc(env(safe-area-inset-bottom, 0) + 12px)",
        background:
          "linear-gradient(0deg, rgba(3,8,20,0.94) 0%, rgba(3,8,20,0.82) 60%, rgba(3,8,20,0.4) 100%)",
        backdropFilter: "blur(16px) saturate(1.1)",
        WebkitBackdropFilter: "blur(16px) saturate(1.1)",
        borderTop: "1px solid var(--nex-accent-soft)",
      }}
    >
      <div
        style={{
          maxWidth: 720,
          margin: "0 auto",
          display: "flex",
          gap: 8,
        }}
      >
        <StickyBtn href={chatHref} primary>
          💬 <span style={{ marginLeft: 6 }}>{chatLabel}</span>
        </StickyBtn>
        {menuHref && (
          <StickyBtn href={menuHref}>
            🍽 <span style={{ marginLeft: 6 }}>{menuLabel}</span>
          </StickyBtn>
        )}
        {cartHref && (
          <StickyBtn href={cartHref}>
            🛒 <span style={{ marginLeft: 6 }}>{cartLabel}</span>
          </StickyBtn>
        )}
      </div>
    </div>
  );
}

function StickyBtn({
  href,
  primary,
  children,
}: {
  href: string;
  primary?: boolean;
  children: React.ReactNode;
}): React.JSX.Element {
  return (
    <Link
      href={href}
      style={{
        flex: 1,
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "12px 16px",
        borderRadius: 12,
        fontFamily: "var(--nex-font-display)",
        fontSize: 14,
        fontWeight: 700,
        letterSpacing: "0.01em",
        textDecoration: "none",
        color: primary ? "#fff" : "var(--nex-text)",
        background: primary
          ? "var(--nex-accent)"
          : "var(--nex-accent-faint)",
        border: primary
          ? "1px solid var(--nex-accent)"
          : "1px solid var(--nex-accent-soft)",
        boxShadow: primary
          ? "0 10px 24px rgba(0,0,0,0.45), 0 0 18px var(--nex-accent-glow)"
          : "0 6px 16px rgba(0,0,0,0.4)",
      }}
    >
      {children}
    </Link>
  );
}

// ─── Helpers ─────────────────────────────────────────────────────────

function formatMoney(currency: string, minor: number): string {
  const c = currency.toUpperCase();
  if (c === "IDR") {
    return `Rp ${Math.round(minor / 100).toLocaleString("id-ID")}`;
  }
  const sym = c === "GBP" ? "£" : c === "USD" ? "$" : c === "EUR" ? "€" : `${c} `;
  return `${sym}${(minor / 100).toFixed(2)}`;
}

// ─── Compact icon glyphs (theme-tinted) ──────────────────────────────

function IconInstagram(): React.JSX.Element {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden>
      <rect x="4" y="4" width="16" height="16" rx="4.5" stroke="currentColor" strokeWidth="1.6" />
      <circle cx="12" cy="12" r="3.6" stroke="currentColor" strokeWidth="1.6" />
      <circle cx="17" cy="7" r="0.9" fill="currentColor" />
    </svg>
  );
}
function IconTikTok(): React.JSX.Element {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path d="M14.5 4v9.2a3 3 0 11-3-3V13a1.7 1.7 0 100 3.4A1.7 1.7 0 0013.2 14V4h1.3c.2 1.7 1.4 3 3 3.2" stroke="currentColor" strokeWidth="1.5" fill="none" strokeLinejoin="round" />
    </svg>
  );
}
function IconFacebook(): React.JSX.Element {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path d="M14 8h2V5h-2a3 3 0 00-3 3v2H9v3h2v7h3v-7h2l1-3h-3V8a1 1 0 011-1z" stroke="currentColor" strokeWidth="1.4" fill="none" strokeLinejoin="round" />
    </svg>
  );
}
function IconWhatsApp(): React.JSX.Element {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path d="M4 20l1.5-4A7 7 0 1112 19a7 7 0 01-3.5-.9L4 20zM9 9.5c0-.4.4-.5.7-.5s.5 0 .7.5.7 1.5.7 1.7-.2.4-.5.5c-.3.2-.4.3-.2.6.4.7 1.3 1.6 2 2 .3.1.5 0 .6-.2.2-.3.4-.5.7-.5.5 0 1.4.7 1.7.9.2.2.2.4.1.5-.3.6-1 1.1-1.7 1.1-1.4 0-3.4-1.5-4.4-3.4-.4-.6-.4-1.3-.4-1.7z" stroke="currentColor" strokeWidth="1.3" fill="none" strokeLinejoin="round" />
    </svg>
  );
}
function IconGlobe(): React.JSX.Element {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden>
      <circle cx="12" cy="12" r="8" stroke="currentColor" strokeWidth="1.5" />
      <path d="M4 12h16M12 4c2.5 2.5 3.5 5 3.5 8s-1 5.5-3.5 8M12 4C9.5 6.5 8.5 9 8.5 12s1 5.5 3.5 8" stroke="currentColor" strokeWidth="1.3" fill="none" />
    </svg>
  );
}
function IconLink(): React.JSX.Element {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path d="M10 14a3 3 0 000-4l-1-1a3 3 0 10-4 4l1 1M14 10a3 3 0 000 4l1 1a3 3 0 104-4l-1-1" stroke="currentColor" strokeWidth="1.5" fill="none" strokeLinecap="round" />
    </svg>
  );
}
