// Cycle-3 adversarial tests · prove the set-xrated-category server
// action maintains the rulebook invariants without a live DB.
//
// Invariant 1 (rulebook §8): any HQ-admin write path must never
// include `price_pence` in its UPDATE payload. The category tag is
// pure metadata — touching `price_pence` here would silently reroute
// a tag update into a pricing change.
//
// Invariant 2 (rulebook §3): HQ-admin gates must fail closed in a
// strict order · session → requireHqAdmin → input shape → DB. A
// reordering regression could let an unauthenticated caller trigger
// a DB round-trip before the auth check runs.
//
// Invariant 3 (owner directive, Cycle 3): setting a category tag
// must NOT auto-promote a product to QUALITY APPROVED. The action
// must only write `spec.__xrated_category` (or clear it); it may
// NOT write status columns or quality_evidence booleans.
//
// These are static source-grep assertions. They complement a live
// Supabase round-trip (deferred · see xrated-research-register.md).

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const REPO_ROOT = join(__dirname, "..", "..", "..", "..", "..");

function readSource(relPath: string): string {
  return readFileSync(join(REPO_ROOT, relPath), "utf8");
}

const ACTION_REL = "src/app/nex-native/hq/_actions/set-xrated-category.ts";
const src = readSource(ACTION_REL);

describe("Invariant 1 · set-xrated-category never writes price_pence", () => {
  it("the UPDATE payload references only `spec`, never `price_pence`", () => {
    const updateCallMatches = src.match(/\.update\(\s*\{[\s\S]*?\}\s*\)/g) ?? [];
    expect(updateCallMatches.length).toBe(1);
    const only = updateCallMatches[0];
    expect(only).toMatch(/spec\s*:/);
    expect(only).not.toMatch(/price_pence\s*:/);
  });

  it("the UPDATE payload does not touch status or stock columns", () => {
    const updateCallMatches = src.match(/\.update\(\s*\{[\s\S]*?\}\s*\)/g) ?? [];
    const only = updateCallMatches[0];
    expect(only).not.toMatch(/status\s*:/);
    expect(only).not.toMatch(/stock\s*:/);
    expect(only).not.toMatch(/\bprice\b\s*:/);
  });

  it("there is no reference to the quality_evidence subkey (no silent auto-pass)", () => {
    // Owner directive · the action must never flip a physical/TM
    // quality-evidence boolean on behalf of the admin. Human-review
    // rules stay REQUIRES REVIEW until an explicit admin action
    // elsewhere writes `spec.__quality_evidence.<field> === true`.
    expect(src).not.toMatch(/__quality_evidence/);
  });
});

describe("Invariant 2 · fail-closed gate order", () => {
  it("session resolution precedes requireHqAdmin", () => {
    const sessionIdx = src.indexOf("resolveSessionWithDevOverride");
    const adminIdx = src.indexOf("requireHqAdmin");
    expect(sessionIdx).toBeGreaterThan(-1);
    expect(adminIdx).toBeGreaterThan(-1);
    expect(sessionIdx).toBeLessThan(adminIdx);
  });

  it("requireHqAdmin is wrapped in try/catch returning not-authorised", () => {
    expect(src).toMatch(/requireHqAdmin[\s\S]*?catch[\s\S]*?not-authorised/);
  });

  it("UUID shape is validated before any DB access", () => {
    const uuidIdx = src.indexOf("UUID_SHAPE.test(input.productId)");
    const dbIdx = src.indexOf('.from("nex_product")');
    expect(uuidIdx).toBeGreaterThan(-1);
    expect(dbIdx).toBeGreaterThan(-1);
    expect(uuidIdx).toBeLessThan(dbIdx);
  });

  it("enum validation precedes DB access", () => {
    const enumIdx = src.indexOf("invalid-category");
    const dbIdx = src.indexOf('.from("nex_product")');
    expect(enumIdx).toBeGreaterThan(-1);
    expect(dbIdx).toBeGreaterThan(-1);
    expect(enumIdx).toBeLessThan(dbIdx);
  });

  it("session check precedes DB access", () => {
    const sessionIdx = src.indexOf("resolveSessionWithDevOverride");
    const dbIdx = src.indexOf("nexSupabaseAdmin");
    expect(sessionIdx).toBeGreaterThan(-1);
    expect(dbIdx).toBeGreaterThan(-1);
    expect(sessionIdx).toBeLessThan(dbIdx);
  });
});

