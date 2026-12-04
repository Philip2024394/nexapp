"use client";

// src/components/nex-native/x-rated-public/XRatedBurgerMenu.tsx
//
// Owner directive 2026-12-05 · the burger in XRatedHeader opens a
// right-side slide-in drawer covering ~82vw of the viewport. Backdrop
// scrim · click-outside closes · Esc closes · body scroll locked
// while open · smooth translate animation.
//
// Items match the bottom tab bar + WhatsApp quick link. Adding new
// top-level pages is a one-line edit to the ITEMS array.

import Link from "next/link";
import * as React from "react";
import { createPortal } from "react-dom";
import { XRATED } from "@/lib/nex-native/x-rated-public/palette";
import { whatsappLink } from "@/lib/nex-native/x-rated-public/contact-links";
import {
  XRATED_WHATSAPP_NUMBER,
  XRATED_LOGO_URL,
  XRATED_BRAND_NAME,
  isConfigured,
} from "@/lib/nex-native/x-rated-public/config";

interface MenuItem {
  readonly label: string;
  readonly href: string;
  readonly icon: string;
}

const ITEMS: ReadonlyArray<MenuItem> = [
  { label: "Home", href: "/x-rated", icon: "⌂" },
  { label: "Categories", href: "/x-rated/categories", icon: "☰" },
  { label: "Search", href: "/x-rated/search", icon: "⌕" },
  { label: "Enquire", href: "/x-rated/enquire", icon: "✉" },
];

