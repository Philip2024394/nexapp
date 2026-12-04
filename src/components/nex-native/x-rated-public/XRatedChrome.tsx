// src/components/nex-native/x-rated-public/XRatedChrome.tsx
//
// Owner directive 2026-12-05 · shared top header + bottom tab bar
// for every /x-rated page. Mobile-first, cream + burnt-orange.
// Lives on a server-component surface so no "use client" needed;
// Links are plain Next.js <Link> components.

import Link from "next/link";
import * as React from "react";
import { XRATED, type XRatedPaletteKey } from "@/lib/nex-native/x-rated-public/palette";
import {
  XRATED_BRAND_NAME,
  XRATED_LOGO_URL,
} from "@/lib/nex-native/x-rated-public/config";
import { XRatedBurgerMenu } from "./XRatedBurgerMenu";
import { XRatedHeaderEnquiryIcon } from "./XRatedHeaderEnquiryIcon";

void (null as unknown as XRatedPaletteKey);

/** Top header · logo centred, burger on the right. The mock-up shows
 *  a status-bar row at the very top; we leave that to the browser
 *  chrome (keeps the home-screen install experience clean). */
export function XRatedHeader({
  breadcrumb,
}: {
  /** Optional breadcrumb line shown under the logo, e.g.
   *  "Home › Lanyards & Safety". When null the logo stands alone. */
  readonly breadcrumb?: React.ReactNode;
}): React.JSX.Element {
  return (
    <header
      data-nex-xrated-header
      style={{
        position: "sticky",
        top: 0,
        zIndex: 20,
        background: XRATED.bgPage,
        borderBottom: `1px solid ${XRATED.border}`,
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "14px 18px 10px",
          gap: 12,
        }}
      >
        <Link
          href="/x-rated"
          data-nex-xrated-logo
          aria-label={`${XRATED_BRAND_NAME} · home`}
          style={{
            textDecoration: "none",
            display: "inline-flex",
            flexDirection: "column",
            alignItems: "flex-start",
            lineHeight: 1,
            gap: 4,
          }}
        >
          {/* Owner-supplied metallic wordmark · transparent PNG, scales
              fluidly with the header. Height kept ≤ 44px on mobile so
              the sticky bar stays compact. */}
          <img
            src={XRATED_LOGO_URL}
            alt={XRATED_BRAND_NAME}
            style={{
              display: "block",
              height: 44,
              width: "auto",
              maxWidth: "min(70vw, 260px)",
              objectFit: "contain",
            }}
          />
          <span
            style={{
              fontSize: 9,
              fontWeight: 700,
              letterSpacing: "0.22em",
              color: XRATED.inkDim,
              whiteSpace: "nowrap",
            }}
          >
            TRADE · WHOLESALE · RETAIL
          </span>
        </Link>
        <div
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 10,
          }}
        >
          <XRatedHeaderEnquiryIcon />
          <XRatedBurgerMenu />
        </div>
      </div>
      {breadcrumb ? (
        <div
          data-nex-xrated-breadcrumb
          style={{
            padding: "2px 18px 10px",
            fontSize: 12,
            color: XRATED.inkDim,
            letterSpacing: "0.02em",
          }}
        >
          {breadcrumb}
        </div>
      ) : null}
    </header>
  );
}

/** Breadcrumb helper · renders "Home › A › B" styled for the header. */
export function XRatedBreadcrumb({
  trail,
}: {
  readonly trail: ReadonlyArray<{ label: string; href?: string }>;
}): React.JSX.Element {
  return (
    <nav aria-label="Breadcrumb" style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
      {trail.map((item, i) => {
        const isLast = i === trail.length - 1;
        const sep =
          i > 0 ? (
            <span aria-hidden style={{ color: XRATED.inkMuted, margin: "0 4px" }}>›</span>
          ) : null;
        if (item.href && !isLast) {
          return (
            <React.Fragment key={`${i}-${item.label}`}>
              {sep}
              <Link
                href={item.href}
                style={{ color: XRATED.inkDim, textDecoration: "none" }}
              >
                {item.label}
              </Link>
            </React.Fragment>
          );
        }
        return (
          <React.Fragment key={`${i}-${item.label}`}>
            {sep}
            <span style={{ color: isLast ? XRATED.inkPrimary : XRATED.inkDim, fontWeight: isLast ? 700 : 400 }}>
              {item.label}
            </span>
          </React.Fragment>
        );
      })}
    </nav>
  );
}

