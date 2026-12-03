import { describe, expect, it } from "vitest";
import { assessCategory } from "../assess";
import { ALL_CATEGORY_KEYS, QUALITY_GATES } from "../rules";

describe("assessCategory · empty spec", () => {
  it("returns blocking-missing for every blocking rule in every category", () => {
    for (const key of ALL_CATEGORY_KEYS) {
      const r = assessCategory(key, null);
      expect(r.category).toBe(key);
      expect(r.readyForQualityApproved).toBe(false);
      const blockingRules = QUALITY_GATES[key].rules.filter((rule) => rule.blocksApproval);
      expect(r.blockingRuleIds.length).toBe(blockingRules.length);
    }
  });

  it("human-review rules on empty spec report requires_review, not pass", () => {
    const r = assessCategory("tool_belts_holders", {});
    const reviewRules = r.outcomes.filter((o) => o.status === "requires_review");
    expect(reviewRules.length).toBeGreaterThan(0);
    // Make sure "sample stitch test" and "brand TM check" are among them.
    const ids = new Set(reviewRules.map((o) => o.ruleId));
    expect(ids.has("belt.sample_stitch_test")).toBe(true);
    expect(ids.has("belt.brand_tm_cleared")).toBe(true);
  });
});

describe("assessCategory · tool_belts_holders", () => {
  it("mandatory_spec missing is reported as missing", () => {
    const r = assessCategory("tool_belts_holders", { belt_width_mm: 48 });
    const material = r.outcomes.find((o) => o.ruleId === "belt.material");
    expect(material?.status).toBe("missing");
  });

  it("numeric_range below min is reported as invalid", () => {
    const r = assessCategory("tool_belts_holders", {
      material: "leather",
      belt_width_mm: 5, // below 20
      pocket_count: 8,
      weight_grams: 800,
      fastener_type: "buckle",
    });
    const width = r.outcomes.find((o) => o.ruleId === "belt.width_mm");
    expect(width?.status).toBe("invalid");
  });

  it("one_of with unknown value is reported as invalid", () => {
    const r = assessCategory("tool_belts_holders", {
      material: "leather",
      belt_width_mm: 48,
      pocket_count: 8,
      weight_grams: 800,
      fastener_type: "zip-tie",
    });
    const fastener = r.outcomes.find((o) => o.ruleId === "belt.fastener_type");
    expect(fastener?.status).toBe("invalid");
  });

  it("all mandatory specs pass + human reviews unsigned = NOT ready", () => {
    const r = assessCategory("tool_belts_holders", {
      material: "leather",
      belt_width_mm: 48,
      pocket_count: 12,
      weight_grams: 950,
      fastener_type: "buckle",
    });
    // 5 mandatory rules pass, 2 human-review rules still REQUIRES_REVIEW
    const passes = r.outcomes.filter((o) => o.status === "pass");
    expect(passes.length).toBe(5);
    expect(r.readyForQualityApproved).toBe(false);
  });

  it("all rules + evidence booleans flipped = ready", () => {
    const r = assessCategory("tool_belts_holders", {
      material: "leather",
      belt_width_mm: 48,
      pocket_count: 12,
      weight_grams: 950,
      fastener_type: "buckle",
      __quality_evidence: {
        belt_stitch_test_passed: true,
        brand_tm_cleared: true,
      },
    });
    expect(r.readyForQualityApproved).toBe(true);
    expect(r.blockingRuleIds).toEqual([]);
  });
});

describe("assessCategory · gloves_ppe", () => {
  it("compliance_marker empty string = missing", () => {
    const r = assessCategory("gloves_ppe", {
      material: "nitrile",
      size: "L",
      en388_evidence: "   ",
      ce_marking_evidence: "CE-1234-REF",
    });
    const en388 = r.outcomes.find((o) => o.ruleId === "ppe.en388_claim");
    expect(en388?.status).toBe("missing");
  });

  it("compliance_marker not_applicable literal is accepted", () => {
    const r = assessCategory("gloves_ppe", {
      material: "nitrile",
      size: "L",
      en388_evidence: "not_applicable",
      ce_marking_evidence: "not_applicable",
      __quality_evidence: {
        ppe_abrasion_test_passed: true,
        brand_tm_cleared: true,
      },
    });
    expect(r.readyForQualityApproved).toBe(true);
  });

  it("boolean leaking into compliance marker is rejected", () => {
    const r = assessCategory("gloves_ppe", {
      material: "nitrile",
      size: "L",
      en388_evidence: true as unknown as string,
      ce_marking_evidence: "CE-1234-REF",
    });
    const en388 = r.outcomes.find((o) => o.ruleId === "ppe.en388_claim");
    expect(en388?.status).toBe("invalid");
  });
});

describe("assessCategory · optional numeric_range", () => {
  it("non-blocking numeric range missing = pass (not blocking)", () => {
    const r = assessCategory("hand_tools_blades", {
      material: "steel",
      length_mm: 200,
      weight_grams: 350,
      // hardness_hrc absent — non-blocking
      __quality_evidence: {
        hand_tool_hardness_test_passed: true,
        brand_tm_cleared: true,
      },
    });
    const hardness = r.outcomes.find((o) => o.ruleId === "tool.hardness_hrc");
    expect(hardness?.status).toBe("pass");
    expect(r.readyForQualityApproved).toBe(true);
  });

  it("non-blocking numeric range out-of-range still flagged invalid", () => {
    const r = assessCategory("hand_tools_blades", {
      material: "steel",
      length_mm: 200,
      weight_grams: 350,
      hardness_hrc: 95, // above 70
      __quality_evidence: {
        hand_tool_hardness_test_passed: true,
        brand_tm_cleared: true,
      },
    });
    const hardness = r.outcomes.find((o) => o.ruleId === "tool.hardness_hrc");
    expect(hardness?.status).toBe("invalid");
    // non-blocking so still ready
    expect(r.readyForQualityApproved).toBe(true);
  });
});

describe("assessCategory · human-review protection", () => {
  it("evidence boolean must be true to pass — not truthy / not 1 / not 'yes'", () => {
    const base = {
      material: "leather",
      belt_width_mm: 48,
      pocket_count: 12,
      weight_grams: 950,
      fastener_type: "buckle",
    };
    for (const impostor of [1, "true", "yes", "pass", {} as unknown]) {
      const r = assessCategory("tool_belts_holders", {
        ...base,
        __quality_evidence: {
          belt_stitch_test_passed: impostor,
          brand_tm_cleared: true,
        },
      });
      const stitch = r.outcomes.find((o) => o.ruleId === "belt.sample_stitch_test");
      expect(stitch?.status).toBe("requires_review");
    }
  });
});

describe("assessCategory · every category rule table is non-generic", () => {
  // Owner directive: categories must NOT reduce to a generic checklist.
  // Each category must carry at least one rule that is NOT present in
  // the others.
  it("each category has at least one unique rule id", () => {
    const counts: Record<string, number> = {};
    for (const key of ALL_CATEGORY_KEYS) {
      for (const rule of QUALITY_GATES[key].rules) {
        counts[rule.id] = (counts[rule.id] ?? 0) + 1;
      }
    }
    for (const key of ALL_CATEGORY_KEYS) {
      const uniqueRules = QUALITY_GATES[key].rules.filter((r) => counts[r.id] === 1);
      expect(uniqueRules.length).toBeGreaterThan(0);
    }
  });
});
