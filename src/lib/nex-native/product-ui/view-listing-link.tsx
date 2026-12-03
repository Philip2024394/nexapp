// src/lib/nex-native/product-ui/view-listing-link.tsx
//
// Owner-sealed 2026-12-02 · X-Rated 10-product pilot Step 3.
// Shared status-aware "View Listing" link used anywhere a merchant or
// HQ administrator needs to open the real customer-facing product
// page via its exact DB productId.
//
// Doctrine (owner's wording 2026-12-02)
//   · "Live products: provide a working link to the exact customer-
//     facing product URL."
//   · "Draft products: do not pretend a public listing is available.
//     Provide the existing admin preview/edit route where appropriate."
//   · "Archived or unavailable products: show their status clearly."
//   · "Preserve the original supplier URL separately in the internal
//     research/admin record. Do not confuse it with our customer-
//     facing product URL."
//
// What this component renders
//   · Status `live`     → <a href="/nex-native/product/{id}"> labelled
//                         "View listing" · target _blank · opens the
//                         exact customer-facing page.
//   · Status `draft`    → same URL (RLS allows owner + HQ reads; the
//                         product page itself is responsible for
//                         handling draft presentation). Label clearly
//                         marks "View draft".
//   · Status `archived` → Edit route link labelled "View archived"
//                         with a strike-through visual cue. Public
//                         product URL is NOT linked (archived products
//                         should not resurface via a casual click).
//
// What this component does NOT render
//   · The original supplier URL. That lives in the internal research
//     record / evidence file and must never flow through the same
//     affordance as the customer-facing listing link. If supplier URL
//     needs to be surfaced in HQ, it is a separate control labelled
//     "Supplier source · admin only" placed in a different visual
//     region of the row.
//
// Reusable: this component takes productId + status + optional size
// knob · it never hardcodes any of the pilot's 10 UUIDs.

"use client";

import * as React from "react";
import Link from "next/link";

export type ProductListingLinkStatus = "draft" | "live" | "archived";

export interface ProductListingLinkProps {
  readonly productId: string;
  readonly status: ProductListingLinkStatus;
  readonly compact?: boolean;
  readonly dataAttr?: string;
}

const PALETTE = {
  liveBg: "rgba(0,175,255,0.10)",
  liveFg: "#00AFFF",
  liveBorder: "rgba(0,175,255,0.35)",
  draftBg: "rgba(245,158,11,0.10)",
  draftFg: "#F59E0B",
  draftBorder: "rgba(245,158,11,0.35)",
  archivedBg: "rgba(125,155,192,0.08)",
  archivedFg: "#8BA9D1",
  archivedBorder: "rgba(139,169,209,0.24)",
};

function resolvePresentation(
  status: ProductListingLinkStatus,
): { readonly label: string; readonly href: (id: string) => string; readonly fg: string; readonly bg: string; readonly border: string; readonly strike: boolean; readonly rel: string | undefined } {
  switch (status) {
    case "live":
      return {
        label: "View listing",
        href: (id) => `/nex-native/product/${encodeURIComponent(id)}`,
        fg: PALETTE.liveFg,
        bg: PALETTE.liveBg,
        border: PALETTE.liveBorder,
        strike: false,
        rel: "noreferrer",
      };
    case "draft":
      return {
        label: "View draft",
        href: (id) => `/nex-native/product/${encodeURIComponent(id)}`,
        fg: PALETTE.draftFg,
        bg: PALETTE.draftBg,
        border: PALETTE.draftBorder,
        strike: false,
        rel: "noreferrer",
      };
    case "archived":
    default:
      // Archived products must not resurface via a casual click on a
      // public URL. Route to the admin edit page so the administrator
      // can inspect / restore if appropriate.
      return {
        label: "View archived",
        href: (id) => `/nex-native/manage/products/${encodeURIComponent(id)}/edit`,
        fg: PALETTE.archivedFg,
        bg: PALETTE.archivedBg,
        border: PALETTE.archivedBorder,
        strike: true,
        rel: undefined,
      };
  }
}

export function ProductListingLink(
  { productId, status, compact = false, dataAttr }: ProductListingLinkProps,
): React.JSX.Element {
  const pres = resolvePresentation(status);
  const href = pres.href(productId);

  const style: React.CSSProperties = {
    display: "inline-flex",
    alignItems: "center",
    gap: 4,
    padding: compact ? "4px 8px" : "6px 10px",
    borderRadius: 999,
    border: `1px solid ${pres.border}`,
    background: pres.bg,
    color: pres.fg,
    fontSize: compact ? 11 : 12,
    fontWeight: 600,
    letterSpacing: 0.15,
    textDecoration: pres.strike ? "line-through" : "none",
    lineHeight: 1.2,
    whiteSpace: "nowrap",
  };

  // Live + draft link to the public route in a new tab so the admin
  // keeps their place in HQ / merchant library. Archived stays in
  // the SPA (edit route) so it uses next/link for client nav.
  if (status === "archived") {
    return (
      <Link href={href} style={style} data-nex-view-listing-status={status} data-attr={dataAttr}>
        <span aria-hidden="true">⌫</span>
        {pres.label}
      </Link>
    );
  }

  return (
    <a
      href={href}
      target="_blank"
      rel={pres.rel}
      style={style}
      data-nex-view-listing-status={status}
      data-attr={dataAttr}
    >
      <span aria-hidden="true">↗</span>
      {pres.label}
    </a>
  );
}
