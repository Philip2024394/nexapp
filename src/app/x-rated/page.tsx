// src/app/x-rated/page.tsx
//
// Owner directive 2026-12-05 · screen 1 of the eight-screen reference.
// Hero image + Browse-Our-Range CTA + four trust badges + 8-tile
// category rail + Newest Products rail (four most recently added
// family leads · sorted by nex_product.created_at desc) + WhatsApp
// enquiry block. Overlay logo, headline and subline removed
// 2026-12-05 — the hero poster carries its own copy.

import Link from "next/link";
import * as React from "react";
import { XRATED } from "@/lib/nex-native/x-rated-public/palette";
import {
  XRATED_HOME_HERO_OVERRIDE_URL,
  XRATED_TRUST_BADGES,
  type XRatedTrustBadgeIconKind,
} from "@/lib/nex-native/x-rated-public/config";
import { loadXRatedCatalogue } from "@/lib/nex-native/x-rated-public/catalogue-data";
import { XRATED_HOME_CATEGORY_RAIL } from "@/lib/nex-native/x-rated-public/category-display-overrides";
import { whatsappLink } from "@/lib/nex-native/x-rated-public/contact-links";
import {
  XRatedHeader,
  XRatedPageShell,
} from "@/components/nex-native/x-rated-public/XRatedChrome";
import { XRatedImage } from "@/components/nex-native/x-rated-public/XRatedImage";
import { XRatedProductCard } from "@/components/nex-native/x-rated-public/XRatedProductCard";
import { XRatedCategoryTile } from "@/components/nex-native/x-rated-public/XRatedCategoryTile";

export const dynamic = "force-dynamic";

