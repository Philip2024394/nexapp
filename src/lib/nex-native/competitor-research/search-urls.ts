// src/lib/nex-native/competitor-research/search-urls.ts
//
// Build competitor-search URLs that open eBay UK and Amazon UK results
// scoped to a specific product. The query is composed from:
//   · the product name (primary signal)
//   · a short, curated subset of spec attributes that help disambiguate
//     the item (size, material, pocket/holder count, brand).
//
// Explicitly NOT consulted:
//   · supplier URL (that's internal research data, not a customer-
//     facing identity)
//   · admin-only `__`-prefixed spec keys
//   · SKU (X-Rated internal · would confuse the match)
//
// Pure module · no I/O · safe in every runtime.

const EBAY_UK_SEARCH = "https://www.ebay.co.uk/sch/i.html";
const AMAZON_UK_SEARCH = "https://www.amazon.co.uk/s";
// 2026-12-02 rulebook Part 9 · four-marketplace admin buttons.
// Shopee Mall has a dedicated "mall" filter on the Indonesian catalogue
// search; we scope to the Mall storefront explicitly so admins land on
// Mall sellers only — matching the rulebook's "Shopee Mall priority"
// sourcing rule.
const SHOPEE_MALL_ID_SEARCH = "https://shopee.co.id/mall/search";
const TOKOPEDIA_SEARCH = "https://www.tokopedia.com/search";

/** Spec attribute keys consulted to enrich the search query. Order
 *  matters — earliest keys contribute first; total query capped at
 *  ~180 chars so we don't trigger either engine's long-query cutoff. */
const RELEVANT_SPEC_KEYS: readonly string[] = [
  "size",
  "material",
  "pockets",
  "pocket_count",
  "holders",
  "holder_count",
  "brand",
  "configuration",
  "variant",
  "accessories_included",
];

const MAX_QUERY_LEN = 180;

function cleanToken(raw: unknown): string | null {
  if (raw === null || raw === undefined) return null;
  const s = typeof raw === "string" ? raw : typeof raw === "number" ? String(raw) : null;
  if (s === null) return null;
  // Strip control chars + collapse whitespace. Keep punctuation (sizes
  // like "48mm", "1/2 inch").
  const cleaned = s
    .replace(/[\u0000-\u001F]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (cleaned.length === 0) return null;
  return cleaned;
}

/** Build the raw query string from name + spec. Exported for tests. */
export function buildCompetitorSearchQuery(
  product: {
    readonly name: string | null;
    readonly spec: Record<string, unknown> | null | undefined;
  },
): string {
  const parts: string[] = [];
  const name = cleanToken(product.name);
  if (name !== null) parts.push(name);

  const spec = product.spec;
  if (spec !== null && spec !== undefined && typeof spec === "object") {
    for (const key of RELEVANT_SPEC_KEYS) {
      // Skip admin-only subkeys ("__pilot", "__wholesale",
      // "__competitor_research") in case a caller passes a raw spec.
      if (key.startsWith("__")) continue;
      const v = (spec as Record<string, unknown>)[key];
      const token = cleanToken(v);
      if (token !== null && !parts.join(" ").toLowerCase().includes(token.toLowerCase())) {
        parts.push(token);
      }
    }
  }

  let query = parts.join(" ").trim();
  if (query.length > MAX_QUERY_LEN) {
    query = query.slice(0, MAX_QUERY_LEN).replace(/\s+\S*$/, "");
  }
  return query;
}

export function ebaySearchUrl(
  product: Parameters<typeof buildCompetitorSearchQuery>[0],
): string {
  const query = buildCompetitorSearchQuery(product);
  const params = new URLSearchParams({ _nkw: query });
  return `${EBAY_UK_SEARCH}?${params.toString()}`;
}

export function amazonSearchUrl(
  product: Parameters<typeof buildCompetitorSearchQuery>[0],
): string {
  const query = buildCompetitorSearchQuery(product);
  const params = new URLSearchParams({ k: query });
  return `${AMAZON_UK_SEARCH}?${params.toString()}`;
}

/**
 * Build a Shopee Mall Indonesia search URL. Scoped to the Mall section
 * so admins see Mall sellers first (rulebook priority). Query param
 * key `keyword` matches Shopee's current catalogue search parameter.
 */
export function shopeeMallSearchUrl(
  product: Parameters<typeof buildCompetitorSearchQuery>[0],
): string {
  const query = buildCompetitorSearchQuery(product);
  const params = new URLSearchParams({ keyword: query });
  return `${SHOPEE_MALL_ID_SEARCH}?${params.toString()}`;
}

/**
 * Build a Tokopedia search URL. Tokopedia uses `q` for the keyword
 * parameter on its search page.
 */
export function tokopediaSearchUrl(
  product: Parameters<typeof buildCompetitorSearchQuery>[0],
): string {
  const query = buildCompetitorSearchQuery(product);
  const params = new URLSearchParams({ q: query });
  return `${TOKOPEDIA_SEARCH}?${params.toString()}`;
}
