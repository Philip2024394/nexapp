import { describe, expect, it } from "vitest";
import {
  hasAnyResearch,
  parseCompetitorResearch,
  scrubCompetitorResearchFromSpec,
} from "../parse";
import {
  COMPETITOR_RESEARCH_SPEC_KEY,
  EMPTY_ENTRY,
  EMPTY_RESEARCH,
} from "../types";

describe("parseCompetitorResearch", () => {
  it("returns EMPTY_RESEARCH for null / non-object spec", () => {
    expect(parseCompetitorResearch(null)).toEqual(EMPTY_RESEARCH);
    expect(parseCompetitorResearch(undefined)).toEqual(EMPTY_RESEARCH);
    expect(parseCompetitorResearch("not-an-object" as unknown)).toEqual(
      EMPTY_RESEARCH,
    );
    expect(parseCompetitorResearch(42 as unknown)).toEqual(EMPTY_RESEARCH);
  });

  it("returns EMPTY_RESEARCH when subkey absent", () => {
    expect(parseCompetitorResearch({ other: "stuff" })).toEqual(EMPTY_RESEARCH);
  });

  it("returns EMPTY_RESEARCH when subkey is not an object", () => {
    expect(
      parseCompetitorResearch({ [COMPETITOR_RESEARCH_SPEC_KEY]: null }),
    ).toEqual(EMPTY_RESEARCH);
    expect(
      parseCompetitorResearch({
        [COMPETITOR_RESEARCH_SPEC_KEY]: "string-blob",
      }),
    ).toEqual(EMPTY_RESEARCH);
  });

  it("narrows a full well-formed blob", () => {
    const spec = {
      [COMPETITOR_RESEARCH_SPEC_KEY]: {
        ebay: {
          price_pence: 2499,
          currency: "GBP",
          delivery_mode: "additional",
          delivery_charge_pence: 399,
          listing_url: "https://www.ebay.co.uk/itm/123",
          match_quality: "verified",
        },
        amazon: {
          price_pence: 2799,
          currency: "GBP",
          delivery_mode: "included",
          delivery_charge_pence: null,
          listing_url: "https://www.amazon.co.uk/dp/B00XYZ",
          match_quality: "approximate",
        },
        research_date: "2026-12-02",
        researched_by_account_id: "57fa2ccf-5d35-4697-8ef5-50507c05f1c9",
      },
    };
    const result = parseCompetitorResearch(spec);
    expect(result.ebay.pricePence).toBe(2499);
    expect(result.ebay.deliveryMode).toBe("additional");
    expect(result.ebay.deliveryChargePence).toBe(399);
    expect(result.ebay.listingUrl).toBe("https://www.ebay.co.uk/itm/123");
    expect(result.ebay.matchQuality).toBe("verified");
    expect(result.amazon.deliveryMode).toBe("included");
    expect(result.amazon.matchQuality).toBe("approximate");
    expect(result.researchDate).toBe("2026-12-02");
  });

  it("rejects non-https listing URLs", () => {
    const spec = {
      [COMPETITOR_RESEARCH_SPEC_KEY]: {
        ebay: {
          price_pence: 2499,
          currency: "GBP",
          delivery_mode: "included",
          listing_url: "http://insecure.example/item",
          match_quality: "verified",
        },
      },
    };
    const result = parseCompetitorResearch(spec);
    expect(result.ebay.listingUrl).toBeNull();
  });

  it("rejects malformed listing URLs", () => {
    const spec = {
      [COMPETITOR_RESEARCH_SPEC_KEY]: {
        ebay: {
          listing_url: "::::not a url::::",
        },
      },
    };
    expect(parseCompetitorResearch(spec).ebay.listingUrl).toBeNull();
  });

  it("defaults unknown delivery_mode to 'unknown'", () => {
    const spec = {
      [COMPETITOR_RESEARCH_SPEC_KEY]: {
        ebay: { delivery_mode: "levitation" },
      },
    };
    expect(parseCompetitorResearch(spec).ebay.deliveryMode).toBe("unknown");
  });

  it("defaults unknown match_quality to 'not_researched'", () => {
    const spec = {
      [COMPETITOR_RESEARCH_SPEC_KEY]: {
        ebay: { match_quality: "excellent" },
      },
    };
    expect(parseCompetitorResearch(spec).ebay.matchQuality).toBe(
      "not_researched",
    );
  });

  it("rejects negative prices and prices above £1,000,000", () => {
    const spec = {
      [COMPETITOR_RESEARCH_SPEC_KEY]: {
        ebay: { price_pence: -100 },
        amazon: { price_pence: 1_000_000_01 },
      },
    };
    const r = parseCompetitorResearch(spec);
    expect(r.ebay.pricePence).toBeNull();
    expect(r.amazon.pricePence).toBeNull();
  });

  it("returns EMPTY_ENTRY for a null channel", () => {
    const spec = {
      [COMPETITOR_RESEARCH_SPEC_KEY]: { ebay: null, amazon: 42 },
    };
    const r = parseCompetitorResearch(spec);
    expect(r.ebay).toEqual(EMPTY_ENTRY);
    expect(r.amazon).toEqual(EMPTY_ENTRY);
  });

  // 2026-12-02 rulebook Parts 2 + 9 · four-marketplace variant.

  it("narrows Shopee Mall and Tokopedia channels", () => {
    const spec = {
      [COMPETITOR_RESEARCH_SPEC_KEY]: {
        shopee_mall: {
          price_pence: 1899,
          currency: "GBP",
          delivery_mode: "included",
          listing_url: "https://shopee.co.id/product/123/456",
          match_quality: "verified",
          seller_name: "JaguarToolsOfficial",
          seller_status: "Mall",
          rating_out_of_5: 4.8,
          review_count: 1234,
          sales_count: 5678,
        },
        tokopedia: {
          price_pence: 1999,
          currency: "GBP",
          delivery_mode: "additional",
          delivery_charge_pence: 299,
          listing_url: "https://www.tokopedia.com/store/item",
          match_quality: "approximate",
          seller_name: "TokoAlat",
          seller_status: "Power Merchant",
          rating_out_of_5: 4.9,
          review_count: 320,
          sales_count: 2100,
        },
      },
    };
    const r = parseCompetitorResearch(spec);
    expect(r.shopeeMall.pricePence).toBe(1899);
    expect(r.shopeeMall.sellerName).toBe("JaguarToolsOfficial");
    expect(r.shopeeMall.sellerStatus).toBe("Mall");
    expect(r.shopeeMall.ratingOutOf5).toBe(4.8);
    expect(r.shopeeMall.reviewCount).toBe(1234);
    expect(r.shopeeMall.salesCount).toBe(5678);
    expect(r.tokopedia.deliveryMode).toBe("additional");
    expect(r.tokopedia.deliveryChargePence).toBe(299);
    expect(r.tokopedia.matchQuality).toBe("approximate");
    expect(r.tokopedia.sellerStatus).toBe("Power Merchant");
  });

  it("rejects ratings outside 0–5", () => {
    const spec = {
      [COMPETITOR_RESEARCH_SPEC_KEY]: {
        shopee_mall: { rating_out_of_5: 5.5 },
        tokopedia: { rating_out_of_5: -0.1 },
      },
    };
    const r = parseCompetitorResearch(spec);
    expect(r.shopeeMall.ratingOutOf5).toBeNull();
    expect(r.tokopedia.ratingOutOf5).toBeNull();
  });

  it("rounds rating to 1 decimal place", () => {
    const spec = {
      [COMPETITOR_RESEARCH_SPEC_KEY]: {
        shopee_mall: { rating_out_of_5: 4.86 },
      },
    };
    const r = parseCompetitorResearch(spec);
    expect(r.shopeeMall.ratingOutOf5).toBe(4.9);
  });

  it("rejects review/sales counts above the 10 M cap", () => {
    const spec = {
      [COMPETITOR_RESEARCH_SPEC_KEY]: {
        shopee_mall: { review_count: 10_000_001, sales_count: -5 },
      },
    };
    const r = parseCompetitorResearch(spec);
    expect(r.shopeeMall.reviewCount).toBeNull();
    expect(r.shopeeMall.salesCount).toBeNull();
  });

  it("missing channels in a partial blob default to EMPTY_ENTRY", () => {
    const spec = {
      [COMPETITOR_RESEARCH_SPEC_KEY]: {
        ebay: { price_pence: 2499 },
        // amazon, shopee_mall, tokopedia omitted
      },
    };
    const r = parseCompetitorResearch(spec);
    expect(r.ebay.pricePence).toBe(2499);
    expect(r.amazon).toEqual(EMPTY_ENTRY);
    expect(r.shopeeMall).toEqual(EMPTY_ENTRY);
    expect(r.tokopedia).toEqual(EMPTY_ENTRY);
  });
});