export default async function XRatedHomePage(): Promise<React.JSX.Element> {
  const catalogue = await loadXRatedCatalogue();
  const hero =
    XRATED_HOME_HERO_OVERRIDE_URL ??
    catalogue.business?.shop_cover_image_url ??
    null;
  // Owner directive 2026-12-05 · home-page product rail is the four
  // NEWEST family-lead products across the whole catalogue (by
  // nex_product.created_at descending), not the static first-four
  // from catalogue order. Products still appear in their own
  // category page; this rail is an "just added" showcase.
  const newest = [...catalogue.allLeadProducts]
    .sort((a, b) => {
      const da = a.created_at ?? "";
      const db = b.created_at ?? "";
      // String compare works on ISO-8601 timestamps · newest first.
      if (db < da) return -1;
      if (db > da) return 1;
      return 0;
    })
    .slice(0, 4);
  // Owner directive 2026-12-05 · the home page rail renders a sealed
  // six-tile order: Tool Belts · Tool Lanyards · Lifting Bags · Tool
  // Bags · Tools · Work Wear. Four are live sections (name resolved
  // via category-display-overrides inside loadXRatedCatalogue); the
  // last two are placeholder tiles until the HQ sections are seeded.
  const sectionsByDisplayName = new Map(
    catalogue.sections.map((s) => [s.name.trim().toLowerCase(), s] as const),
  );
  const homeCategoryRail = XRATED_HOME_CATEGORY_RAIL.map((entry) => {
    if (entry.kind === "section") {
      const match = sectionsByDisplayName.get(
        entry.displayName.trim().toLowerCase(),
      );
      return match
        ? ({ kind: "section", section: match } as const)
        : ({
            kind: "placeholder",
            placeholder: {
              name: entry.displayName,
              reason: "Section not found in HQ yet.",
            },
          } as const);
    }
    return { kind: "placeholder", placeholder: entry.placeholder } as const;
  });
  return (
    <XRatedPageShell header={<XRatedHeader />} activeTab="home">
      {/* Hero block · image + overlay copy + Browse CTA */}
      <section data-nex-xrated-hero style={{ position: "relative" }}>
        <div style={{ position: "relative", borderRadius: 18, overflow: "hidden" }}>
          <XRatedImage
            src={hero}
            alt="X-Rated scaffolding safety gear"
            ratio="4 / 5"
            placeholderLabel="Home hero cover"
            radius={18}
          />
          {/* Owner directive 2026-12-05 · overlay logo + headline +
              subline + darkening gradient removed. The poster image
              carries its own composition and copy; only the CTA
              remains, sitting flush to the bottom-left over a
              scoped drop-shadow so it reads on any image. */}
          <div
            style={{
              position: "absolute",
              left: 20,
              right: 20,
              bottom: 20,
              display: "flex",
            }}
          >
            <Link
              href="/x-rated/categories"
              data-nex-xrated-browse-cta
              style={{
                padding: "11px 22px",
                borderRadius: 999,
                // Owner directive 2026-12-05 · vivid orange pill with
                // black text + right-side arrow. Mirrors the poster's
                // black-on-orange copy strip. Scoped override — brand
                // palette (#D97A3F) is preserved everywhere else.
                background: "#FF7A1A",
                color: "#000000",
                fontSize: 13,
                fontWeight: 900,
                letterSpacing: "0.04em",
                textTransform: "uppercase",
                textDecoration: "none",
                border: "1px solid #CC5200",
                boxShadow: "0 4px 10px rgba(0,0,0,0.3)",
                display: "inline-flex",
                alignItems: "center",
                gap: 10,
              }}
            >
              <span>Browse Our Range</span>
              <svg
                aria-hidden
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={2.4}
                strokeLinecap="round"
                strokeLinejoin="round"
                style={{ display: "block" }}
              >
                <path d="M5 12h14" />
                <path d="M13 6l6 6-6 6" />
              </svg>
            </Link>
          </div>
        </div>
      </section>

      {/* Trust badges · four pills */}
      <section data-nex-xrated-trust-badges aria-label="Why choose X-Rated">
        <div
          style={{
            display: "grid",
            gridTemplateColumns: `repeat(${XRATED_TRUST_BADGES.length}, 1fr)`,
            gap: 8,
          }}
        >
          {XRATED_TRUST_BADGES.map((b) => (
            <div
              key={b.label}
              style={{
                /* Owner directive 2026-12-05 · icon inside an orange
                   ring (no fill), label bare underneath. No outer
                   card / shadow / background. */
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                gap: 6,
                padding: "4px 2px",
                textAlign: "center",
              }}
            >
              <span
                aria-hidden
                style={{
                  width: 54,
                  height: 54,
                  borderRadius: 999,
                  border: "2px solid #FF7A1A",
                  background: "transparent",
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  boxSizing: "border-box",
                }}
              >
                <TrustBadgeIcon kind={b.iconKind} />
              </span>
              <span
                style={{
                  fontSize: 11,
                  fontWeight: 800,
                  lineHeight: 1.15,
                  color: XRATED.inkPrimary,
                  letterSpacing: "0.02em",
                }}
              >
                {b.label}
              </span>
            </div>
          ))}
        </div>
      </section>

      {/* Our Product Categories · owner-sealed 6-tile rail in fixed
          order · 2-up grid · placeholder tiles for sections not yet
          seeded in HQ. */}
      <section data-nex-xrated-home-categories>
        <SectionHeading
          title="Our Product Categories"
          seeAllHref="/x-rated/categories"
        />
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "1fr 1fr",
            gap: 10,
          }}
        >
          {homeCategoryRail.map((entry, i) => {
            if (entry.kind === "section") {
              const s = entry.section;
              return (
                <XRatedCategoryTile
                  key={s.id}
                  name={s.name}
                  href={`/x-rated/category/${s.id}`}
                  coverImageUrl={s.coverImageUrl}
                  productCount={s.leadProducts.length}
                  compact
                />
              );
            }
            return (
              <PlaceholderCategoryTile
                key={`placeholder-${i}`}
                name={entry.placeholder.name}
              />
            );
          })}
        </div>
      </section>

      {/* Newest products · four most recently added family leads */}
      {newest.length > 0 ? (
        <section data-nex-xrated-home-newest>
          <SectionHeading
            title="Newest Products"
            seeAllHref="/x-rated/categories"
          />
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "1fr 1fr",
              gap: 12,
            }}
          >
            {newest.map((p) => (
              <XRatedProductCard
                key={p.id}
                product={p}
                compact
              />
            ))}
          </div>
        </section>
      ) : null}

      {/* Owner directive 2026-12-05 · small WhatsApp enquiry block
          sits below the featured rail. Connects to the owner's real
          number (+62 813 9200 0050) via contact-links.whatsappLink. */}
      <EnquiryBlock />
    </XRatedPageShell>
  );
}

function SectionHeading({
  title,
  seeAllHref,
}: {
  readonly title: string;
  readonly seeAllHref: string;
}): React.JSX.Element {
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        marginBottom: 10,
      }}
    >
      <h2
        style={{
          margin: 0,
          fontSize: 16,
          fontWeight: 900,
          letterSpacing: "0.01em",
          color: XRATED.inkPrimary,
        }}
      >
        {title}
      </h2>
      <Link
        href={seeAllHref}
        style={{
          fontSize: 11,
          fontWeight: 800,
          letterSpacing: "0.04em",
          textTransform: "uppercase",
          color: XRATED.accentDeep,
          textDecoration: "none",
        }}
      >
        See all
      </Link>
    </div>
  );
}

