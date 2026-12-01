// src/lib/nex-native/product-ui/stock-badge.tsx
//
// Shared stock-status pill for product-image overlays. Replaces the
// hardcoded hero "✓ In Stock" badge in `_product-page-client.tsx`
// which ignored `low_stock` and `made_to_order` (both rendered as
// "In Stock") and rendered nothing for `sold_out` instead of a
// clear "Sold Out" label.
//
// Rule anchor: X-Rated Tool Belts · global product-page presentation
// rule sealed 2026-12-01 · §2 (stock_status must reflect actual
// product availability, display correctly where unavailable, never
// hardcode "In Stock").
//
// Data source: `nex_product.stock_status` column (nullable, 4
// possible values · see migration 023). NEVER introduce a
// `spec.stock_status` key · the column IS the source of truth.
//
//   stock_status       → visible, label             · colour theme
//   ────────────────────────────────────────────────────────────────
//   "in_stock"         → "✓ In Stock"                · green
//   "low_stock"        → "⚠ Low Stock"               · amber
//   "made_to_order"    → "⏱ Made to Order"           · blue
//   "sold_out"         → "✕ Sold Out"                · slate (muted)
//   null / undefined   → hidden (stock state unknown — don't lie)
//
// Visual: the badge inherits `absolute` positioning from its render
// site · all callers wrap it in a positioned ancestor and set `top`
// / `right` themselves (so the existing 38px drop below the frame
// top from the sealed 2026-12-01 thirteenth-pass remains honoured).

import * as React from "react";
import type { NexProductStockStatus } from "@/lib/nex-native/types";

export interface StockBadgePresentation {
  readonly text: string;
  readonly ariaLabel: string;
  readonly color: string;
  readonly background: string;
  readonly glyph: string;
}

/**
 * Pure helper — resolve a `stock_status` value into the colours +
 * text the shared badge renders. Exposed so callers that do NOT use
 * the React component (e.g. an SSR string, a plain-DOM shop card)
 * can still render the correct label with the correct colour.
 * Returns null when the status is unknown (null/undefined) — callers
 * must NOT fall back to an "In Stock" default.
 */
export function resolveStockBadge(
  status: NexProductStockStatus | null | undefined,
): StockBadgePresentation | null {
  switch (status) {
    case "in_stock":
      return {
        text: "In Stock",
        ariaLabel: "In stock",
        color: "#FFFFFF",
        background: "#1E8E3E",
        glyph: "✓",
      };
    case "low_stock":
      return {
        text: "Low Stock",
        ariaLabel: "Low stock",
        color: "#1A1200",
        background: "#F5A524",
        glyph: "⚠",
      };
    case "made_to_order":
      return {
        text: "Made to Order",
        ariaLabel: "Made to order",
        color: "#FFFFFF",
        background: "#2563EB",
        glyph: "⏱",
      };
    case "sold_out":
      return {
        text: "Sold Out",
        ariaLabel: "Sold out",
        color: "#FFFFFF",
        background: "#64748B",
        glyph: "✕",
      };
    default:
      return null;
  }
}

export interface ProductStockBadgeProps {
  readonly status: NexProductStockStatus | null | undefined;
  /** Inline style overrides for position (top/right/left/bottom etc).
   *  Visual theme (colour + text + glyph) is owned by the component
   *  and must not be overridden from the caller. */
  readonly positionStyle?: Pick<
    React.CSSProperties,
    "top" | "right" | "bottom" | "left" | "position" | "zIndex"
  >;
  /** Data attributes passed through so caller tests can scope to a
   *  specific render site (e.g. hero vs card). */
  readonly testHook?: string;
}

/**
 * Shared stock pill. Hidden when `status` is null / undefined / any
 * unknown value — the component never invents an "In Stock" default.
 */
export function ProductStockBadge({
  status,
  positionStyle,
  testHook,
}: ProductStockBadgeProps): React.JSX.Element | null {
  const badge = resolveStockBadge(status);
  if (!badge) return null;
  return (
    <span
      aria-label={badge.ariaLabel}
      data-nex-product-stock-badge
      data-nex-product-stock-status={status ?? ""}
      data-nex-product-stock-test-hook={testHook}
      style={{
        position: positionStyle?.position ?? "absolute",
        top: positionStyle?.top,
        right: positionStyle?.right,
        bottom: positionStyle?.bottom,
        left: positionStyle?.left,
        zIndex: positionStyle?.zIndex,
        display: "inline-flex",
        alignItems: "center",
        gap: 4,
        padding: "2px 8px",
        borderRadius: 999,
        fontSize: 10,
        fontWeight: 800,
        letterSpacing: "0.04em",
        color: badge.color,
        background: badge.background,
        boxShadow: "0 2px 6px rgba(0,0,0,0.25)",
        lineHeight: 1.4,
        pointerEvents: "none",
      }}
    >
      <span aria-hidden>{badge.glyph}</span>
      {badge.text}
    </span>
  );
}
