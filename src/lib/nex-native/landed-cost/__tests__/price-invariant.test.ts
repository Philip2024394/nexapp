// Cycle-2 adversarial tests · prove the rulebook invariants at the
// code level without running a live DB.
//
// Invariant 1 (rulebook §8): the landed-cost server action must never
// include `price_pence` in its UPDATE payload.
//
// Invariant 2 (rulebook §7): sumLandedCostPence must never consume
// `supplierCostIdr` — GBP and IDR are separate fields and the system
// must not quietly combine them without a documented exchange rate.
//
// These are static-source assertions. They complement the database-
// level verification (see xrated-research-register.md · evidence
// section) which requires a live Supabase roundtrip to prove.

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { sumLandedCostPence } from "../markup";

const REPO_ROOT = join(__dirname, "..", "..", "..", "..", "..");

function readSource(relPath: string): string {
  return readFileSync(join(REPO_ROOT, relPath), "utf8");
}

describe("Invariant 1 · upsert-landed-cost never writes price_pence", () => {
  const src = readSource("src/app/nex-native/hq/_actions/upsert-landed-cost.ts");

  it("the UPDATE payload references only `spec`, not `price_pence`", () => {
    // The UPDATE call is of shape `.update({ spec: nextSpec })`. If
    // anybody adds `price_pence` to that object, this test must fail.
    const updateCallMatches = src.match(/\.update\(\s*\{[^}]*\}\s*\)/g) ?? [];
    expect(updateCallMatches.length).toBeGreaterThan(0);
    for (const call of updateCallMatches) {
      expect(call).not.toMatch(/price_pence/);
    }
  });

  it("there is exactly one `.update(...)` call and it writes `spec` only", () => {
    // Narrow invariant: the server action is permitted to READ
    // `price_pence` (for the admin-only `actual_price_pence_at_record`
    // snapshot) but may issue only one UPDATE, and that UPDATE must
    // mutate `spec` alone.
    const updateCallMatches = src.match(/\.update\(\s*\{[\s\S]*?\}\s*\)/g) ?? [];
    expect(updateCallMatches.length).toBe(1);
    const only = updateCallMatches[0];
    expect(only).toMatch(/spec\s*:/);
    expect(only).not.toMatch(/price_pence\s*:/);
  });
});

describe("Invariant 2 · GBP / IDR separation", () => {
  it("sumLandedCostPence signature does NOT accept an IDR field", () => {
    // If anybody widens the breakdown input to accept supplierCostIdr,
    // this assertion fails — we must keep IDR as a parallel reference
    // field, not auto-converted into the cost total.
    const src = readSource("src/lib/nex-native/landed-cost/markup.ts");
    const breakdownBlock = src.match(/export interface LandedCostBreakdown[\s\S]*?\}/);
    expect(breakdownBlock).not.toBeNull();
    expect(breakdownBlock?.[0]).not.toMatch(/idr/i);
  });

  it("sumLandedCostPence ignores IDR even when leaked via loose typing", () => {
    // Even if a caller sneaks IDR in via `as any`, the pure function
    // only reads the five documented GBP fields.
    const malicious = {
      supplierCostPence: 10_000,
      freightPence: 500,
      dutyVatPence: 400,
      handlingPence: 100,
      otherPence: 50,
      // Impostor field the function must ignore.
      supplierCostIdr: 999_999_999,
    } as unknown as Parameters<typeof sumLandedCostPence>[0];
    const r = sumLandedCostPence(malicious);
    expect(r.totalPence).toBe(11_050);
  });
});

describe("Invariant 3 · server action gates fail closed on error", () => {
  const src = readSource("src/app/nex-native/hq/_actions/upsert-landed-cost.ts");

  it("session resolution is checked before any DB access", () => {
    const sessionIdx = src.indexOf("resolveSessionWithDevOverride");
    const dbIdx = src.indexOf("nexSupabaseAdmin");
    expect(sessionIdx).toBeGreaterThan(-1);
    expect(dbIdx).toBeGreaterThan(-1);
    expect(sessionIdx).toBeLessThan(dbIdx);
  });

  it("requireHqAdmin is wrapped in try/catch returning not-authorised", () => {
    expect(src).toMatch(/requireHqAdmin[\s\S]*?catch[\s\S]*?not-authorised/);
  });

  it("product-id UUID shape is validated before DB access", () => {
    const uuidIdx = src.indexOf("UUID_SHAPE.test(input.productId)");
    const dbIdx = src.indexOf(".from(\"nex_product\")");
    expect(uuidIdx).toBeGreaterThan(-1);
    expect(dbIdx).toBeGreaterThan(-1);
    expect(uuidIdx).toBeLessThan(dbIdx);
  });
});

describe("Invariant 4 · upsert-competitor-research also never writes price_pence", () => {
  const src = readSource(
    "src/app/nex-native/hq/_actions/upsert-competitor-research.ts",
  );

  it("UPDATE payload references only `spec`", () => {
    const updateCallMatches = src.match(/\.update\(\s*\{[^}]*\}\s*\)/g) ?? [];
    expect(updateCallMatches.length).toBeGreaterThan(0);
    for (const call of updateCallMatches) {
      expect(call).not.toMatch(/price_pence/);
    }
  });
});
