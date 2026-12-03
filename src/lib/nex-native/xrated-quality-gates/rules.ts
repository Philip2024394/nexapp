// src/lib/nex-native/xrated-quality-gates/rules.ts
//
// Owner directive 2026-12-02 Cycle 2 · per-category rule tables.
//
// Rules are owner-sealed and must only be edited with explicit
// instruction. Each category carries DIFFERENT rules — do NOT merge
// them into a generic checklist (owner directive explicitly forbids
// this).
//
// The spec keys below correspond to top-level keys on
// `nex_product.spec`. They do NOT touch admin-only subkeys like
// `spec.__competitor_research`, `spec.__landed_cost`, `spec.__pilot`,
// `spec.__wholesale` — those are handled by other pipelines.

import type { CategoryQualityGate, XratedCategoryKey } from "./types";

/** A · Tool belts & tool holders */
const TOOL_BELTS_HOLDERS: CategoryQualityGate = {
  category: "tool_belts_holders",
  displayName: "Tool belts & tool holders",
  rules: [
    { id: "belt.material", kind: "mandatory_spec", specField: "material", humanLabel: "Primary material", blocksApproval: true },
    { id: "belt.width_mm", kind: "numeric_range", specField: "belt_width_mm", humanLabel: "Belt width (mm)", min: 20, max: 120, blocksApproval: true },
    { id: "belt.pocket_count", kind: "numeric_range", specField: "pocket_count", humanLabel: "Pocket count", min: 0, max: 40, blocksApproval: true },
    { id: "belt.weight_g", kind: "numeric_range", specField: "weight_grams", humanLabel: "Product weight (g)", min: 50, max: 15_000, blocksApproval: true },
    { id: "belt.fastener_type", kind: "one_of", specField: "fastener_type", humanLabel: "Fastener type", allowed: ["buckle", "quick_release", "velcro", "clip"], blocksApproval: true },
    { id: "belt.sample_stitch_test", kind: "physical_check", specField: "__quality_evidence.belt_stitch_test_passed", humanLabel: "Physical: stitch integrity (sample pull test)", blocksApproval: true },
    { id: "belt.brand_tm_cleared", kind: "brand_tm_check", specField: "__quality_evidence.brand_tm_cleared", humanLabel: "Brand / trademark search cleared", blocksApproval: true },
  ],
};

/** B · Gloves & protective equipment (PPE) */
const GLOVES_PPE: CategoryQualityGate = {
  category: "gloves_ppe",
  displayName: "Gloves & protective equipment",
  rules: [
    { id: "ppe.material", kind: "mandatory_spec", specField: "material", humanLabel: "Primary material", blocksApproval: true },
    { id: "ppe.size", kind: "one_of", specField: "size", humanLabel: "Size", allowed: ["S", "M", "L", "XL", "XXL"], blocksApproval: true },
    { id: "ppe.en388_claim", kind: "compliance_marker", specField: "en388_evidence", humanLabel: "EN 388 evidence (certificate / lab report / explicit not-applicable)", blocksApproval: true },
    { id: "ppe.ce_marking", kind: "compliance_marker", specField: "ce_marking_evidence", humanLabel: "CE marking evidence", blocksApproval: true },
    { id: "ppe.sample_abrasion_test", kind: "physical_check", specField: "__quality_evidence.ppe_abrasion_test_passed", humanLabel: "Physical: abrasion resistance sample check", blocksApproval: true },
    { id: "ppe.brand_tm_cleared", kind: "brand_tm_check", specField: "__quality_evidence.brand_tm_cleared", humanLabel: "Brand / trademark search cleared", blocksApproval: true },
  ],
};

/** C · Hand tools & blades */
const HAND_TOOLS_BLADES: CategoryQualityGate = {
  category: "hand_tools_blades",
  displayName: "Hand tools & blades",
  rules: [
    { id: "tool.material", kind: "mandatory_spec", specField: "material", humanLabel: "Primary material", blocksApproval: true },
    { id: "tool.length_mm", kind: "numeric_range", specField: "length_mm", humanLabel: "Overall length (mm)", min: 20, max: 2_000, blocksApproval: true },
    { id: "tool.weight_g", kind: "numeric_range", specField: "weight_grams", humanLabel: "Product weight (g)", min: 10, max: 10_000, blocksApproval: true },
    { id: "tool.hardness_hrc", kind: "numeric_range", specField: "hardness_hrc", humanLabel: "Blade hardness (HRC) · leave blank for non-cutting tools", min: 30, max: 70, blocksApproval: false },
    { id: "tool.sample_hardness_test", kind: "physical_check", specField: "__quality_evidence.hand_tool_hardness_test_passed", humanLabel: "Physical: sample hardness / durability test", blocksApproval: true },
    { id: "tool.brand_tm_cleared", kind: "brand_tm_check", specField: "__quality_evidence.brand_tm_cleared", humanLabel: "Brand / trademark search cleared", blocksApproval: true },
  ],
};

/** D · Workwear & clothing */
const WORKWEAR_CLOTHING: CategoryQualityGate = {
  category: "workwear_clothing",
  displayName: "Workwear & clothing",
  rules: [
    { id: "wear.material", kind: "mandatory_spec", specField: "material", humanLabel: "Primary fabric", blocksApproval: true },
    { id: "wear.size_run", kind: "mandatory_spec", specField: "size_run", humanLabel: "Size run (e.g. S-XXL / 30-40 waist)", blocksApproval: true },
    { id: "wear.fit", kind: "one_of", specField: "fit", humanLabel: "Fit", allowed: ["slim", "regular", "relaxed", "loose"], blocksApproval: true },
    { id: "wear.weight_gsm", kind: "numeric_range", specField: "fabric_weight_gsm", humanLabel: "Fabric weight (gsm)", min: 80, max: 600, blocksApproval: true },
    { id: "wear.sample_fit_inspection", kind: "physical_check", specField: "__quality_evidence.workwear_fit_inspection_passed", humanLabel: "Physical: fit + stitch inspection", blocksApproval: true },
    { id: "wear.brand_tm_cleared", kind: "brand_tm_check", specField: "__quality_evidence.brand_tm_cleared", humanLabel: "Brand / trademark search cleared", blocksApproval: true },
  ],
};

