// src/lib/nex-native/x-rated-public/palette.ts
//
// Owner directive 2026-12-05 · colour tokens for the /x-rated public
// catalogue. Cream + burnt-orange palette as per the eight-screen
// design reference. Centralised here so every page + component on
// the public catalogue resolves the same hex values and future tweaks
// land in one place.

export const XRATED = {
  // Background surfaces
  bgPage: "#F5EDE0",         // Warm cream · body background
  bgCard: "#FFFFFF",         // Product + category card bodies
  bgSoft: "#FAF3E6",         // Soft cream · section dividers, chips
  bgTile: "#F0E4D0",         // Category tile background (slightly deeper cream)

  // Ink (text) hierarchy
  inkPrimary: "#2E241A",     // Dark readable text · body copy + headings
  inkBody: "#4A3B2A",         // Body copy variation
  inkDim: "#8B7556",          // Supporting text · subtitles, metadata
  inkMuted: "#A9957A",        // Placeholder text

  // Primary accents
  accent: "#D97A3F",          // Burnt-orange CTA + logo accents
  accentDeep: "#B9612A",      // Pressed / hover state
  accentSoft: "#F6DEC9",      // Soft orange background for ghost CTAs
  accentInk: "#FFFFFF",       // Text on accent buttons

  // Borders + hairlines
  border: "#E4D5BE",          // Soft beige hairline
  borderStrong: "#C9B493",    // Stronger beige for pressed cards
  shadow: "0 4px 16px rgba(165,120,60,0.12)",
  shadowLift: "0 8px 24px rgba(165,120,60,0.18)",

  // WhatsApp
  whatsapp: "#25D366",
  whatsappDeep: "#128C7E",
  whatsappInk: "#FFFFFF",

  // Status chip tones (admin surfaces mirror customer tones where
  // they bleed into the public page; customer pages do NOT expose
  // draft / inactive rows)
  liveBg: "#E8F3E6",
  liveFg: "#2F6C2F",
} as const;

export type XRatedPaletteKey = keyof typeof XRATED;