type TabKey = "home" | "categories" | "search" | "contact";

const TAB_ITEMS: ReadonlyArray<{ key: TabKey; label: string; href: string; icon: string }> = [
  { key: "home", label: "Home", href: "/x-rated", icon: "⌂" },
  { key: "categories", label: "Categories", href: "/x-rated/categories", icon: "☰" },
  { key: "search", label: "Search", href: "/x-rated/search", icon: "⌕" },
  // Owner directive 2026-12-05 · Order-Enquiry doctrine renamed the
  // customer-facing contact route from /x-rated/enquire to /x-rated/
  // contact. The old /enquire path now 308-redirects to /contact.
  { key: "contact", label: "Contact", href: "/x-rated/contact", icon: "✉" },
];

/** Bottom tab bar · 4 tabs matching the design. The active tab paints
 *  the burnt-orange accent. */
export function XRatedTabBar({
  active,
}: {
  readonly active: TabKey;
}): React.JSX.Element {
  return (
    <nav
      aria-label="Primary"
      data-nex-xrated-tabbar
      style={{
        position: "sticky",
        bottom: 0,
        zIndex: 20,
        background: XRATED.bgPage,
        borderTop: `1px solid ${XRATED.border}`,
        display: "grid",
        gridTemplateColumns: "repeat(4, 1fr)",
        padding: "8px 4px calc(8px + env(safe-area-inset-bottom, 0px))",
        gap: 0,
      }}
    >
      {TAB_ITEMS.map((t) => {
        const isActive = t.key === active;
        return (
          <Link
            key={t.key}
            href={t.href}
            data-nex-xrated-tab={t.key}
            data-active={isActive ? "1" : "0"}
            style={{
              textDecoration: "none",
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              gap: 2,
              padding: "6px 4px",
              color: isActive ? XRATED.accent : XRATED.inkDim,
            }}
          >
            <span style={{ fontSize: 18, lineHeight: 1 }}>{t.icon}</span>
            <span
              style={{
                fontSize: 10,
                fontWeight: 700,
                letterSpacing: "0.04em",
                textTransform: "uppercase",
              }}
            >
              {t.label}
            </span>
          </Link>
        );
      })}
    </nav>
  );
}

/** Page shell · sticky header + sticky bottom tab bar + scrollable
 *  body in between. Mobile-first with a max-width desktop cap so the
 *  layout doesn't stretch into a wasteland on wide screens. */
export function XRatedPageShell({
  header,
  footer,
  activeTab,
  children,
}: {
  readonly header?: React.ReactNode;
  readonly footer?: React.ReactNode;
  readonly activeTab: TabKey;
  readonly children: React.ReactNode;
}): React.JSX.Element {
  return (
    <div
      data-nex-xrated-shell
      style={{
        minHeight: "100dvh",
        background: XRATED.bgPage,
        color: XRATED.inkPrimary,
        fontFamily:
          "'Inter', ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif",
        display: "flex",
        flexDirection: "column",
      }}
    >
      <div
        style={{
          maxWidth: 820,
          width: "100%",
          marginInline: "auto",
          flex: 1,
          display: "flex",
          flexDirection: "column",
        }}
      >
        {header}
        <main
          style={{
            flex: 1,
            padding: "16px 18px 24px",
            display: "flex",
            flexDirection: "column",
            gap: 20,
          }}
        >
          {children}
        </main>
        {footer}
        <XRatedTabBar active={activeTab} />
      </div>
    </div>
  );
}