describe("hasAnyResearch", () => {
  it("is false for EMPTY_RESEARCH", () => {
    expect(hasAnyResearch(EMPTY_RESEARCH)).toBe(false);
  });

  it("is true when eBay has a price", () => {
    expect(
      hasAnyResearch({
        ...EMPTY_RESEARCH,
        ebay: { ...EMPTY_ENTRY, pricePence: 2499 },
      }),
    ).toBe(true);
  });

  it("is true when Amazon has only a listing URL", () => {
    expect(
      hasAnyResearch({
        ...EMPTY_RESEARCH,
        amazon: {
          ...EMPTY_ENTRY,
          listingUrl: "https://www.amazon.co.uk/dp/X",
        },
      }),
    ).toBe(true);
  });

  it("is true when match quality is non-default", () => {
    expect(
      hasAnyResearch({
        ...EMPTY_RESEARCH,
        ebay: { ...EMPTY_ENTRY, matchQuality: "no_match" },
      }),
    ).toBe(true);
  });

  it("is true when Shopee Mall has a rating", () => {
    expect(
      hasAnyResearch({
        ...EMPTY_RESEARCH,
        shopeeMall: { ...EMPTY_ENTRY, ratingOutOf5: 4.7 },
      }),
    ).toBe(true);
  });

  it("is true when Tokopedia has a seller name", () => {
    expect(
      hasAnyResearch({
        ...EMPTY_RESEARCH,
        tokopedia: { ...EMPTY_ENTRY, sellerName: "TokoAlat" },
      }),
    ).toBe(true);
  });
});

