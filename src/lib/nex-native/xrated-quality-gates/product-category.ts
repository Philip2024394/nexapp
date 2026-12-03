// src/lib/nex-native/xrated-quality-gates/product-category.ts
//
// Owner directive 2026-12-02 Cycle 3 · bridge between the real HQ
// product record and the machine-readable quality-gate rule tables.
//
// A product's X-Rated category is admin-set metadata stored at
// `spec.__xrated_category`. It is NOT derived automatically from the
// customer-facing taxonomy (department_id / category_id) — the admin
// must pick which rule table applies, so an EN388 glove rule set is
// never accidentally applied to a tool belt.
//
// Reading is safe anywhere; writing is HQ-admin-gated at the server-
// action boundary (`set-xrated-category.ts`).
//
// The key lives inside `spec` (not alongside __landed_cost) so the
// existing scrub chain already removes it from public page output —
// `scrubCompetitorResearchFromSpec` + `scrubLandedCostFromSpec` leave
// `__xrated_category` untouched, so we add a dedicated scrubber here
// AND wire it into the public product page.

import type { XratedCategoryKey } from "./types";
import { ALL_CATEGORY_KEYS } from "./rules";

export const XRATED_CATEGORY_SPEC_KEY = "__xrated_category" as const;

/**
 * Narrow a raw spec value to a known `XratedCategoryKey`. Unknown
 * values resolve to `null` so the UI can render a "Set category"
 * prompt rather than running the wrong rule table.
 */
export function readXratedCategory(
  spec: Record<string, unknown> | null | undefined,
): XratedCategoryKey | null {
  if (spec === null || spec === undefined) return null;
  if (typeof spec !== "object") return null;
  const raw = (spec as Record<string, unknown>)[XRATED_CATEGORY_SPEC_KEY];
  if (typeof raw !== "string") return null;
  if ((ALL_CATEGORY_KEYS as readonly string[]).includes(raw)) {
    return raw as XratedCategoryKey;
  }
  return null;
}

/**
 * Strip the admin-only category tag before a spec object crosses to a
 * public surface. Chained with `scrubCompetitorResearchFromSpec` and
 * `scrubLandedCostFromSpec` in the public product page.
 */
export function scrubXratedCategoryFromSpec(
  spec: Record<string, unknown> | null | undefined,
): Record<string, unknown> | null {
  if (spec === null || spec === undefined) return null;
  if (typeof spec !== "object") return null;
  if (!(XRATED_CATEGORY_SPEC_KEY in spec)) return spec;
  const clone: Record<string, unknown> = {};
  for (const key of Object.keys(spec)) {
    if (key === XRATED_CATEGORY_SPEC_KEY) continue;
    clone[key] = spec[key];
  }
  return clone;
}