/**
 * Owner directive 2026-12-05 · placeholder category tile for the
 * home-page rail. Visually mirrors the compact XRatedCategoryTile
 * (square image slot + vivid-orange strip with the category name)
 * but renders a cream "Coming soon" block in the image slot and is
 * not clickable (no href). Used until the HQ section row exists.
 */
function PlaceholderCategoryTile({
  name,
}: {
  readonly name: string;
}): React.JSX.Element {
  return (
    <div
      data-nex-xrated-category-tile
      data-compact="1"
      data-placeholder="1"
      aria-label={`${name} · coming soon`}
      style={{
        display: "flex",
        flexDirection: "column",
        borderRadius: 14,
        overflow: "hidden",
        background: "transparent",
      }}
    >
      <div
        aria-hidden
        style={{
          aspectRatio: "4 / 3",
          background: XRATED.bgSoft,
          border: `1px dashed ${XRATED.border}`,
          borderRadius: 0,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          color: XRATED.inkDim,
          fontSize: 11,
          fontWeight: 800,
          letterSpacing: "0.08em",
          textTransform: "uppercase",
        }}
      >
        Coming soon
      </div>
      <div
        data-nex-xrated-category-strip
        style={{
          background: "#FF7A1A",
          padding: "10px 12px",
          textAlign: "center",
          opacity: 0.85,
        }}
      >
        <span
          style={{
            display: "block",
            color: "#000000",
            fontWeight: 900,
            fontSize: 13,
            lineHeight: 1.2,
            letterSpacing: "0.02em",
            overflow: "hidden",
            textOverflow: "ellipsis",
            whiteSpace: "nowrap",
          }}
        >
          {name}
        </span>
      </div>
    </div>
  );
}

/**
 * Owner directive 2026-12-05 · small WhatsApp enquiry rail on the
 * home page. Heading + one-line subtitle + green "Chat on WhatsApp"
 * pill with the WhatsApp speech-bubble glyph. Wired to the owner's
 * real number (+62 813 9200 0050) via contact-links.whatsappLink; if
 * the number is ever reset to the TODO_ placeholder the button
 * renders as a greyed "Pending" chip instead of a dead link.
 */
function EnquiryBlock(): React.JSX.Element {
  const href = whatsappLink({ subject: "Retail / wholesale enquiry" });
  return (
    <section
      data-nex-xrated-home-enquiry
      aria-label="Enquire on WhatsApp"
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        gap: 10,
        padding: "18px 16px 20px",
        borderRadius: 14,
        background: XRATED.bgSoft,
        border: `1px solid ${XRATED.border}`,
        textAlign: "center",
      }}
    >
      <h3
        style={{
          margin: 0,
          fontSize: 16,
          fontWeight: 900,
          letterSpacing: "0.01em",
          color: XRATED.inkPrimary,
        }}
      >
        Ready to enquire?
      </h3>
      <p
        style={{
          margin: 0,
          fontSize: 12.5,
          lineHeight: 1.4,
          color: XRATED.inkDim,
          maxWidth: 320,
        }}
      >
        Retail or wholesale · ask us about pricing, bulk quotes and delivery.
      </p>
      {href ? (
        <a
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          data-nex-xrated-home-enquiry-cta
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 8,
            padding: "9px 16px",
            borderRadius: 999,
            background: "#25D366",
            color: "#000000",
            fontSize: 13,
            fontWeight: 900,
            letterSpacing: "0.03em",
            textDecoration: "none",
            border: "1px solid #128C7E",
            boxShadow: "0 3px 8px rgba(18,140,126,0.25)",
          }}
        >
          <WhatsAppGlyph />
          <span>Chat on WhatsApp</span>
        </a>
      ) : (
        <span
          data-nex-xrated-home-enquiry-cta
          data-pending="1"
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 8,
            padding: "9px 16px",
            borderRadius: 999,
            background: XRATED.bgTile,
            color: XRATED.inkDim,
            fontSize: 13,
            fontWeight: 800,
            letterSpacing: "0.03em",
            border: `1px dashed ${XRATED.borderStrong}`,
          }}
        >
          <WhatsAppGlyph muted />
          <span>Chat on WhatsApp · pending</span>
        </span>
      )}
    </section>
  );
}

/** WhatsApp speech-bubble glyph · solid, no fill when muted. Inline
 *  SVG keeps it crisp at any DPR and independent of platform emoji. */