describe("scrubCompetitorResearchFromSpec", () => {
  it("returns null for nullish input", () => {
    expect(scrubCompetitorResearchFromSpec(null)).toBeNull();
    expect(scrubCompetitorResearchFromSpec(undefined)).toBeNull();
  });

  it("returns the same reference when subkey absent", () => {
    const spec = { material: "leather", size: "M" };
    const result = scrubCompetitorResearchFromSpec(spec);
    expect(result).toBe(spec); // identity check — no clone needed
  });

  it("strips __competitor_research without mutating the input", () => {
    const spec = {
      material: "leather",
      __pilot: { note: "pilot upload" },
      __competitor_research: { ebay: { price_pence: 2499 } },
    };
    const originalKeys = Object.keys(spec);
    const result = scrubCompetitorResearchFromSpec(spec);
    expect(result).not.toBeNull();
    expect(Object.keys(result!)).toEqual(["material", "__pilot"]);
    // input must be unchanged
    expect(Object.keys(spec)).toEqual(originalKeys);
    expect(
      (spec as Record<string, unknown>).__competitor_research,
    ).toBeDefined();
  });

  it("preserves other admin-only subkeys (__pilot, __wholesale)", () => {
    const spec = {
      __pilot: { note: "pilot" },
      __wholesale: { tier: "A" },
      __competitor_research: { ebay: {} },
    };
    const result = scrubCompetitorResearchFromSpec(spec)!;
    expect(result.__pilot).toEqual({ note: "pilot" });
    expect(result.__wholesale).toEqual({ tier: "A" });
    expect("__competitor_research" in result).toBe(false);
  });
});
