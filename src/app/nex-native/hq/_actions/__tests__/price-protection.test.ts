// src/app/nex-native/hq/_actions/__tests__/price-protection.test.ts
//
// Owner Req 3 · owner-sealed 2026-12-02. Price-protection round-trip ·
// proves that `upsertCompetitorResearchAction` and
// `upsertBulkPricingIntelAction` CANNOT change:
//
//   · nex_product.price_pence
//   · nex_product.status  (draft / review / approved / published)
//   · any other approval / inventory column
//
// The actions should write EXACTLY one key (`spec`) in each UPDATE
// payload. The test intercepts the mocked supabase client and asserts
// that every captured UPDATE payload has `Object.keys(payload) === ["spec"]`,
// then verifies the preserved `spec` never carried a top-level
// price_pence field either (the actions only touch the __competitor_research
// / __bulk_pricing_intel subkeys).
//
// Sandbox-safe · no network · no real DB access.

import { beforeEach, describe, expect, it, vi } from "vitest";

vi.stubEnv("NEX_SUPABASE_URL", "https://sandbox.supabase.co");
vi.stubEnv("NEXT_PUBLIC_NEX_SUPABASE_URL", "https://sandbox.supabase.co");
vi.stubEnv("NEX_SUPABASE_SERVICE_ROLE_KEY", "mock-service-role-key");
vi.stubEnv("NEXT_PUBLIC_NEX_SUPABASE_ANON_KEY", "mock-anon");

/* -------------------------------------------------------------------- */
/* Shared · captured UPDATE payloads                                     */
/* -------------------------------------------------------------------- */

interface CapturedUpdate {
  readonly table: string;
  readonly payload: Record<string, unknown>;
}

const captured: { updates: CapturedUpdate[]; existingSpec: unknown } = {
  updates: [],
  existingSpec: {
    name: "Original name",
    __landed_cost: { approved_pence: 1000 },
    __wholesale: { tiers: [{ min_qty: 10, price_per_piece_pence: 1800 }] },
    __competitor_research: { amazon: { price_pence: 2000 } },
    __bulk_pricing_intel: { tiers: [] },
  },
};

/* -------------------------------------------------------------------- */
/* Mocks                                                                 */
/* -------------------------------------------------------------------- */

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

vi.mock("@/lib/nex-native/app/dev-impersonation", () => ({
  resolveSessionWithDevOverride: () =>
    Promise.resolve({
      account: {
        id: "11111111-1111-4111-8111-111111111111",
      },
    }),
}));

vi.mock("@/lib/nex-native/hq-authorization", () => ({
  requireHqAdmin: () => Promise.resolve(),
}));

function makeChain(table: string): Record<string, unknown> {
  const chain: Record<string, unknown> = {};
  chain.select = () => chain;
  chain.eq = () => chain;
  chain.maybeSingle = () =>
    Promise.resolve({ data: { spec: captured.existingSpec }, error: null });
  chain.update = (payload: Record<string, unknown>) => {
    captured.updates.push({ table, payload });
    return {
      eq: () => Promise.resolve({ error: null }),
    };
  };
  return chain;
}

vi.mock("@/lib/nex-native/supabase-admin", () => ({
  nexSupabaseAdmin: {
    from: (table: string) => makeChain(table),
  },
}));

const PRODUCT_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

/* -------------------------------------------------------------------- */
/* Assertions                                                            */
/* -------------------------------------------------------------------- */

const FORBIDDEN_TOP_LEVEL_COLUMNS = [
  "price_pence",
  "status",
  "approval_status",
  "published_at",
  "stock_count",
  "name",
  "slug",
  "business_id",
];

function assertUpdatePayloadsAreSpecOnly() {
  for (const { payload } of captured.updates) {
    const keys = Object.keys(payload).sort();
    expect(keys).toEqual(["spec"]);
    for (const forbidden of FORBIDDEN_TOP_LEVEL_COLUMNS) {
      expect(payload).not.toHaveProperty(forbidden);
    }
  }
}

function assertSpecPayloadDoesNotTouchPricePence() {
  for (const { payload } of captured.updates) {
    const spec = payload.spec as Record<string, unknown>;
    // The merged spec is rebuilt from the existing one plus the new
    // __competitor_research / __bulk_pricing_intel subkey · the action
    // MUST NOT inject a top-level `price_pence` or `status` field
    // into the spec blob either.
    expect(spec).not.toHaveProperty("price_pence");
    expect(spec).not.toHaveProperty("status");
    expect(spec).not.toHaveProperty("approval_status");
  }
}

function assertSpecPreservesUnrelatedSubkeys() {
  for (const { payload } of captured.updates) {
    const spec = payload.spec as Record<string, unknown>;
    expect(spec.name).toBe("Original name");
    expect(spec.__landed_cost).toEqual({ approved_pence: 1000 });
    expect(spec.__wholesale).toEqual({
      tiers: [{ min_qty: 10, price_per_piece_pence: 1800 }],
    });
  }
}

/* -------------------------------------------------------------------- */
/* Tests                                                                 */
/* -------------------------------------------------------------------- */

