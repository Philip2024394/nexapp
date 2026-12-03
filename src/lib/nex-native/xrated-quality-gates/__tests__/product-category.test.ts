import { describe, expect, it } from "vitest";
import {
  XRATED_CATEGORY_SPEC_KEY,
  readXratedCategory,
  scrubXratedCategoryFromSpec,
} from "../product-category";
import { ALL_CATEGORY_KEYS } from "../rules";

describe("readXratedCategory · narrowing", () => {
  it("returns null when spec is null / undefined / non-object", () => {
    expect(readXratedCategory(null)).toBe(null);
    expect(readXratedCategory(undefined)).toBe(null);
    // deliberate mis-typing — mirrors the hole a bad DB row could leave
    expect(readXratedCategory("not-an-object" as unknown as Record<string, unknown>)).toBe(null);
  });

  it("returns null when the key is absent", () => {
    expect(readXratedCategory({ other: "value" })).toBe(null);
  });

  it("returns null when the raw value is not a string", () => {
    expect(readXratedCategory({ [XRATED_CATEGORY_SPEC_KEY]: 7 })).toBe(null);
    expect(readXratedCategory({ [XRATED_CATEGORY_SPEC_KEY]: {} })).toBe(null);
    expect(readXratedCategory({ [XRATED_CATEGORY_SPEC_KEY]: null })).toBe(null);
  });

  it("returns null for strings not in the sealed enum", () => {
    expect(
      readXratedCategory({ [XRATED_CATEGORY_SPEC_KEY]: "arbitrary-category" }),
    ).toBe(null);
    // Owner directive — never run the wrong rule table. An unknown
    // key must resolve to null so the UI prompts for a set, not a
    // silently-applied EN388 run against a tool belt.
  });

  it("round-trips every sealed enum key", () => {
    for (const k of ALL_CATEGORY_KEYS) {
      expect(readXratedCategory({ [XRATED_CATEGORY_SPEC_KEY]: k })).toBe(k);
    }
  });
});

describe("scrubXratedCategoryFromSpec · public-boundary isolation", () => {
  it("passes through null / undefined", () => {
    expect(scrubXratedCategoryFromSpec(null)).toBe(null);
    expect(scrubXratedCategoryFromSpec(undefined)).toBe(null);
  });

  it("returns the same reference when the admin key is absent (no-op)", () => {
    const input = { foo: 1, bar: { nested: true } };
    expect(scrubXratedCategoryFromSpec(input)).toBe(input);
  });

  it("strips __xrated_category and preserves every other subkey", () => {
    const input = {
      [XRATED_CATEGORY_SPEC_KEY]: "tool_belts_holders",
      __landed_cost: { total_landed_pence: 100 },
      __competitor_research: { entries: [] },
      __pilot: { candidate: "XRTB-P001" },
      __wholesale: { per_piece_pence: 500 },
      material: "leather",
    };
    const scrubbed = scrubXratedCategoryFromSpec(input);
    expect(scrubbed).not.toBe(input);
    expect(scrubbed).not.toBeNull();
    expect((scrubbed as Record<string, unknown>)[XRATED_CATEGORY_SPEC_KEY]).toBeUndefined();
    // All other subkeys preserved — scrubbers are composable and
    // orthogonal. Each one only owns its own key.
    expect((scrubbed as Record<string, unknown>).__landed_cost).toBeDefined();
    expect((scrubbed as Record<string, unknown>).__competitor_research).toBeDefined();
    expect((scrubbed as Record<string, unknown>).__pilot).toBeDefined();
    expect((scrubbed as Record<string, unknown>).__wholesale).toBeDefined();
    expect((scrubbed as Record<string, unknown>).material).toBe("leather");
  });

  it("does not mutate its input", () => {
    const input = { [XRATED_CATEGORY_SPEC_KEY]: "gloves_ppe", other: "x" };
    const snapshot = JSON.stringify(input);
    scrubXratedCategoryFromSpec(input);
    expect(JSON.stringify(input)).toBe(snapshot);
  });
});
