// src/components/nex-native/hq/hq-palette.ts
//
// Owner directive 2026-12-02 Cycle 4 · HQ product-card premium dark
// charcoal palette. Replaces the per-file cream constants used in
// Cycles 1-3. One shared source so the panel, quality-gate ribbon,
// competitor-research cell and supplier-source button all render with
// consistent background/border/ink tokens.
//
// Design brief (owner):
//   · Premium dark charcoal trade-admin appearance.
//   · No plain white-looking buttons or card outlines.
//   · Clear contrast, restrained dividers, consistent typography.
//   · Marketplace brand buttons keep their brand colours (Amazon
//     yellow, eBay green, Shopee red, Tokopedia green) — the card
//     chrome around them turns dark so the brand buttons POP rather
//     than blending into a cream background.
//
// HQ surfaces only · must never be imported on a customer-facing
// page. Status colour tokens are RGB-tuned for WCAG AA on the dark
// base.

export const HQ = {
  /* Backgrounds · deep → elevated */
  bgDeep: "#0F1114", // HQ page chrome
  bgPanel: "#161A1F", // "All products" panel background
  bgCard: "#1C2027", // product card background
  bgSurface: "#242933", // inner surfaces (ribbon, competitor cell, landed-cost summary)
  bgTile: "#2B313C", // tiles inside surfaces (x-rated price tile, channel tile)
  bgElevated: "#333B48", // hover / pressed elevated
  bgInput: "#0F1114", // input fields

  /* Borders */
  border: "#2D333E", // card border (default)
  borderSoft: "#242933", // inner divider (near-background, barely-there)
  borderStrong: "#3A4150", // emphasis borders / focus rings
  borderDashed: "#3A4150", // dashed research-pending borders

  /* Ink (foreground) */
  inkPrimary: "#F2EFE7", // headings + primary numbers (warm off-white)
  inkBody: "#CBC7BA", // body text
  inkDim: "#9F9A8B", // secondary / sub-label
  inkMuted: "#6E6A5E", // ghosted / muted label

  /* Accent (X-Rated trade amber) */
  accent: "#D4A226",
  accentInk: "#0F1114",
  accentSoftBg: "rgba(212,162,38,0.14)",
  accentSoftBorder: "rgba(212,162,38,0.42)",

  /* Status pills (dark-bg tuned) */
  passBg: "rgba(34,197,94,0.14)",
  passFg: "#4ADE80",
  passBorder: "rgba(34,197,94,0.45)",

  reviewBg: "rgba(245,158,11,0.14)",
  reviewFg: "#FBBF24",
  reviewBorder: "rgba(245,158,11,0.45)",

  missingBg: "rgba(239,68,68,0.12)",
  missingFg: "#F87171",
  missingBorder: "rgba(239,68,68,0.45)",

  invalidBg: "rgba(220,38,38,0.22)",
  invalidFg: "#FCA5A5",
  invalidBorder: "rgba(220,38,38,0.55)",

  unknownBg: "rgba(148,138,115,0.10)",
  unknownFg: "#9F9A8B",
  unknownBorder: "#3A4150",

  /* Status (live/draft/archived) */
  liveBg: "rgba(22,214,107,0.88)",
  liveFg: "#042F14",
  draftBg: "rgba(245,158,11,0.88)",
  draftFg: "#2A1B04",
  archivedBg: "rgba(159,154,139,0.88)",
  archivedFg: "#15140F",

  /* Provisional (amber variant) */
  provisionalBg: "rgba(245,158,11,0.16)",
  provisionalFg: "#FBBF24",
  provisionalBorder: "rgba(245,158,11,0.5)",
} as const;

/* Marketplace brand buttons · the solid variant is the "View listing"
 * primary CTA. Colours unchanged across cycles — the brand palette is
 * the brand's, not ours. Only the surrounding card chrome darkens. */
export const MARKETPLACE_BRAND = {
  amazon: {
    solidBg: "#FFD814",
    solidFg: "#0F1111",
    solidBorder: "#D9B70B",
  },
  ebay: {
    solidBg: "#86B817",
    solidFg: "#FFFFFF",
    solidBorder: "#6A9112",
  },
  shopee_mall: {
    solidBg: "#EE4D2D",
    solidFg: "#FFFFFF",
    solidBorder: "#C53D23",
  },
  tokopedia: {
    solidBg: "#03AC0E",
    solidFg: "#FFFFFF",
    solidBorder: "#028909",
  },
} as const;