describe("Owner Req 3 · upsertBulkPricingIntelAction · price protection", () => {
  beforeEach(() => {
    captured.updates = [];
  });

  it("writes only the `spec` column (never price_pence / status / approval)", async () => {
    const { upsertBulkPricingIntelAction } = await import(
      "../upsert-bulk-pricing-intel"
    );
    const result = await upsertBulkPricingIntelAction({
      productId: PRODUCT_ID,
      tiers: [
        {
          minQty: 50,
          sellPricePerPiecePence: 1450,
          landedCostPerPiecePence: 800,
          markupPct: null,
          evidenceRef: "quote-42",
          notes: null,
        },
      ],
    });
    expect(result.ok).toBe(true);
    expect(captured.updates.length).toBeGreaterThan(0);
    assertUpdatePayloadsAreSpecOnly();
    assertSpecPayloadDoesNotTouchPricePence();
  });

  it("preserves unrelated spec subkeys (__landed_cost · __wholesale · name)", async () => {
    const { upsertBulkPricingIntelAction } = await import(
      "../upsert-bulk-pricing-intel"
    );
    await upsertBulkPricingIntelAction({
      productId: PRODUCT_ID,
      tiers: [
        {
          minQty: 25,
          sellPricePerPiecePence: 1500,
          landedCostPerPiecePence: null,
          markupPct: null,
          evidenceRef: null,
          notes: null,
        },
      ],
    });
    assertSpecPreservesUnrelatedSubkeys();
  });

  it("writes the new bulk-pricing intel under the __bulk_pricing_intel subkey only", async () => {
    const { upsertBulkPricingIntelAction } = await import(
      "../upsert-bulk-pricing-intel"
    );
    await upsertBulkPricingIntelAction({
      productId: PRODUCT_ID,
      tiers: [
        {
          minQty: 10,
          sellPricePerPiecePence: 1450,
          landedCostPerPiecePence: null,
          markupPct: null,
          evidenceRef: null,
          notes: null,
        },
      ],
    });
    const spec = captured.updates[0]?.payload.spec as Record<string, unknown>;
    expect(spec.__bulk_pricing_intel).toBeDefined();
    const intel = spec.__bulk_pricing_intel as Record<string, unknown>;
    expect(intel.tiers).toBeDefined();
    // The competitor-research key is PRESERVED unchanged from existing.
    expect(spec.__competitor_research).toEqual({
      amazon: { price_pence: 2000 },
    });
  });

  it("empty tiers list still only touches spec (never price_pence)", async () => {
    const { upsertBulkPricingIntelAction } = await import(
      "../upsert-bulk-pricing-intel"
    );
    const result = await upsertBulkPricingIntelAction({
      productId: PRODUCT_ID,
      tiers: [],
    });
    expect(result.ok).toBe(true);
    assertUpdatePayloadsAreSpecOnly();
  });
});

describe("Owner Req 3 · upsertCompetitorResearchAction · price protection", () => {
  beforeEach(() => {
    captured.updates = [];
  });

  it("writes only the `spec` column (never price_pence / status / approval)", async () => {
    const { upsertCompetitorResearchAction } = await import(
      "../upsert-competitor-research"
    );
    const result = await upsertCompetitorResearchAction({
      productId: PRODUCT_ID,
      channels: [
        {
          channel: "amazon",
          pricePence: 1999,
          currency: "GBP",
          deliveryMode: "included",
          deliveryChargePence: null,
          listingUrl: "https://www.amazon.co.uk/dp/B00TESTTST",
          matchQuality: "verified",
          sellerName: "Test Seller",
          sellerStatus: null,
          ratingOutOf5: 4.6,
          reviewCount: 120,
          salesCount: null,
        },
      ],
    });
    expect(result.ok).toBe(true);
    expect(captured.updates.length).toBeGreaterThan(0);
    assertUpdatePayloadsAreSpecOnly();
    assertSpecPayloadDoesNotTouchPricePence();
    assertSpecPreservesUnrelatedSubkeys();
  });

  it("competitor-research write preserves __bulk_pricing_intel and __landed_cost subkeys unchanged", async () => {
    const { upsertCompetitorResearchAction } = await import(
      "../upsert-competitor-research"
    );
    await upsertCompetitorResearchAction({
      productId: PRODUCT_ID,
      channels: [
        {
          channel: "ebay",
          pricePence: 2199,
          currency: "GBP",
          deliveryMode: "additional",
          deliveryChargePence: 399,
          listingUrl: "https://www.ebay.co.uk/itm/999999999999",
          matchQuality: "verified",
          sellerName: "Seller B",
          sellerStatus: null,
          ratingOutOf5: null,
          reviewCount: null,
          salesCount: null,
        },
      ],
    });
    const spec = captured.updates[0]?.payload.spec as Record<string, unknown>;
    expect(spec.__bulk_pricing_intel).toEqual({ tiers: [] });
    expect(spec.__landed_cost).toEqual({ approved_pence: 1000 });
  });
});

describe("Owner Req 3 · defence in depth · forbidden-column probe", () => {
  // Explicit documentation-style test: if a future refactor ever added
  // `price_pence` to the UPDATE payload, this suite would FAIL before
  // the regression could reach sandbox.
  it("lists exactly which columns the writes MUST NEVER touch", () => {
    expect(FORBIDDEN_TOP_LEVEL_COLUMNS).toEqual([
      "price_pence",
      "status",
      "approval_status",
      "published_at",
      "stock_count",
      "name",
      "slug",
      "business_id",
    ]);
  });
});