describe("Invariant 3 · surgical spec edit · preserves unrelated subkeys", () => {
  it("the spec read selects only `spec`, never a wider projection", () => {
    // Narrow select — we must not pull customer-facing fields we
    // then have to echo back on write.
    const selectMatch = src.match(/\.select\(\s*"([^"]+)"\s*\)/);
    expect(selectMatch).not.toBeNull();
    expect(selectMatch?.[1]).toBe("spec");
  });

  it("existing spec subkeys are spread-copied before mutation", () => {
    // If an admin has already stored __landed_cost /
    // __competitor_research / __pilot subkeys, this action must NOT
    // delete them — only set/clear __xrated_category.
    expect(src).toMatch(/\.\.\.\(existing\.spec/);
  });

  it("clearing uses `delete` on the specific key — not a reset to {}", () => {
    // Belt-and-braces: a null category must remove ONE key, not
    // replace the whole spec with an empty object.
    expect(src).toMatch(/delete currentSpec\[XRATED_CATEGORY_SPEC_KEY\]/);
    const resetMatch = src.match(/update\(\s*\{\s*spec\s*:\s*\{\s*\}\s*\}/);
    expect(resetMatch).toBeNull();
  });
});

describe("Invariant 4 · ribbon disclaimer protects owner-review posture", () => {
  // Owner directive Cycle 3 · the quality-gate ribbon surfaces the
  // category assessment but the rules are still under owner review.
  // Displaying PASS must not quietly become a formal approval
  // signal — a disclaimer must be visible on every ribbon render.
  const ribbonSrc = readSource(
    "src/components/nex-native/hq/quality-gate-ribbon.tsx",
  );

  it("renders the data-nex-hq-quality-gate-disclaimer element", () => {
    expect(ribbonSrc).toMatch(/data-nex-hq-quality-gate-disclaimer/);
  });

  it("disclaimer text explicitly says PASS does NOT promote to QUALITY APPROVED", () => {
    // Case-insensitive, whitespace-tolerant check against the key
    // sentence. If anybody deletes or softens this wording, this
    // test fails.
    const normalised = ribbonSrc.replace(/\s+/g, " ");
    expect(normalised).toMatch(/Informational only/i);
    expect(normalised).toMatch(/does NOT promote/);
    expect(normalised).toMatch(/QUALITY APPROVED/);
  });

  it("disclaimer references the explicit quality_evidence subkey path", () => {
    // The owner directive requires that physical / TM checks remain
    // gated on `spec.__quality_evidence.*` — the ribbon should
    // signpost where the real evidence lives.
    expect(ribbonSrc).toMatch(/spec\.__quality_evidence/);
  });
});

describe("Invariant 5 · public-boundary scrub chain includes __xrated_category", () => {
  const pageSrc = readSource("src/app/nex-native/product/[productId]/page.tsx");

  it("imports scrubXratedCategoryFromSpec", () => {
    expect(pageSrc).toMatch(/scrubXratedCategoryFromSpec/);
    expect(pageSrc).toMatch(
      /from\s+"@\/lib\/nex-native\/xrated-quality-gates\/product-category"/,
    );
  });

  it("composes scrubXratedCategoryFromSpec into the public spec chain", () => {
    // The scrub chain must wrap all three admin-only scrubbers so
    // the resulting payload can never leak __xrated_category.
    expect(pageSrc).toMatch(
      /scrubXratedCategoryFromSpec\s*\([\s\S]*?scrubLandedCostFromSpec\s*\([\s\S]*?scrubCompetitorResearchFromSpec/,
    );
  });
});