/** E · Tool storage & accessories */
const TOOL_STORAGE_ACCESSORIES: CategoryQualityGate = {
  category: "tool_storage_accessories",
  displayName: "Tool storage & accessories",
  rules: [
    { id: "store.material", kind: "mandatory_spec", specField: "material", humanLabel: "Primary material", blocksApproval: true },
    { id: "store.dimensions", kind: "mandatory_spec", specField: "dimensions_mm", humanLabel: "Dimensions (L×W×H mm)", blocksApproval: true },
    { id: "store.weight_g", kind: "numeric_range", specField: "weight_grams", humanLabel: "Product weight (g)", min: 50, max: 50_000, blocksApproval: true },
    { id: "store.load_capacity_kg", kind: "numeric_range", specField: "load_capacity_kg", humanLabel: "Load capacity (kg)", min: 0, max: 500, blocksApproval: false },
    { id: "store.sample_load_test", kind: "physical_check", specField: "__quality_evidence.storage_load_test_passed", humanLabel: "Physical: load capacity sample test", blocksApproval: true },
    { id: "store.brand_tm_cleared", kind: "brand_tm_check", specField: "__quality_evidence.brand_tm_cleared", humanLabel: "Brand / trademark search cleared", blocksApproval: true },
  ],
};

/** F · Electrical & plumbing accessories */
const ELECTRICAL_PLUMBING: CategoryQualityGate = {
  category: "electrical_plumbing",
  displayName: "Electrical & plumbing accessories",
  rules: [
    { id: "eplum.material", kind: "mandatory_spec", specField: "material", humanLabel: "Primary material", blocksApproval: true },
    { id: "eplum.dimensions", kind: "mandatory_spec", specField: "dimensions_mm", humanLabel: "Fitting dimensions", blocksApproval: true },
    { id: "eplum.rated_voltage_v", kind: "numeric_range", specField: "rated_voltage_v", humanLabel: "Rated voltage (V) · electrical only", min: 0, max: 1_000, blocksApproval: false },
    { id: "eplum.rated_pressure_bar", kind: "numeric_range", specField: "rated_pressure_bar", humanLabel: "Rated pressure (bar) · plumbing only", min: 0, max: 200, blocksApproval: false },
    { id: "eplum.compliance_marker", kind: "compliance_marker", specField: "safety_compliance_evidence", humanLabel: "Safety compliance evidence (BS / IEC / explicit not-applicable)", blocksApproval: true },
    { id: "eplum.sample_fit_test", kind: "physical_check", specField: "__quality_evidence.eplum_fit_test_passed", humanLabel: "Physical: fit / connection sample test", blocksApproval: true },
    { id: "eplum.brand_tm_cleared", kind: "brand_tm_check", specField: "__quality_evidence.brand_tm_cleared", humanLabel: "Brand / trademark search cleared", blocksApproval: true },
  ],
};

/** G · Construction & workshop equipment */
const CONSTRUCTION_WORKSHOP: CategoryQualityGate = {
  category: "construction_workshop",
  displayName: "Construction & workshop equipment",
  rules: [
    { id: "cwork.material", kind: "mandatory_spec", specField: "material", humanLabel: "Primary material", blocksApproval: true },
    { id: "cwork.dimensions", kind: "mandatory_spec", specField: "dimensions_mm", humanLabel: "Dimensions", blocksApproval: true },
    { id: "cwork.weight_g", kind: "numeric_range", specField: "weight_grams", humanLabel: "Product weight (g)", min: 100, max: 100_000, blocksApproval: true },
    { id: "cwork.load_capacity_kg", kind: "numeric_range", specField: "load_capacity_kg", humanLabel: "Load capacity (kg)", min: 0, max: 2_000, blocksApproval: false },
    { id: "cwork.compliance_marker", kind: "compliance_marker", specField: "safety_compliance_evidence", humanLabel: "Safety compliance evidence (EN / explicit not-applicable)", blocksApproval: true },
    { id: "cwork.sample_integrity_test", kind: "physical_check", specField: "__quality_evidence.cwork_integrity_test_passed", humanLabel: "Physical: structural integrity sample test", blocksApproval: true },
    { id: "cwork.brand_tm_cleared", kind: "brand_tm_check", specField: "__quality_evidence.brand_tm_cleared", humanLabel: "Brand / trademark search cleared", blocksApproval: true },
  ],
};

export const QUALITY_GATES: Record<XratedCategoryKey, CategoryQualityGate> = {
  tool_belts_holders: TOOL_BELTS_HOLDERS,
  gloves_ppe: GLOVES_PPE,
  hand_tools_blades: HAND_TOOLS_BLADES,
  workwear_clothing: WORKWEAR_CLOTHING,
  tool_storage_accessories: TOOL_STORAGE_ACCESSORIES,
  electrical_plumbing: ELECTRICAL_PLUMBING,
  construction_workshop: CONSTRUCTION_WORKSHOP,
};

export const ALL_CATEGORY_KEYS: readonly XratedCategoryKey[] = [
  "tool_belts_holders",
  "gloves_ppe",
  "hand_tools_blades",
  "workwear_clothing",
  "tool_storage_accessories",
  "electrical_plumbing",
  "construction_workshop",
];
