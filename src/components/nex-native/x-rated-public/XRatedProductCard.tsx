// src/components/nex-native/x-rated-public/XRatedProductCard.tsx
//
// Owner directive 2026-12-05 · product tile matching the mock-up.
// White card body, cream page background, burnt-orange "View Details"
// CTA. Rendered in a 2-column grid on category pages and in a
// responsive grid on the home page "Featured products" rail.

import Link from "next/link";
import * as React from "react";
import { XRATED } from "@/lib/nex-native/x-rated-public/palette";
import type { NexProductRow } from "@/lib/nex-native/types";
import { XRatedImage } from "./XRatedImage";

export interface XRatedProductCardProps {
  readonly product: NexProductRow;
  /** When "ghost" the button paints as a white outline (second tile
   *  in each row on the mock-up). When "primary" (default) the button
   *  paints burnt-orange filled. */
  readonly ctaTone?: "primary" | "ghost";
  /** Compact card for the home page rail (smaller typography). */
  readonly compact?: boolean;
}

function formatPrice(product: NexProductRow): string {
  if (typeof product.price_pence !== "number" || !product.currency) return "—";
  try {
    return new Intl.NumberFormat("en-GB", {
      style: "currency",
      currency: product.currency,
      minimumFractionDigits: 2,
    }).format(product.price_pence / 100);
  } catch {
    return `${(product.price_pence / 100).toFixed(2)} ${product.currency}`;
  }
}

export function XRatedProductCard({
  product,
  ctaTone = "primary",
  compact = false,
}: XRatedProductCardProps): React.JSX.Element {
  const href = `/x-rated/product/${product.id}`;
  const name = product.name ?? "Untitled product";

  if (compact) {
    // Owner directive 2026-12-05 · home-page featured-product card is
    // image + vivid-orange strip with product name only. No price,
    // no "View Details" CTA, no card shadow / border / duplicate
    // label. The whole tile is one clickable Link.
    void ctaTone;
    return (
      <Link
        href={href}
        data-nex-xrated-product-card
        data-product-id={product.id}
        data-compact="1"
        aria-label={name}
        style={{
          textDecoration: "none",
          color: "#000000",
          display: "flex",
          flexDirection: "column",
          borderRadius: 14,
          overflow: "hidden",
          background: "transparent",
        }}
      >
        <XRatedImage
          src={product.image_url}
          alt=""
          ratio="1 / 1"
          placeholderLabel="Product photo"
          radius={0}
          decorative
        />
        <div
          data-nex-xrated-product-strip
          style={{
            background: "#FF7A1A",
            padding: "10px 12px",
            textAlign: "center",
          }}
        >
          <span
            data-nex-xrated-product-name
            style={{
              display: "block",
              color: "#000000",
              fontWeight: 900,
              fontSize: 12.5,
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
      </Link>
    );
  }

  // Full-detail card · used on category and search pages.
  // Owner directive 2026-12-05 · every View Details button paints the
  // same vivid orange (#FF7A1A · matches hero CTA + name strips) with
  // identical size + shape · no primary/ghost alternation.
  void ctaTone;
  const price = formatPrice(product);
  return (
    <article
      data-nex-xrated-product-card
      data-product-id={product.id}
      style={{
        background: XRATED.bgCard,
        border: `1px solid ${XRATED.border}`,
        borderRadius: 14,
        boxShadow: XRATED.shadow,
        overflow: "hidden",
        display: "flex",
        flexDirection: "column",
      }}
    >
      <Link
        href={href}
        aria-label={`${product.name ?? "Product"} · View details`}
        style={{ textDecoration: "none", color: "inherit" }}
      >
        <XRatedImage
          src={product.image_url}
          alt={product.name ?? "Product image"}
          ratio="1 / 1"
          placeholderLabel="Product photo"
          radius={0}
        />
      </Link>
      <div
        style={{
          padding: "12px 14px 14px",
          display: "flex",
          flexDirection: "column",
          gap: 8,
          flex: 1,
        }}
      >
        <Link
          href={href}
          data-nex-xrated-product-name
          style={{
            textDecoration: "none",
            color: XRATED.inkPrimary,
            fontWeight: 700,
            fontSize: 13.5,
            lineHeight: 1.3,
            display: "-webkit-box",
            WebkitLineClamp: 2,
            WebkitBoxOrient: "vertical",
            overflow: "hidden",
          }}
        >
          {name}
        </Link>
        <span
          data-nex-xrated-product-price
          style={{
            color: XRATED.accent,
            fontWeight: 900,
            fontSize: 16,
            letterSpacing: "0.01em",
          }}
        >
          {price}
        </span>
        <Link
          href={href}
          data-nex-xrated-product-view
          style={{
            marginTop: 2,
            display: "block",
            width: "100%",
            boxSizing: "border-box",
            textAlign: "center",
            textDecoration: "none",
            padding: "9px 12px",
            borderRadius: 999,
            fontSize: 12,
            fontWeight: 800,
            letterSpacing: "0.04em",
            textTransform: "uppercase",
            background: "#FF7A1A",
            color: "#000000",
            border: "1px solid #CC5200",
          }}
        >
          View Details
        </Link>
      </div>
    </article>
  );
}

/** 2-column mobile grid of product cards. Caller chooses the list. */
export function XRatedProductGrid({
  products,
  compact = false,
}: {
  readonly products: ReadonlyArray<NexProductRow>;
  readonly compact?: boolean;
}): React.JSX.Element {
  if (products.length === 0) {
    return (
      <div
        data-nex-xrated-empty
        style={{
          padding: "28px 18px",
          borderRadius: 14,
          background: XRATED.bgSoft,
          border: `1px dashed ${XRATED.border}`,
          color: XRATED.inkDim,
          textAlign: "center",
          fontSize: 13,
          lineHeight: 1.5,
        }}
      >
        No products here yet. Add live products in HQ to populate this section.
      </div>
    );
  }
  return (
    <div
      data-nex-xrated-product-grid
      style={{
        display: "grid",
        gridTemplateColumns: "repeat(auto-fill, minmax(150px, 1fr))",
        gap: 12,
      }}
    >
      {products.map((p) => (
        <XRatedProductCard
          key={p.id}
          product={p}
          compact={compact}
        />
      ))}
    </div>
  );
}