export function XRatedBurgerMenu(): React.JSX.Element {
  const [open, setOpen] = React.useState(false);
  // Portal target. Set after mount so SSR stays deterministic (no
  // document access at render time); until mounted, the drawer
  // simply isn't rendered client-side (same as pre-open state).
  const [portalTarget, setPortalTarget] = React.useState<HTMLElement | null>(null);
  React.useEffect(() => {
    if (typeof document !== "undefined") setPortalTarget(document.body);
  }, []);

  // Close on Esc. Backdrop click-to-close is handled by the backdrop
  // element itself (not a document listener) so taps inside the
  // drawer never bubble up into a close.
  React.useEffect(() => {
    if (!open) return;
    function onKey(e: KeyboardEvent): void {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  // Body scroll lock while the drawer is open so the page behind
  // doesn't scroll on touchmove.
  React.useEffect(() => {
    if (typeof document === "undefined") return;
    const prev = document.body.style.overflow;
    if (open) document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);

  const wa = whatsappLink({ subject: "Catalogue enquiry" });
  const waEnabled = wa !== null && isConfigured(XRATED_WHATSAPP_NUMBER);

  return (
    <>
      <button
        type="button"
        aria-label={open ? "Close menu" : "Open menu"}
        aria-expanded={open}
        aria-controls="nex-xrated-drawer"
        data-nex-xrated-burger
        data-open={open ? "1" : "0"}
        onClick={() => setOpen((v) => !v)}
        style={{
          width: 36,
          height: 36,
          display: "inline-flex",
          flexDirection: "column",
          justifyContent: "center",
          alignItems: "center",
          gap: 4,
          background: open ? XRATED.accentSoft : "transparent",
          border: open ? `1px solid ${XRATED.accentDeep}` : "none",
          borderRadius: 10,
          cursor: "pointer",
          padding: 0,
          transition: "background 120ms ease",
        }}
      >
        <span
          style={{
            width: 18,
            height: 2,
            background: XRATED.inkPrimary,
            borderRadius: 1,
            transform: open ? "translateY(6px) rotate(45deg)" : "none",
            transition: "transform 150ms ease",
          }}
        />
        <span
          style={{
            width: 18,
            height: 2,
            background: XRATED.inkPrimary,
            borderRadius: 1,
            opacity: open ? 0 : 1,
            transition: "opacity 150ms ease",
          }}
        />
        <span
          style={{
            width: 18,
            height: 2,
            background: XRATED.inkPrimary,
            borderRadius: 1,
            transform: open ? "translateY(-6px) rotate(-45deg)" : "none",
            transition: "transform 150ms ease",
          }}
        />
      </button>

      {portalTarget
        ? createPortal(
            <DrawerLayer
              open={open}
              onClose={() => setOpen(false)}
              waEnabled={waEnabled}
              waHref={wa}
            />,
            portalTarget,
          )
        : null}
    </>
  );
}

/** The scrim + drawer panel pair · rendered into document.body via a
 *  portal so it escapes the sticky-header stacking context and sits
 *  above the bottom tab bar. */
function DrawerLayer({
  open,
  onClose,
  waEnabled,
  waHref,
}: {
  readonly open: boolean;
  readonly onClose: () => void;
  readonly waEnabled: boolean;
  readonly waHref: string | null;
}): React.JSX.Element {
  return (
    <>
      {/* Backdrop scrim — fades in behind the drawer, click closes. */}
      <div
        aria-hidden
        data-nex-xrated-drawer-scrim
        onClick={onClose}
        style={{
          position: "fixed",
          inset: 0,
          background: "rgba(0,0,0,0.42)",
          opacity: open ? 1 : 0,
          pointerEvents: open ? "auto" : "none",
          transition: "opacity 200ms ease",
          zIndex: 9000,
        }}
      />

      {/* Keyframes for the orange running-light strip on the drawer's
          left edge. Rendered once; React doesn't object. */}
      <style>{`
        @keyframes xratedDrawerEdgeRun {
          0%   { transform: translateY(-100%); }
          100% { transform: translateY(100%); }
        }
      `}</style>

      {/* Right-side drawer panel — translates in from off-screen. */}
      <aside
        id="nex-xrated-drawer"
        role="dialog"
        aria-modal="true"
        aria-label="Site menu"
        data-nex-xrated-drawer
        data-open={open ? "1" : "0"}
        style={{
          position: "fixed",
          top: 0,
          right: 0,
          bottom: 0,
          width: "min(82vw, 340px)",
          background: XRATED.bgPage,
          borderLeft: `1px solid ${XRATED.border}`,
          boxShadow: "-8px 0 24px rgba(0,0,0,0.18)",
          transform: open ? "translateX(0)" : "translateX(100%)",
          transition: "transform 240ms cubic-bezier(.2,.8,.2,1)",
          zIndex: 9100,
          display: "flex",
          flexDirection: "column",
          paddingTop: "calc(14px + env(safe-area-inset-top, 0px))",
          paddingBottom: "calc(14px + env(safe-area-inset-bottom, 0px))",
          overflow: "hidden",
        }}
      >
        {/* Running-light strip · a 3px-wide channel on the drawer's
            left edge containing a short vertical gradient band that
            animates top→bottom on loop. Only animates while the
            drawer is open (data-open guard keeps paint cheap when
            the drawer is hidden). */}
        <div
          aria-hidden
          data-nex-xrated-drawer-edge
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            bottom: 0,
            width: 3,
            overflow: "hidden",
            background: "rgba(255,122,26,0.18)",
            pointerEvents: "none",
          }}
        >
          <div
            style={{
              position: "absolute",
              left: 0,
              right: 0,
              height: "40%",
              background:
                "linear-gradient(to bottom, rgba(255,122,26,0) 0%, #FF7A1A 50%, rgba(255,122,26,0) 100%)",
              boxShadow: "0 0 10px 2px rgba(255,122,26,0.55)",
              animation: open
                ? "xratedDrawerEdgeRun 2.4s linear infinite"
                : "none",
            }}
          />
        </div>

        {/* Drawer header · X-Rated Belts wordmark at small scale,
            left-aligned. No close button here — close lives at the
            footer per owner directive 2026-12-05. */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "4px 18px 12px",
            borderBottom: `1px solid ${XRATED.border}`,
          }}
        >
          <img
            src={XRATED_LOGO_URL}
            alt={XRATED_BRAND_NAME}
            style={{
              display: "block",
              height: 28,
              width: "auto",
              maxWidth: "70%",
              objectFit: "contain",
            }}
          />
        </div>

        <nav
          aria-label="Primary"
          style={{
            flex: 1,
            overflowY: "auto",
            padding: "10px 10px 14px",
            display: "flex",
            flexDirection: "column",
            gap: 2,
          }}
        >
          {ITEMS.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              role="menuitem"
              onClick={onClose}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 12,
                padding: "12px 14px",
                borderRadius: 10,
                color: XRATED.inkPrimary,
                textDecoration: "none",
                fontSize: 15,
                fontWeight: 700,
              }}
            >
              <span
                aria-hidden
                style={{
                  fontSize: 18,
                  width: 24,
                  textAlign: "center",
                  color: XRATED.accentDeep,
                }}
              >
                {item.icon}
              </span>
              <span>{item.label}</span>
            </Link>
          ))}
        </nav>

        <div style={{ padding: "0 14px 4px" }}>
          {waEnabled ? (
            <a
              href={waHref ?? "#"}
              target="_blank"
              rel="noopener noreferrer"
              role="menuitem"
              onClick={onClose}
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: 10,
                padding: "12px 14px",
                borderRadius: 999,
                background: "#25D366",
                color: "#000000",
                textDecoration: "none",
                fontSize: 14,
                fontWeight: 900,
                letterSpacing: "0.03em",
                border: "1px solid #128C7E",
                boxShadow: "0 3px 8px rgba(18,140,126,0.25)",
              }}
            >
              <span aria-hidden style={{ fontSize: 16, lineHeight: 1 }}>💬</span>
              <span>Chat on WhatsApp</span>
            </a>
          ) : (
            <span
              role="menuitem"
              aria-disabled="true"
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: 10,
                padding: "12px 14px",
                borderRadius: 999,
                background: XRATED.bgSoft,
                color: XRATED.inkMuted,
                border: `1px dashed ${XRATED.border}`,
                fontSize: 13,
                fontWeight: 800,
                letterSpacing: "0.02em",
              }}
            >
              <span aria-hidden style={{ fontSize: 16, lineHeight: 1 }}>💬</span>
              <span>WhatsApp · pending</span>
            </span>
          )}

          {/* Owner directive 2026-12-05 · close button lives at the
              footer of the drawer, below the WhatsApp pill. Full-
              width cream pill with a dark outline so it reads as
              secondary to the WhatsApp primary CTA. */}
          <button
            type="button"
            aria-label="Close menu"
            onClick={onClose}
            style={{
              marginTop: 10,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: 8,
              width: "100%",
              padding: "11px 14px",
              borderRadius: 999,
              background: "transparent",
              color: XRATED.inkPrimary,
              border: `1px solid ${XRATED.borderStrong}`,
              cursor: "pointer",
              fontSize: 13,
              fontWeight: 800,
              letterSpacing: "0.04em",
              textTransform: "uppercase",
            }}
          >
            <span aria-hidden style={{ fontSize: 14, lineHeight: 1 }}>✕</span>
            <span>Close</span>
          </button>
        </div>
      </aside>
    </>
  );
}
