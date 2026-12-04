// src/lib/nex-native/x-rated-public/category-display-overrides.ts
//
// Owner directive 2026-12-05 · the public X-Rated catalogue shows a
// fixed eight-category rail in this exact order:
//
//   1. Tool Belts
//   2. Tool Lanyards
//   3. Lifting Bags
//   4. Tool Bags
//   5. Tools          (not yet seeded in the DB · placeholder tile)
//   6. Work Wear      (not yet seeded in the DB · placeholder tile)
//   7. Communication  (not yet seeded in the DB · placeholder tile)
//   8. Add Ons        (not yet seeded in the DB · placeholder tile)
//
// Four of those map to existing nex_product_section rows whose DB
// `name` differs from the owner-sealed public label; the mapping is
// kept here so the HQ record keeps its historical name while the
// public catalogue renders the new wording. Pure display override,
// no DB write (sandbox rotation gate still in force).
//
// Pattern mirrors `src/lib/nex-native/catalogue/product-family-
// overrides.ts` — code-side label overrides that resolve at read
// time inside `catalogue-data.ts`.

/** Map from the current DB `nex_product_section.name` (case-
 *  insensitive, trimmed) to the owner-sealed public display name.
 *  Entries whose source name does not appear in the live catalogue
 *  are harmless — they will never match and so never fire. */
const RAW_SECTION_NAME_OVERRIDES: ReadonlyArray<readonly [string, string]> = [
  ["Scaffolders Rig Belts", "Tool Belts"],
  ["Tool Safety Lanyards", "Tool Lanyards"],
  // "Lifting Bags" already matches — no override needed but we list
  // it so the full set of expected source names is visible here.
  ["Lifting Bags", "Lifting Bags"],
  ["Tool Rig Bag", "Tool Bags"],
];

/** Normalised lookup: lowercase + trimmed key → display name. */
const SECTION_NAME_OVERRIDES: ReadonlyMap<string, string> = new Map(
  RAW_SECTION_NAME_OVERRIDES.map(([k, v]) => [k.trim().toLowerCase(), v]),
);

/** Resolve the public display name for a section. Falls back to the
 *  original DB name when no override is registered. */
export function resolveSectionDisplayName(dbName: string): string {
  const key = (dbName ?? "").trim().toLowerCase();
  return SECTION_NAME_OVERRIDES.get(key) ?? dbName;
}

/** Placeholder category tile shown on the home page for categories
 *  the owner has sealed into the rail but which do not yet have a
 *  nex_product_section row. These tiles render a "Coming soon" strip
 *  and are not clickable. */
export interface XRatedPlaceholderCategory {
  readonly name: string;
  readonly reason: string;
}

/** The owner-sealed eight-tile order for the home page. Each entry
 *  is either the owner-sealed public NAME of an existing section (we
 *  match sections whose resolved display name equals this string) or
 *  a placeholder record. Order matters — tiles render in this order. */
export const XRATED_HOME_CATEGORY_RAIL: ReadonlyArray<
  { readonly kind: "section"; readonly displayName: string }
  | { readonly kind: "placeholder"; readonly placeholder: XRatedPlaceholderCategory }
> = [
  { kind: "section", displayName: "Tool Belts" },
  { kind: "section", displayName: "Tool Lanyards" },
  { kind: "section", displayName: "Lifting Bags" },
  { kind: "section", displayName: "Tool Bags" },
  {
    kind: "placeholder",
    placeholder: {
      name: "Tools",
      reason: "Coming soon — section pending in HQ.",
    },
  },
  {
    kind: "placeholder",
    placeholder: {
      name: "Work Wear",
      reason: "Coming soon — section pending in HQ.",
    },
  },
  {
    kind: "placeholder",
    placeholder: {
      name: "Communication",
      reason: "Coming soon — section pending in HQ.",
    },
  },
  {
    kind: "placeholder",
    placeholder: {
      name: "Add Ons",
      reason: "Coming soon — section pending in HQ.",
    },
  },
];
