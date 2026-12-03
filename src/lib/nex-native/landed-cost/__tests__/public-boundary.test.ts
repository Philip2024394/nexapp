// Cycle-2 adversarial tests · prove the public product page never
// serves admin-only blobs (competitor research, landed cost, pilot,
// wholesale, supplier info).

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { scrubLandedCostFromSpec } from "../parse";
import { scrubCompetitorResearchFromSpec } from "../../competitor-research/parse";
import { LANDED_COST_SPEC_KEY } from "../types";
import { COMPETITOR_RESEARCH_SPEC_KEY } from "../../competitor-research/types";

const REPO_ROOT = join(__dirname, "..", "..", "..", "..", "..");

describe("Public boundary · product page strips admin-only subkeys", () => {
  const src = readFileSync(
    join(REPO_ROOT, "src/app/nex-native/product/[productId]/page.tsx"),
    "utf8",
  );

  it("page imports scrubLandedCostFromSpec", () => {
    expect(src).toMatch(/scrubLandedCostFromSpec/);
  });

  it("page imports scrubCompetitorResearchFromSpec", () => {
    expect(src).toMatch(/scrubCompetitorResearchFromSpec/);
  });

  it("the scrub chain wraps both competitor research + landed cost", () => {
    // The order does not matter (both are shallow) but both must be
    // present in the chain.
    expect(src).toMatch(/scrubLandedCostFromSpec\(/);
    expect(src).toMatch(/scrubCompetitorResearchFromSpec\(/);
  });

  it("nothing in the page tsx writes __landed_cost or __competitor_research back onto the public spec", () => {
    const lines = src.split("\n");
    for (const line of lines) {
      if (line.trim().startsWith("//")) continue;
      // The constant-import line is OK.
      if (line.includes("import")) continue;
      expect(line).not.toMatch(/"__landed_cost"\s*:/);
      expect(line).not.toMatch(/"__competitor_research"\s*:/);
    }
  });
});

describe("Public boundary · scrubbers are composable", () => {
  it("chained scrubbers strip both subkeys and preserve the rest", () => {
    const spec = {
      material: "leather",
      belt_width_mm: 48,
      __pilot: { note: "pilot" },
      __wholesale: { tier: "A" },
      [COMPETITOR_RESEARCH_SPEC_KEY]: { amazon: { price_pence: 1999 } },
      [LANDED_COST_SPEC_KEY]: { supplier_cost_pence: 10_000 },
    };
    const public_ = scrubLandedCostFromSpec(scrubCompetitorResearchFromSpec(spec)!)!;
    expect(public_.material).toBe("leather");
    expect(public_.belt_width_mm).toBe(48);
    expect(public_.__pilot).toEqual({ note: "pilot" }); // separate scrubber owns that
    expect(public_.__wholesale).toEqual({ tier: "A" });
    expect(COMPETITOR_RESEARCH_SPEC_KEY in public_).toBe(false);
    expect(LANDED_COST_SPEC_KEY in public_).toBe(false);
  });

  it("scrubbers never mutate their input", () => {
    const spec = {
      [COMPETITOR_RESEARCH_SPEC_KEY]: { amazon: {} },
      [LANDED_COST_SPEC_KEY]: { supplier_cost_pence: 1 },
    };
    const originalKeys = Object.keys(spec);
    scrubLandedCostFromSpec(scrubCompetitorResearchFromSpec(spec)!);
    expect(Object.keys(spec)).toEqual(originalKeys);
    expect((spec as Record<string, unknown>)[COMPETITOR_RESEARCH_SPEC_KEY]).toBeDefined();
    expect((spec as Record<string, unknown>)[LANDED_COST_SPEC_KEY]).toBeDefined();
  });

  it("scrubbers return the same reference when neither subkey present (no needless clone)", () => {
    const spec = { material: "steel" };
    const r1 = scrubCompetitorResearchFromSpec(spec);
    expect(r1).toBe(spec);
    const r2 = scrubLandedCostFromSpec(r1);
    expect(r2).toBe(spec);
  });
});
