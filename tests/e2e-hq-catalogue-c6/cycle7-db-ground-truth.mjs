// Cycle 7 · DB ground-truth puller.
// Reads nex_product rows for x-rated-tool-belts on sandbox
// `kdstoyyeygcopkogqsyv`. Reads only · no writes.

import dotenv from "dotenv";
dotenv.config({ path: ".env.local" });
dotenv.config({ path: ".env.development.local" });
import { createClient } from "@supabase/supabase-js";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const url = process.env.NEXT_PUBLIC_NEX_SUPABASE_URL;
const key = process.env.NEX_SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) throw new Error("missing env");

// Hard guard · NEVER hit production.
if (!url.includes("kdstoyyeygcopkogqsyv")) {
  throw new Error(`Refusing to run against non-sandbox project: ${url}`);
}

const sb = createClient(url, key, { auth: { persistSession: false } });

const BUSINESS_SLUG = "x-rated-tool-belts";

const { data: biz, error: bizErr } = await sb
  .from("nex_business")
  .select("id, slug, display_name")
  .eq("slug", BUSINESS_SLUG)
  .maybeSingle();
if (bizErr) throw bizErr;
if (!biz) throw new Error("business not found");
console.log("business:", biz.id, biz.slug, biz.display_name);

const { data: sections, error: secErr } = await sb
  .from("nex_product_section")
  .select("id, name")
  .eq("business_id", biz.id);
if (secErr) throw secErr;

const { data: products, error: prodErr } = await sb
  .from("nex_product")
  .select(
    "id, name, sku, status, price_pence, currency, category_id, section_id, stock_status, image_url, spec, created_at, updated_at",
  )
  .eq("business_id", biz.id)
  .order("created_at");
if (prodErr) throw prodErr;

console.log("products found:", products.length);
console.log("sections:", sections.length);

function hasKey(obj, key) {
  return obj && typeof obj === "object" && key in obj;
}

const classified = products.map((p) => {
  const spec = (p.spec && typeof p.spec === "object") ? p.spec : {};
  const research = spec.__competitor_research;
  const landed = spec.__landed_cost;
  const pilot = spec.__pilot;
  const bulk = spec.__bulk_pricing_intel;
  const wholesale = spec.__wholesale;
  const specKeys = Object.keys(spec);
  const topLevelSpecKeys = specKeys.filter((k) => !k.startsWith("__"));
  const section = sections.find((s) => s.id === p.section_id) ?? null;

  // Research candidates (Phase A2 shape)
  const candidates = Array.isArray(research?.candidates)
    ? research.candidates
    : [];
  function countByChannel(ch) {
    return candidates.filter((c) => c?.channel === ch).length;
  }
  function verifiedByChannel(ch) {
    return candidates.filter(
      (c) =>
        c?.channel === ch &&
        (c?.matchQuality === "verified" ||
          c?.matchClassification === "verified"),
    ).length;
  }

  return {
    id: p.id,
    sku: p.sku,
    name: p.name,
    status: p.status,
    pricePence: p.price_pence,
    currency: p.currency,
    sectionId: p.section_id,
    sectionName: section?.name ?? null,
    stockStatus: p.stock_status,
    hasImage: !!p.image_url,
    specTopLevelKeys: topLevelSpecKeys.length,
    specHasDimensions: hasKey(spec, "dimensions"),
    specHasMaterial: hasKey(spec, "material"),
    specHasPackQty: hasKey(spec, "packQuantity") || hasKey(spec, "pack_quantity"),
    specHasWeight: hasKey(spec, "weight"),
    researchCandidateCount: candidates.length,
    amazonCandidates: countByChannel("amazon_uk"),
    amazonVerified: verifiedByChannel("amazon_uk"),
    ebayCandidates: countByChannel("ebay_uk"),
    ebayVerified: verifiedByChannel("ebay_uk"),
    shopeeCandidates: countByChannel("shopee_mall"),
    shopeeVerified: verifiedByChannel("shopee_mall"),
    tokopediaCandidates: countByChannel("tokopedia"),
    tokopediaVerified: verifiedByChannel("tokopedia"),
    landedCostPresent: !!landed && typeof landed.landed_cost_pence === "number",
    landedCostApproved: landed?.approval_state === "approved",
    landedCostPence: landed?.landed_cost_pence ?? null,
    bulkPricingPresent: !!bulk && Array.isArray(bulk?.tiers) && bulk.tiers.length > 0,
    bulkTierCount: Array.isArray(bulk?.tiers) ? bulk.tiers.length : 0,
    wholesalePresent: !!wholesale,
    pilotFlag: !!pilot,
  };
});

const out = {
  capturedAt: new Date().toISOString(),
  project: "kdstoyyeygcopkogqsyv (sandbox)",
  business: biz,
  sections,
  products: classified,
};
fs.writeFileSync(
  path.resolve(__dirname, ".cycle7-db-ground-truth.json"),
  JSON.stringify(out, null, 2),
);
console.log("wrote .cycle7-db-ground-truth.json");
