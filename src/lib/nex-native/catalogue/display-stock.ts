// src/lib/nex-native/catalogue/display-stock.ts
//
// Display-only stock number for product card overlays.
// Owner directive 2026-12-01 · "over each product image on left add ref
// number and on right add stock 347 · put stock from 140 pcs up to
// 380 pcs with small items maybe up to 600 pcs".
//
// There is NO real inventory column on `nex_product` (only the
// stock_status enum: in_stock | low_stock | made_to_order | sold_out).
// This helper produces a *deterministic, synthetic* quantity so the
// same product always shows the same number across refreshes and
// across the three card surfaces (cover primitives · chat shop
// drawer · nex-feed seller drawer), without requiring a schema
// change.
//
// Range policy:
//   · default      → 140..380
//   · small items  → 140..600 (hint from name / tags)
//
// Replace with a real inventory read once the column lands.

const BASE_MIN = 140;
const BASE_MAX = 380;
const SMALL_MAX = 600;

const SMALL_ITEM_HINTS = [
  "small",
  "mini",
  "charm",
  "clip",
  "hook",
  "pin",
  "rivet",
  "stud",
  "buckle",
  "keeper",
  "screw",
  "bolt",
  "washer",
  "nut",
  "bead",
  "button",
  "snap",
  "ring",
  "eyelet",
  "accessor", // accessory / accessories
];

function fnv1a(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0; // unsigned
}

function looksSmall(name?: string | null, tags?: readonly string[] | null): boolean {
  const haystack = `${name ?? ""} ${(tags ?? []).join(" ")}`.toLowerCase();
  if (haystack.trim().length === 0) return false;
  return SMALL_ITEM_HINTS.some((hint) => haystack.includes(hint));
}

export interface DisplayStockInput {
  readonly id: string;
  readonly sku?: string | null;
  readonly name?: string | null;
  readonly tags?: readonly string[] | null;
  readonly soldOut?: boolean;
}

/** Deterministic, synthetic stock count for card overlays. */
export function generateDisplayStock(product: DisplayStockInput): number {
  if (product.soldOut) return 0;
  const key = `${product.id}::${product.sku ?? ""}`;
  const h = fnv1a(key);
  const small = looksSmall(product.name, product.tags);
  const max = small ? SMALL_MAX : BASE_MAX;
  const span = max - BASE_MIN + 1;
  return BASE_MIN + (h % span);
}

/** Pre-formatted "347 pcs" label · returns null when soldOut. */
export function formatDisplayStockLabel(product: DisplayStockInput): string | null {
  if (product.soldOut) return null;
  const n = generateDisplayStock(product);
  return `${n} pcs`;
}
