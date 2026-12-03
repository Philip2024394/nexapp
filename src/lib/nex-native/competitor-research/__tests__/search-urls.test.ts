import { describe, expect, it } from "vitest";
import {
  amazonSearchUrl,
  buildCompetitorSearchQuery,
  ebaySearchUrl,
  shopeeMallSearchUrl,
  tokopediaSearchUrl,
} from "../search-urls";

describe("buildCompetitorSearchQuery", () => {
  it("uses name alone when no spec", () => {
    const q = buildCompetitorSearchQuery({
      name: "X-Rated Pro Tool Belt",
      spec: null,
    });
    expect(q).toBe("X-Rated Pro Tool Belt");
  });

  it("appends relevant spec attributes", () => {
    const q = buildCompetitorSearchQuery({
      name: "X-Rated Pro Belt",
      spec: {
        size: "48mm",
        material: "leather",
        pockets: 12,
        unrelated: "ignored",
      },
    });
    expect(q).toContain("X-Rated Pro Belt");
    expect(q).toContain("48mm");
    expect(q).toContain("leather");
    expect(q).toContain("12");
    expect(q).not.toContain("ignored");
  });

  it("deduplicates tokens already present in the name", () => {
    const q = buildCompetitorSearchQuery({
      name: "Leather Pro Belt",
      spec: { material: "leather" },
    });
    // "leather" should only appear once (case-insensitive compare)
    const lower = q.toLowerCase();
    const first = lower.indexOf("leather");
    const next = lower.indexOf("leather", first + 1);
    expect(next).toBe(-1);
  });

  it("skips admin-only __-prefixed subkeys", () => {
    const q = buildCompetitorSearchQuery({
      name: "Belt",
      spec: {
        __pilot: "leak",
        __wholesale: { tier: "A" },
      },
    });
    expect(q).toBe("Belt");
  });

  it("returns empty string when name is null + no spec", () => {
    expect(buildCompetitorSearchQuery({ name: null, spec: null })).toBe("");
  });

  it("caps query length under 180 chars", () => {
    const longName = "X ".repeat(200);
    const q = buildCompetitorSearchQuery({ name: longName, spec: null });
    expect(q.length).toBeLessThanOrEqual(180);
  });
});

// URLSearchParams encodes spaces as "+" in application/x-www-form-
// urlencoded; parse via URLSearchParams to recover the decoded value.
function readQuery(url: string, key: string): string | null {
  const q = url.split("?")[1] ?? "";
  const params = new URLSearchParams(q);
  return params.get(key);
}

describe("ebaySearchUrl", () => {
  it("builds a well-formed eBay UK search URL", () => {
    const url = ebaySearchUrl({ name: "Pro Tool Belt", spec: null });
    expect(url.startsWith("https://www.ebay.co.uk/sch/i.html?")).toBe(true);
    expect(readQuery(url, "_nkw")).toBe("Pro Tool Belt");
  });
});

describe("amazonSearchUrl", () => {
  it("builds a well-formed Amazon UK search URL", () => {
    const url = amazonSearchUrl({ name: "Pro Tool Belt", spec: null });
    expect(url.startsWith("https://www.amazon.co.uk/s?")).toBe(true);
    expect(readQuery(url, "k")).toBe("Pro Tool Belt");
  });
});

// 2026-12-02 rulebook Parts 2 + 9 · four-marketplace search variants.

describe("shopeeMallSearchUrl", () => {
  it("builds a Shopee Mall ID URL scoped to the Mall storefront", () => {
    const url = shopeeMallSearchUrl({ name: "Pro Tool Belt", spec: null });
    expect(url.startsWith("https://shopee.co.id/mall/search?")).toBe(true);
    expect(readQuery(url, "keyword")).toBe("Pro Tool Belt");
  });

  it("includes spec attributes in the keyword query", () => {
    const url = shopeeMallSearchUrl({
      name: "Pro Tool Belt",
      spec: { size: "48mm", material: "leather" },
    });
    const kw = readQuery(url, "keyword") ?? "";
    expect(kw).toContain("Pro Tool Belt");
    expect(kw).toContain("48mm");
    expect(kw).toContain("leather");
  });
});

describe("tokopediaSearchUrl", () => {
  it("builds a Tokopedia search URL using the q parameter", () => {
    const url = tokopediaSearchUrl({ name: "Pro Tool Belt", spec: null });
    expect(url.startsWith("https://www.tokopedia.com/search?")).toBe(true);
    expect(readQuery(url, "q")).toBe("Pro Tool Belt");
  });

  it("includes spec attributes in the q query", () => {
    const url = tokopediaSearchUrl({
      name: "Head Torch",
      spec: { material: "aluminium", pockets: 1 },
    });
    const q = readQuery(url, "q") ?? "";
    expect(q).toContain("Head Torch");
    expect(q).toContain("aluminium");
  });
});

describe("search URL pairs are distinct from verified listing URLs", () => {
  // Rulebook Part 9 · Search URL and a stored "View listing" URL must
  // never be the same. This test guards the contract at the URL-builder
  // level: a bare search URL does NOT embed a specific item slug.
  it("search URLs resolve to the catalogue search endpoint only", () => {
    const product = { name: "Pro Tool Belt", spec: null };
    expect(amazonSearchUrl(product)).not.toContain("/dp/");
    expect(ebaySearchUrl(product)).not.toContain("/itm/");
    expect(shopeeMallSearchUrl(product)).not.toContain("/product/");
    expect(tokopediaSearchUrl(product)).not.toContain("/store/");
  });
});
