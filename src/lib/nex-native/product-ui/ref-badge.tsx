// src/lib/nex-native/product-ui/ref-badge.tsx
//
// Shared product-reference pill for product-image overlays.
// Collapses the three current render sites — storefront card, PDP
// hero image, PDP spec-sheet first row — onto one source of truth.
//
// Rule anchor: X-Rated Tool Belts · global product-page presentation
// rule sealed 2026-12-01 · §2 (every product must have a `ref`
// derived from its SKU and surfaced on the detail page).
//
// Data source: `nex_product.sku` column (migration 030, nullable,
// merchant SKU). The directive's "spec.ref" phrasing is honoured by
// SURFACING the SKU via the shared helper — never by writing a
// duplicate `spec.ref` key (which would create two sources of truth
// and drift).
//
// Formatter rule: trailing digits of the SKU → `#NNN` so the pill
// stays narrow on a mobile tile (e.g. "XRTB-019" → "#019"). SKUs
// without digits fall through to the raw SKU. A null SKU falls back
// to the last 3 hex digits of the product UUID so every card is
// still labelled. Returns `null` only for empty input.

import * as React from "react";

/**
 * Pure formatter · `(sku, id) → "#NNN" | null`. Kept as a pure
 * function so server loaders and plain-DOM renderers can share the
 * same rule as the React component without pulling React in.
 */
export function formatProductRefNumber(
  sku: string | null | undefined,
  id?: string | null,
): string | null {
  if (typeof sku === "string" && sku.length > 0) {
    const m = sku.match(/(\d+)\s*$/);
    if (m) return `#${m[1]}`;
    return `#${sku}`;
  }
  if (typeof id === "string" && id.length > 0) {
    const tail = id.replace(/[^0-9a-f]/gi, "").slice(-3);
    if (tail.length > 0) return `#${tail.toUpperCase()}`;
  }
  return null;
}

export interface ProductRefBadgeProps {
  readonly sku: string | null | undefined;
  readonly productId?: string | null;
  /** Inline style overrides for position only. Theme (colour, font,
   *  padding) is owned by the component. */
  readonly positionStyle?: Pick<
    React.CSSProperties,
    "top" | "right" | "bottom" | "left" | "position" | "zIndex"
  >;
  /** Data attribute passed through so caller tests can scope to a
   *  specific render site (e.g. hero vs card). */
  readonly testHook?: string;
}

/**
 * Shared yellow REF pill. Renders nothing when the SKU and product
 * id both fail to produce a label.
 */
export function ProductRefBadge({
  sku,
  productId,
  positionStyle,
  testHook,
}: ProductRefBadgeProps): React.JSX.Element | null {
  const ref = formatProductRefNumber(sku, productId);
  if (!ref) return null;
  return (
    <span
      aria-label={`Reference ${ref}`}
      data-nex-product-ref-badge
      data-nex-product-ref-test-hook={testHook}
      style={{
        position: positionStyle?.position ?? "absolute",
        top: positionStyle?.top,
        right: positionStyle?.right,
        bottom: positionStyle?.bottom,
        left: positionStyle?.left,
        zIndex: positionStyle?.zIndex,
        padding: "2px 8px",
        borderRadius: 999,
        fontSize: 10,
        fontWeight: 800,
        letterSpacing: "0.04em",
        color: "#1A1200",
        background: "#FFD500",
        boxShadow: "0 2px 6px rgba(0,0,0,0.25)",
        lineHeight: 1.4,
        pointerEvents: "none",
      }}
    >
      {ref}
    </span>
  );
}
