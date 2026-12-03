// src/app/nex-native/hq/_actions/__tests__/move-product-section.test.ts
//
// Owner Req 3 (extended) · owner-sealed 2026-12-02 · Phase E category
// move · proves `moveProductSectionAction` CANNOT change:
//
//   · nex_product.price_pence
//   · nex_product.status
//   · nex_product.spec                      (preserves research +
//                                             landed + bulk intel)
//   · any other product column except `section_id`
//
// Same mocking strategy as price-protection.test.ts — intercepts the
// supabase client, captures every UPDATE payload, asserts keys are
// exactly `["section_id"]`.

import { beforeEach, describe, expect, it, vi } from "vitest";

vi.stubEnv("NEX_SUPABASE_URL", "https://sandbox.supabase.co");
vi.stubEnv("NEXT_PUBLIC_NEX_SUPABASE_URL", "https://sandbox.supabase.co");
vi.stubEnv("NEX_SUPABASE_SERVICE_ROLE_KEY", "mock-service-role-key");
vi.stubEnv("NEXT_PUBLIC_NEX_SUPABASE_ANON_KEY", "mock-anon");

interface CapturedUpdate {
  readonly table: string;
  readonly payload: Record<string, unknown>;
}

const SAME_BUSINESS_ID = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const OTHER_BUSINESS_ID = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";

const captured: {
  updates: CapturedUpdate[];
  productRow: { id: string; business_id: string } | null;
  sectionRow: { id: string; business_id: string } | null;
} = {
  updates: [],
  productRow: null,
  sectionRow: null,
};

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

vi.mock("@/lib/nex-native/app/dev-impersonation", () => ({
  resolveSessionWithDevOverride: () =>
    Promise.resolve({
      account: { id: "11111111-1111-4111-8111-111111111111" },
    }),
}));

vi.mock("@/lib/nex-native/hq-authorization", () => ({
  requireHqAdmin: () => Promise.resolve(),
}));

function makeChain(table: string): Record<string, unknown> {
  const chain: Record<string, unknown> = {};
  chain.select = () => chain;
  chain.eq = () => chain;
  chain.maybeSingle = () => {
    if (table === "nex_product") {
      return Promise.resolve({ data: captured.productRow, error: null });
    }
    if (table === "nex_product_section") {
      return Promise.resolve({ data: captured.sectionRow, error: null });
    }
    return Promise.resolve({ data: null, error: null });
  };
  chain.update = (payload: Record<string, unknown>) => {
    captured.updates.push({ table, payload });
    return { eq: () => Promise.resolve({ error: null }) };
  };
  return chain;
}

vi.mock("@/lib/nex-native/supabase-admin", () => ({
  nexSupabaseAdmin: {
    from: (table: string) => makeChain(table),
  },
}));

const PRODUCT_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const TO_SECTION_ID = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";

const FORBIDDEN_TOP_LEVEL_COLUMNS = [
  "price_pence",
  "status",
  "approval_status",
  "published_at",
  "stock_count",
  "name",
  "slug",
  "business_id",
  "spec",
];

describe("Owner Req 3 (extended) · moveProductSectionAction · price + spec protection", () => {
  beforeEach(() => {
    captured.updates = [];
    captured.productRow = { id: PRODUCT_ID, business_id: SAME_BUSINESS_ID };
    captured.sectionRow = { id: TO_SECTION_ID, business_id: SAME_BUSINESS_ID };
  });

  it("writes only the `section_id` column (never price/status/spec)", async () => {
    const { moveProductSectionAction } = await import(
      "../move-product-section"
    );
    const result = await moveProductSectionAction({
      productId: PRODUCT_ID,
      toSectionId: TO_SECTION_ID,
    });
    expect(result).toEqual({ ok: true });
    expect(captured.updates).toHaveLength(1);
    const payload = captured.updates[0]!.payload;
    expect(Object.keys(payload).sort()).toEqual(["section_id"]);
    for (const forbidden of FORBIDDEN_TOP_LEVEL_COLUMNS) {
      expect(payload).not.toHaveProperty(forbidden);
    }
    expect(payload.section_id).toBe(TO_SECTION_ID);
  });

  it("unassign (toSectionId=null) still only touches section_id", async () => {
    const { moveProductSectionAction } = await import(
      "../move-product-section"
    );
    const result = await moveProductSectionAction({
      productId: PRODUCT_ID,
      toSectionId: null,
    });
    expect(result).toEqual({ ok: true });
    expect(captured.updates).toHaveLength(1);
    expect(Object.keys(captured.updates[0]!.payload)).toEqual(["section_id"]);
    expect(captured.updates[0]!.payload.section_id).toBeNull();
  });

  it("rejects cross-business moves (no silent leak into another shop)", async () => {
    captured.sectionRow = { id: TO_SECTION_ID, business_id: OTHER_BUSINESS_ID };
    const { moveProductSectionAction } = await import(
      "../move-product-section"
    );
    const result = await moveProductSectionAction({
      productId: PRODUCT_ID,
      toSectionId: TO_SECTION_ID,
    });
    expect(result).toEqual({
      ok: false,
      error: "section-business-mismatch",
    });
    expect(captured.updates).toHaveLength(0);
  });

  it("rejects an invalid product UUID without touching the DB", async () => {
    const { moveProductSectionAction } = await import(
      "../move-product-section"
    );
    const result = await moveProductSectionAction({
      productId: "not-a-uuid",
      toSectionId: TO_SECTION_ID,
    });
    expect(result).toEqual({ ok: false, error: "invalid-product-id" });
    expect(captured.updates).toHaveLength(0);
  });

  it("rejects an invalid section UUID without touching the DB", async () => {
    const { moveProductSectionAction } = await import(
      "../move-product-section"
    );
    const result = await moveProductSectionAction({
      productId: PRODUCT_ID,
      toSectionId: "not-a-uuid",
    });
    expect(result).toEqual({ ok: false, error: "invalid-section-id" });
    expect(captured.updates).toHaveLength(0);
  });

  it("product not found → fails before issuing UPDATE", async () => {
    captured.productRow = null;
    const { moveProductSectionAction } = await import(
      "../move-product-section"
    );
    const result = await moveProductSectionAction({
      productId: PRODUCT_ID,
      toSectionId: TO_SECTION_ID,
    });
    expect(result).toEqual({ ok: false, error: "product-not-found" });
    expect(captured.updates).toHaveLength(0);
  });

  it("target section not found → fails before issuing UPDATE", async () => {
    captured.sectionRow = null;
    const { moveProductSectionAction } = await import(
      "../move-product-section"
    );
    const result = await moveProductSectionAction({
      productId: PRODUCT_ID,
      toSectionId: TO_SECTION_ID,
    });
    expect(result).toEqual({ ok: false, error: "section-not-found" });
    expect(captured.updates).toHaveLength(0);
  });
});
