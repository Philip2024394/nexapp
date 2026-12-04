// src/components/nex-native/x-rated-public/XRatedCategoryTile.tsx
//
// Owner directive 2026-12-05 · the category list on screen 2 of the
// mock-up is a vertical column of large tiles, each with a cover
// image on the left and the category name + chevron on the right.
// The same primitive doubles as the home page 2-tile "Our Product
// Categories" row (compact variant).

import Link from "next/link";
import * as React from "react";
import { XRATED } from "@/lib/nex-native/x-rated-public/palette";
import { XRatedImage } from "./XRatedImage";

export interface XRatedCategoryTileProps {
  readonly name: string;
  readonly href: string;
  readonly coverImageUrl: string | null;
  readonly productCount?: number;
  /** When true the tile paints in the compact "2-up" grid used on
   *  the home page; otherwise in the full-width list style. */
  readonly compact?: boolean;
}

export function XRatedCategoryTile({
  name,
  href,
  coverImageUrl,
  productCount,
  compact = false,
}: XRatedCategoryTileProps): React.JSX.Element {
  if (compact) {
    // Owner directive 2026-12-05 · home-page category tile is image +
    // vivid-orange strip with product name only. No card shadow /
    // border / product count / duplicate label.
    return (
      <Link
        href={href}
        data-nex-xrated-category-tile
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
          src={coverImageUrl}
          alt=""
          ratio="4 / 3"
          placeholderLabel="Category cover"
          radius={0}
          decorative
        />
        <div
          data-nex-xrated-category-strip
          style={{
            background: "#FF7A1A",
            padding: "10px 12px",
            textAlign: "center",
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
      </Link>
    );
  }
  return (
    <Link
      href={href}
      data-nex-xrated-category-tile
      style={{
        textDecoration: "none",
        color: XRATED.inkPrimary,
        display: "grid",
        gridTemplateColumns: "100px 1fr auto",
        alignItems: "center",
        gap: 14,
        padding: 10,
        background: XRATED.bgCard,
        border: `1px solid ${XRATED.border}`,
        borderRadius: 14,
        boxShadow: XRATED.shadow,
      }}
    >
      <div style={{ width: 100 }}>
        <XRatedImage
          src={coverImageUrl}
          alt={name}
          ratio="1 / 1"
          placeholderLabel="Category"
          radius={10}
        />
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 2, minWidth: 0 }}>
        <span style={{ fontWeight: 800, fontSize: 15, letterSpacing: "0.01em" }}>{name}</span>
        {typeof productCount === "number" ? (
          <span style={{ fontSize: 12, color: XRATED.inkDim }}>
            {productCount} product{productCount === 1 ? "" : "s"}
          </span>
        ) : null}
      </div>
      <span
        aria-hidden
        style={{
          width: 32,
          height: 32,
          borderRadius: 999,
          background: XRATED.accentSoft,
          color: XRATED.accentDeep,
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          fontSize: 18,
          fontWeight: 900,
        }}
      >
        ›
      </span>
    </Link>
  );
}