function WhatsAppGlyph({ muted = false }: { readonly muted?: boolean }): React.JSX.Element {
  return (
    <svg
      aria-hidden
      width={18}
      height={18}
      viewBox="0 0 24 24"
      fill={muted ? "none" : "#000000"}
      stroke={muted ? "currentColor" : "none"}
      strokeWidth={muted ? 1.8 : 0}
      strokeLinecap="round"
      strokeLinejoin="round"
      style={{ display: "block" }}
    >
      <path d="M12 2.5a9.5 9.5 0 0 0-8.1 14.4L2.5 21.5l4.8-1.3A9.5 9.5 0 1 0 12 2.5zm5.3 13.4c-.2.6-1.3 1.2-1.8 1.3-.5.1-1.1.1-1.8-.1-.4-.1-1-.3-1.7-.6-3-1.3-5-4.4-5.1-4.6-.2-.2-1.2-1.6-1.2-3 0-1.5.8-2.2 1-2.5.3-.3.6-.4.8-.4h.6c.2 0 .4 0 .6.5l.9 2c.1.2.1.4 0 .6-.1.2-.2.3-.3.5l-.4.5c-.1.1-.3.3-.1.6.1.3.6 1.1 1.4 1.8 1 .9 1.9 1.2 2.2 1.3.3.1.4 0 .6-.1.2-.2.7-.8.9-1.1.2-.3.4-.2.6-.1.3.1 1.8.9 2.1 1 .3.1.5.2.6.3.1.2.1.8-.1 1.6z" />
    </svg>
  );
}

function EmptyBlock({ message }: { readonly message: string }): React.JSX.Element {
  return (
    <div
      style={{
        padding: "22px 16px",
        borderRadius: 12,
        background: XRATED.bgSoft,
        border: `1px dashed ${XRATED.border}`,
        color: XRATED.inkDim,
        textAlign: "center",
        fontSize: 13,
      }}
    >
      {message}
    </div>
  );
}

/**
 * Owner directive 2026-12-05 · crisp, detailed, solid-black trust-
 * badge icons. Inline SVG so they render pixel-sharp at every DPR
 * and don't depend on platform emoji fonts. 36px nominal, currentColor
 * set to near-black. 2px stroke, rounded joints · chunky enough to
 * read from arm's length on a phone hero.
 */
function TrustBadgeIcon({ kind }: { readonly kind: XRatedTrustBadgeIconKind }): React.JSX.Element {
  const common = {
    width: 36,
    height: 36,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.8,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true,
    style: { color: "#111111", display: "block" },
  };
  switch (kind) {
    case "shield":
      return (
        <svg {...common}>
          {/* Shield outline */}
          <path d="M12 2.5L4 5.2v5.6c0 5 3.4 9.1 8 10.7 4.6-1.6 8-5.7 8-10.7V5.2l-8-2.7z" />
          {/* Inner tick for "durable" */}
          <path d="M8.5 12l2.5 2.5L15.5 10" />
        </svg>
      );
    case "toolbox":
      return (
        <svg {...common}>
          {/* Lid handle */}
          <path d="M9 7V5.5A1.5 1.5 0 0 1 10.5 4h3A1.5 1.5 0 0 1 15 5.5V7" />
          {/* Box body */}
          <rect x="3" y="7" width="18" height="12" rx="1.5" />
          {/* Divider shelf */}
          <path d="M3 12h18" />
          {/* Latch */}
          <rect x="10.5" y="10.5" width="3" height="3" rx="0.4" />
        </svg>
      );
    case "gear":
      return (
        <svg {...common}>
          {/* 8-tooth gear · chunky industrial feel */}
          <path d="M12 2.5l1.3 2.1 2.4-.4.5 2.4 2.2 1.1-1 2.2 1 2.2-2.2 1.1-.5 2.4-2.4-.4L12 17.3l-1.3-2.1-2.4.4-.5-2.4-2.2-1.1 1-2.2-1-2.2 2.2-1.1.5-2.4 2.4.4L12 2.5z" />
          <circle cx="12" cy="9.9" r="2.4" />
          {/* Small offset to balance (adjusts optical weight) */}
          <path d="M9.5 20.5h5" />
        </svg>
      );
    case "seal":
      return (
        <svg {...common}>
          {/* Scalloped quality seal · 12-lobed rosette */}
          <path d="M12 2.6l1.5 1.4 2-.6.9 1.9 2.1.1.2 2.1 1.9.9-.6 2 1.4 1.5-1.4 1.5.6 2-1.9.9-.2 2.1-2.1.1-.9 1.9-2-.6L12 19.4l-1.5-1.4-2 .6-.9-1.9-2.1-.1-.2-2.1-1.9-.9.6-2L2.6 12l1.4-1.5-.6-2 1.9-.9.2-2.1 2.1-.1.9-1.9 2 .6L12 2.6z" />
          {/* Inner tick */}
          <path d="M8.8 11.8l2.3 2.3 4.1-4.6" />
        </svg>
      );
  }
}
