// tests/e2e-hq-catalogue-c6/discovery/rank-and-emit.mjs
//
// Owner build 2026-12-02 · Option B.
//
// Reads raw-candidates/<SKU>.json (14-field candidate records), matches
// against targetSpec (pack qty + critical dimensions/material/weight),
// ranks IDR suppliers low-to-high, UK competitors low-to-high, and emits
// a `CompetitorResearch` JSONB object keyed under `__competitor_research`
// that drops in cleanly to `nex_product.spec`.
//
// Scope match with memory:
//   project_xrated_option_b_build_scope_2026_12_02.md
//
// No landed cost. No markup. No sell-price mutation.

import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import path from "node:path";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const CHANNELS = ["tokopedia", "shopee_mall", "amazon_uk", "ebay_uk"];

// ── Match classification ────────────────────────────────────────────────

function matchPack(target, candidate) {
  // Doctrine 2026-12-02 (multi-pack rule): target.pack must always be
  // declared; classifier defaults to `pack = 1` when the target is
  // silent so a 2-pack listing is never silently accepted as an
  // exact single-unit match. Pack variants are captured separately
  // as packOffers (see emitPackOffers below).
  const tp = target.pack == null ? 1 : target.pack;
  const cp = candidate.packQuantity ?? null;
  if (cp === null) return "unknown";
  return tp === cp ? "match" : "mismatch";
}

function matchDimension(targetVal, candidateSpecs, key) {
  if (targetVal == null) return "unknown";
  if (!candidateSpecs) return "unknown";
  const cv = candidateSpecs[key];
  if (cv == null) return "unknown";
  const tn = typeof targetVal === "number" ? targetVal : Number(String(targetVal).replace(/[^\d.]/g, ""));
  const cn = typeof cv === "number" ? cv : Number(String(cv).replace(/[^\d.]/g, ""));
  if (!Number.isFinite(tn) || !Number.isFinite(cn)) return "unknown";
  return tn === cn ? "match" : "mismatch";
}

function matchString(target, candidate) {
  if (!target || !candidate) return "unknown";
  const a = String(target).trim().toLowerCase();
  const b = String(candidate).trim().toLowerCase();
  if (!a || !b) return "unknown";
  return a === b || a.includes(b) || b.includes(a) ? "match" : "mismatch";
}

/**
 * Classify a candidate against targetSpec. Returns one of:
 *   EXACT_MATCH · COMPARABLE_ALTERNATIVE · NON_MATCHING_PACK_QUANTITY ·
 *   INSUFFICIENT_EVIDENCE · CONFLICTING_SPECIFICATIONS
 *
 * Honest rules:
 *   - pack mismatch → NON_MATCHING_PACK_QUANTITY (hard disqualifier)
 *   - any critical spec mismatch → CONFLICTING_SPECIFICATIONS
 *   - every critical spec matches + no unknowns on critical fields → EXACT_MATCH
 *   - some matches + some unknowns (not conflicts) → COMPARABLE_ALTERNATIVE
 *   - everything unknown → INSUFFICIENT_EVIDENCE
 */
export function classify(target, candidate) {
  const pack = matchPack(target, candidate);
  if (pack === "mismatch") return "NON_MATCHING_PACK_QUANTITY";

  const specs = candidate.specs || {};
  const dimChecks = [];
  if (target.width_mm != null) dimChecks.push(matchDimension(target.width_mm, specs, "width_mm"));
  if (target.length_m != null) dimChecks.push(matchDimension(target.length_m, specs, "length_m"));
  if (target.weight_oz != null) dimChecks.push(matchDimension(target.weight_oz, specs, "weight_oz"));
  if (target.break_load_kg != null) dimChecks.push(matchDimension(target.break_load_kg, specs, "break_load_kg"));
  if (target.size_cm != null) dimChecks.push(matchString(target.size_cm, specs.size_cm));
  if (target.material != null) dimChecks.push(matchString(target.material, specs.material));
  if (target.colour != null) dimChecks.push(matchString(target.colour, specs.colour));

  const conflicts = dimChecks.filter((c) => c === "mismatch").length;
  if (conflicts > 0) return "CONFLICTING_SPECIFICATIONS";

  const matches = dimChecks.filter((c) => c === "match").length;
  const unknowns = dimChecks.filter((c) => c === "unknown").length;

  if (dimChecks.length === 0) {
    // No critical dims defined on the target — treat as light product.
    return pack === "match" ? "COMPARABLE_ALTERNATIVE" : "INSUFFICIENT_EVIDENCE";
  }
  if (matches === dimChecks.length && pack === "match") {
    return "EXACT_MATCH";
  }
  if (matches > 0 && unknowns > 0) return "COMPARABLE_ALTERNATIVE";
  if (unknowns === dimChecks.length) return "INSUFFICIENT_EVIDENCE";
  return "COMPARABLE_ALTERNATIVE";
}

// ── Ranking ────────────────────────────────────────────────────────────

function rankByPrice(candidates, priceKey) {
  return [...candidates]
    .filter((c) => typeof c[priceKey] === "number" && c[priceKey] > 0)
    .sort((a, b) => a[priceKey] - b[priceKey]);
}

/**
 * Pick cheapest EXACT_MATCH as primary, then the next two suitable
 * (EXACT_MATCH or COMPARABLE_ALTERNATIVE) as alternatives.
 */
export function pickTopThree(scored, priceKey) {
  const exact = rankByPrice(
    scored.filter((c) => c.matchClassification === "EXACT_MATCH"),
    priceKey,
  );
  const alt = rankByPrice(
    scored.filter(
      (c) =>
        c.matchClassification === "EXACT_MATCH" ||
        c.matchClassification === "COMPARABLE_ALTERNATIVE",
    ),
    priceKey,
  );

  const primary = exact[0] || alt[0] || null;
  const rest = alt.filter((c) => c !== primary).slice(0, 2);
  return { primary, alternatives: rest };
}

// ── CompetitorResearch JSONB emission ──────────────────────────────────

function gbpToPence(gbp) {
  if (typeof gbp !== "number" || !Number.isFinite(gbp)) return null;
  return Math.round(gbp * 100);
}

function idrToPence(idr, fxRatePerGbp) {
  if (typeof idr !== "number" || !Number.isFinite(idr)) return null;
  if (typeof fxRatePerGbp !== "number" || !Number.isFinite(fxRatePerGbp) || fxRatePerGbp <= 0) {
    return null;
  }
  return Math.round((idr / fxRatePerGbp) * 100);
}

// ── Measurement extraction ────────────────────────────────────────────
//
// Owner-sealed 2026-12-02 · derived-measurement rule. We ONLY extract
// physical fields (weight, length, width, height, dimensions string).
// No certs, voltage, IP, break-load, lumens — those stay in `specs`
// as context, never in `measurements`.

const CHANNEL_MAP = {
  tokopedia: "tokopedia",
  shopee_mall: "shopee_mall",
  amazon_uk: "amazon",
  ebay_uk: "ebay",
};

function emptyMeasurementBlob() {
  return {
    weight_g: null,
    length_mm: null,
    width_mm: null,
    height_mm: null,
    package_weight_g: null,
    package_length_mm: null,
    package_width_mm: null,
    package_height_mm: null,
    dimensions: null,
    source: null,
    source_candidate_url: null,
    source_marketplace: null,
    derived_at: null,
    derivation_basis: null,
    disagreement: null,
    disagreement_note: null,
  };
}

function hasAnyNumeric(m) {
  return (
    m.weight_g != null ||
    m.length_mm != null ||
    m.width_mm != null ||
    m.height_mm != null ||
    m.package_weight_g != null ||
    m.package_length_mm != null ||
    m.package_width_mm != null ||
    m.package_height_mm != null ||
    (m.dimensions != null && m.dimensions.length > 0)
  );
}

/**
 * Build a measurements blob from a candidate's `specs` object. Returns
 * `null` if no physical field is populated.
 *
 * Unit conversions:
 *   - weight_oz → weight_g (454g per lb, 28.3495g per oz) when weight_g absent
 *   - length_m  → length_mm (× 1000)
 *   - size_cm "30x30" → width_mm × length_mm (both × 10)
 */
function measurementsFromSpecs(specs, candidateUrl, channelKey) {
  if (!specs || typeof specs !== "object") return null;
  const m = emptyMeasurementBlob();

  if (typeof specs.weight_g === "number" && Number.isFinite(specs.weight_g)) {
    m.weight_g = specs.weight_g;
  } else if (typeof specs.weight_oz === "number" && Number.isFinite(specs.weight_oz)) {
    m.weight_g = Math.round(specs.weight_oz * 28.3495);
  }

  if (typeof specs.length_mm === "number" && Number.isFinite(specs.length_mm)) {
    m.length_mm = specs.length_mm;
  } else if (typeof specs.length_m === "number" && Number.isFinite(specs.length_m)) {
    m.length_mm = Math.round(specs.length_m * 1000);
  }

  if (typeof specs.width_mm === "number" && Number.isFinite(specs.width_mm)) {
    m.width_mm = specs.width_mm;
  }

  if (typeof specs.height_mm === "number" && Number.isFinite(specs.height_mm)) {
    m.height_mm = specs.height_mm;
  }

  if (typeof specs.size_cm === "string") {
    // "30x30" → width 300mm × length 300mm (interpret as flat sheet)
    const match = specs.size_cm.match(/^\s*(\d+(?:\.\d+)?)\s*[x×]\s*(\d+(?:\.\d+)?)\s*$/i);
    if (match) {
      const a = Math.round(parseFloat(match[1]) * 10);
      const b = Math.round(parseFloat(match[2]) * 10);
      if (m.width_mm == null) m.width_mm = a;
      if (m.length_mm == null) m.length_mm = b;
    }
    m.dimensions = m.dimensions || specs.size_cm;
  }

  if (typeof specs.dimensions === "string" && !m.dimensions) {
    m.dimensions = specs.dimensions;
  }

  if (!hasAnyNumeric(m)) return null;

  m.source = "seller";
  m.source_candidate_url = candidateUrl || null;
  m.source_marketplace = CHANNEL_MAP[channelKey] || null;
  return m;
}

// ── Derived-measurement fallback ──────────────────────────────────────
//
// Doctrine · feedback_xrated_derived_measurement_rule_2026_12_02.md
// Only applied when NO Indonesian primary carries a given physical
// field AND a UK primary of class exact_match or comparable_alternative
// has it AND the candidate's material/handle/brandModel does not
// disagree with the target in a way that would make the measurement
// non-transferable.

const DERIVABLE_FIELDS = [
  "weight_g",
  "length_mm",
  "width_mm",
  "height_mm",
  "package_weight_g",
  "package_length_mm",
  "package_width_mm",
  "package_height_mm",
];

function materialOrHandleBlocks(target, candidate) {
  // Owner rule: differences in material/handle/model that affect the
  // measurement block derivation (e.g. fibreglass vs hickory affects
  // a 16oz hammer's weight AND handle length).
  const ts = target || {};
  const cs = candidate.specs || {};

  if (ts.handle && cs.handle) {
    const t = String(ts.handle).toLowerCase();
    const c = String(cs.handle).toLowerCase();
    // target "wood/hickory preferred" blocks fibreglass
    if (t.includes("wood") || t.includes("hickory")) {
      if (c.includes("fibreglass") || c.includes("fiberglass")) return true;
    }
  }

  if (ts.material && cs.material) {
    const t = String(ts.material).toLowerCase();
    const c = String(cs.material).toLowerCase();
    if (t && c && !t.includes(c) && !c.includes(t)) return true;
  }

  return false;
}

function computeDerivedMeasurements(target, picked, scored) {
  // Pull the picked IDN primaries' measurements. If both IDN primaries
  // lack a given physical field, look at UK candidates for a value —
  // but reject candidates whose material/handle conflicts with the
  // target.
  const idnMeasurements = [];
  for (const ch of ["tokopedia", "shopee_mall"]) {
    const p = picked[ch]?.primary;
    if (!p) continue;
    const m = measurementsFromSpecs(p.specs, p.directListingUrl, ch);
    if (m) idnMeasurements.push(m);
  }

  const idnHas = (field) => idnMeasurements.some((m) => m[field] != null);

  // Collect UK candidate measurements from ALL scored candidates on
  // Amazon / eBay (not just the price-picked). Price does not gate a
  // physical-measurement derivation · listings without a visible price
  // can still carry a weight / size spec.
  const ukSources = [];
  for (const ch of ["amazon_uk", "ebay_uk"]) {
    const list = Array.isArray(scored?.[ch]) ? scored[ch] : [];
    for (const c of list) {
      if (c.matchClassification !== "EXACT_MATCH" && c.matchClassification !== "COMPARABLE_ALTERNATIVE") continue;
      if (materialOrHandleBlocks(target, c)) continue;
      const m = measurementsFromSpecs(c.specs, c.directListingUrl, ch);
      if (m) ukSources.push({ ch, candidate: c, measurements: m });
    }
  }

  if (ukSources.length === 0) return null;

  const derived = emptyMeasurementBlob();
  let anyDerived = false;
  const disagreements = [];
  let primarySource = null;

  for (const field of DERIVABLE_FIELDS) {
    if (idnHas(field)) continue;
    const values = ukSources
      .map((s) => ({ v: s.measurements[field], url: s.candidate.directListingUrl, ch: s.ch }))
      .filter((x) => typeof x.v === "number" && Number.isFinite(x.v));
    if (values.length === 0) continue;

    const minV = Math.min(...values.map((x) => x.v));
    const maxV = Math.max(...values.map((x) => x.v));
    // Tolerance: ≤5% spread treated as agreement (take lowest observed).
    const spread = maxV === 0 ? 0 : (maxV - minV) / maxV;
    if (spread > 0.05) {
      // Owner rule: store range + flag, NEVER average.
      disagreements.push(`${field}: ${minV}–${maxV} (${values.length} UK sources)`);
      derived[field] = null;
    } else {
      derived[field] = minV;
    }
    anyDerived = true;
    if (!primarySource) primarySource = values[0];
  }

  if (!anyDerived) return null;

  derived.source = "derived";
  derived.source_candidate_url = primarySource?.url || null;
  derived.source_marketplace = primarySource ? CHANNEL_MAP[primarySource.ch] || null : null;
  derived.derived_at = new Date().toISOString();
  derived.derivation_basis = `UK competitor listing · IDN primary did not surface these fields. Material/handle guardrails applied.`;
  if (disagreements.length) {
    derived.disagreement = true;
    derived.disagreement_note = `Range preserved · never averaged. ${disagreements.join(" · ")}`;
  }
  return derived;
}

function computeMeasurementStatus(observedIdn, derived) {
  const sources = [observedIdn, derived].filter((m) => m && hasAnyNumeric(m));
  if (sources.length === 0) return "not_found";
  const hasWeight = sources.some((m) => m.weight_g != null);
  const hasDims = sources.some(
    (m) =>
      m.length_mm != null ||
      m.width_mm != null ||
      m.height_mm != null,
  );
  if (derived && !observedIdn) {
    // Only UK-derived data present → estimated status.
    return "estimated";
  }
  if (hasWeight && !hasDims) return "weight_verified";
  if (hasDims && !hasWeight) return "dimensions_verified";
  if (hasWeight && hasDims) return "weight_verified";
  return "estimated";
}

// ── Pack-offer extraction ─────────────────────────────────────────────
//
// Owner-sealed 2026-12-02 · multi-pack offer rule. Candidates whose
// `packQuantity > 1` become pack offers on their channel. The single-
// unit benchmark remains the top-level per-channel entry.

function priceInPenceForChannel(channelKey, c, fxRate) {
  const isIdr = channelKey === "tokopedia" || channelKey === "shopee_mall";
  return isIdr
    ? idrToPence(c.priceIdr, fxRate)
    : gbpToPence(c.priceGbp);
}

function buildPackOffersForChannel(channelKey, scoredList, fxRate, singleUnitPencePerUnit) {
  const offers = [];
  for (const c of scoredList) {
    const pq = typeof c.packQuantity === "number" ? c.packQuantity : null;
    if (!pq || pq <= 1) continue;
    // Pack must still match the base spec in everything except quantity.
    // Our classifier marks packQ mismatches as NON_MATCHING_PACK_QUANTITY,
    // so eligible pack offers either CARRY that status (correct target
    // spec match aside from quantity), or are comparable alternatives on
    // base specs (if we later soften classification).
    const classOk =
      c.matchClassification === "NON_MATCHING_PACK_QUANTITY" ||
      c.matchClassification === "EXACT_MATCH" ||
      c.matchClassification === "COMPARABLE_ALTERNATIVE";
    if (!classOk) continue;

    const total = priceInPenceForChannel(channelKey, c, fxRate);
    const perUnit = total != null ? Math.round(total / pq) : null;
    const discountBps =
      typeof singleUnitPencePerUnit === "number" &&
      singleUnitPencePerUnit > 0 &&
      typeof perUnit === "number"
        ? Math.round(((singleUnitPencePerUnit - perUnit) / singleUnitPencePerUnit) * 10000)
        : null;

    const classificationLower = c.matchClassification === "NON_MATCHING_PACK_QUANTITY"
      ? "comparable_alternative" // same product, different pack size
      : {
          EXACT_MATCH: "exact_match",
          COMPARABLE_ALTERNATIVE: "comparable_alternative",
          CONFLICTING_SPECIFICATIONS: "conflicting_specifications",
          INSUFFICIENT_EVIDENCE: "insufficient_evidence",
        }[c.matchClassification] || null;

    offers.push({
      pack_quantity: pq,
      total_price_pence: total ?? undefined,
      price_per_unit_pence: perUnit ?? undefined,
      discount_vs_single_bps: discountBps ?? undefined,
      currency: "GBP",
      listing_url: c.directListingUrl || undefined,
      marketplace: CHANNEL_MAP[channelKey] || undefined,
      seller_name: c.sellerName || undefined,
      match_classification: classificationLower || undefined,
    });
  }
  // Sort by pack quantity ascending so admin sees 2 → 4 → 10.
  offers.sort((a, b) => (a.pack_quantity || 0) - (b.pack_quantity || 0));
  return offers;
}

/**
 * Translate ranked candidates for one channel into `CompetitorEntryBlob`
 * — snake_case keys matching `CompetitorResearchBlob` in
 * src/lib/nex-native/competitor-research/types.ts.
 *
 * `matchClassification` values here use the snake_case the parser
 * accepts ("exact_match" / "comparable_alternative" / etc.), not the
 * SCREAM_SNAKE internal taxonomy.
 */
function entryBlobFromRanked(channelKey, picked, fx, scoredAll) {
  const fxRate = fx?.ratePerGbp ?? null;

  if (!picked || !picked.primary) {
    // No single-unit primary but multi-pack offers may still be worth
    // surfacing (e.g. P006 where UK competitors only sell 2/4/10 packs).
    const packOffers = buildPackOffersForChannel(
      channelKey,
      scoredAll || [],
      fxRate,
      null,
    );
    return {
      match_quality: "not_researched",
      candidates: [],
      pack_offers: packOffers,
    };
  }

  const isIdr = channelKey === "tokopedia" || channelKey === "shopee_mall";

  const toBlob = (c) => {
    // Schema convention: `price_pence` is always GBP pence so the HQ
    // benchmark + delta logic can compare channels head-to-head. For
    // IDR channels we convert using the recorded FX rate and preserve
    // the original IDR amount in `notes` so admins can verify.
    const gbpPence = isIdr
      ? idrToPence(c.priceIdr, fxRate)
      : gbpToPence(c.priceGbp);
    const classificationLower = {
      EXACT_MATCH: "exact_match",
      COMPARABLE_ALTERNATIVE: "comparable_alternative",
      NON_MATCHING_PACK_QUANTITY: "conflicting_specifications",
      CONFLICTING_SPECIFICATIONS: "conflicting_specifications",
      INSUFFICIENT_EVIDENCE: "insufficient_evidence",
    }[c.matchClassification] || null;
    const idrNote =
      isIdr && typeof c.priceIdr === "number"
        ? `IDR ${c.priceIdr.toLocaleString("en-GB")} @ ${fxRate} IDR/GBP`
        : null;
    const noteParts = [c.originalTitle, idrNote].filter(Boolean);
    return {
      price_pence: gbpPence ?? undefined,
      currency: "GBP",
      delivery_mode: "unknown",
      listing_url: c.directListingUrl || undefined,
      match_quality: c.matchClassification === "EXACT_MATCH" ? "verified" : "approximate",
      seller_name: c.sellerName || undefined,
      rating_out_of_5: typeof c.ratings?.averageOutOf5 === "number" ? c.ratings.averageOutOf5 : undefined,
      review_count: typeof c.ratings?.count === "number" ? c.ratings.count : undefined,
      brand_model: c.specs?.brandModel || undefined,
      dimensions: c.specs?.dimensions || undefined,
      material: c.specs?.material || undefined,
      pack_quantity: typeof c.packQuantity === "number" ? c.packQuantity : undefined,
      quality_spec: c.certificationClaim || undefined,
      checked_at: c.retrievedAt || undefined,
      last_verified_price_pence: gbpPence ?? undefined,
      is_available: typeof c.stock?.inStock === "boolean" ? c.stock.inStock : undefined,
      delivery_confirmed: undefined,
      is_promotion: undefined,
      notes: noteParts.length ? noteParts.join(" · ") : undefined,
      evidence_ref: c.evidenceRef || undefined,
      match_classification: classificationLower || undefined,
      match_classification_reason: c.matchClassificationReason || undefined,
      conflicting_fields: Array.isArray(c.conflictingFields) ? c.conflictingFields : undefined,
      measurements: measurementsFromSpecs(c.specs, c.directListingUrl, channelKey) || undefined,
    };
  };

  const primaryBlob = toBlob(picked.primary);
  const altBlobs = (picked.alternatives || []).map(toBlob);

  // Pack offers · all candidates on this channel whose packQuantity > 1.
  const singleUnitPencePerUnit = typeof primaryBlob.price_pence === "number"
    ? primaryBlob.price_pence // primary is packQuantity=1 by construction
    : null;
  const packOffers = buildPackOffersForChannel(
    channelKey,
    scoredAll || [],
    fxRate,
    singleUnitPencePerUnit,
  );

  return {
    price_pence: primaryBlob.price_pence,
    currency: "GBP",
    delivery_mode: primaryBlob.delivery_mode,
    listing_url: primaryBlob.listing_url,
    match_quality: primaryBlob.match_quality,
    seller_name: primaryBlob.seller_name,
    rating_out_of_5: primaryBlob.rating_out_of_5,
    review_count: primaryBlob.review_count,
    candidates: [primaryBlob, ...altBlobs],
    pack_offers: packOffers,
  };
}

export function emitCompetitorResearch(raw) {
  const target = raw.targetSpec || {};
  const fx = raw.fx || null;

  const scored = {};
  for (const ch of CHANNELS) {
    const list = Array.isArray(raw.candidates?.[ch]) ? raw.candidates[ch] : [];
    scored[ch] = list.map((c) => ({
      ...c,
      matchClassification: classify(target, c),
    }));
  }

  const picked = {
    tokopedia: pickTopThree(scored.tokopedia, "priceIdr"),
    shopee_mall: pickTopThree(scored.shopee_mall, "priceIdr"),
    amazon_uk: pickTopThree(scored.amazon_uk, "priceGbp"),
    ebay_uk: pickTopThree(scored.ebay_uk, "priceGbp"),
  };

  // Observed IDN measurements (if any) · used to decide whether a UK
  // fallback is needed per the derived-measurement rule.
  const observedIdn = (() => {
    for (const ch of ["tokopedia", "shopee_mall"]) {
      const p = picked[ch]?.primary;
      if (!p) continue;
      const m = measurementsFromSpecs(p.specs, p.directListingUrl, ch);
      if (m) return m;
    }
    return null;
  })();
  const derived = observedIdn ? null : computeDerivedMeasurements(target, picked, scored);
  const measurementStatus = computeMeasurementStatus(observedIdn, derived);

  const research = {
    research_date: raw.retrievedAt || new Date().toISOString(),
    researched_by_account_id: "xrated-discovery-build-2026-12-02",
    fx: fx
      ? {
          rate_per_gbp: fx.ratePerGbp ?? undefined,
          from_currency: "IDR",
          to_currency: "GBP",
          source: fx.source || undefined,
          recorded_at: fx.recordedAt || undefined,
        }
      : undefined,
    ebay: entryBlobFromRanked("ebay_uk", picked.ebay_uk, fx, scored.ebay_uk),
    amazon: entryBlobFromRanked("amazon_uk", picked.amazon_uk, fx, scored.amazon_uk),
    shopee_mall: entryBlobFromRanked("shopee_mall", picked.shopee_mall, fx, scored.shopee_mall),
    tokopedia: entryBlobFromRanked("tokopedia", picked.tokopedia, fx, scored.tokopedia),
    derived_measurements: derived || undefined,
    measurement_status: measurementStatus,
  };

  return {
    sku: raw.sku,
    name: raw.name,
    spec: {
      __competitor_research: research,
    },
    diagnostics: {
      counts: Object.fromEntries(
        CHANNELS.map((ch) => {
          const priceKey = ch === "tokopedia" || ch === "shopee_mall" ? "priceIdr" : "priceGbp";
          const hasPrice = (c) => typeof c[priceKey] === "number" && c[priceKey] > 0;
          // "surfaced" = candidates that could have been priced and will
          // appear in `spec.__competitor_research[ch].candidates`.
          const surfaced = scored[ch].filter(hasPrice);
          const withoutPrice = scored[ch].filter((c) => !hasPrice(c));
          const classify = (list, cls) =>
            list.filter((c) => c.matchClassification === cls).length;
          return [
            ch,
            {
              // `total` now counts candidates that actually appear in the
              // emitted spec. The pre-fix `total` included
              // classification-only rows that had no price — which caused
              // the P006 Tokopedia mismatch (3 counted, 0 surfaced).
              total: surfaced.length,
              exact: classify(surfaced, "EXACT_MATCH"),
              alternative: classify(surfaced, "COMPARABLE_ALTERNATIVE"),
              nonMatchingPack: classify(surfaced, "NON_MATCHING_PACK_QUANTITY"),
              insufficient: classify(surfaced, "INSUFFICIENT_EVIDENCE"),
              conflicting: classify(surfaced, "CONFLICTING_SPECIFICATIONS"),
              picked: picked[ch].primary ? 1 : 0,
              alternatives: picked[ch].alternatives.length,
              // Evidence preservation · owner rule 2026-12-02: found-but-
              // unpriced candidates are still real research results.
              // Never discard, but never let them be mistaken for surfaced
              // candidates either.
              withoutPrice: withoutPrice.length,
              withoutPriceBreakdown: {
                exact: classify(withoutPrice, "EXACT_MATCH"),
                alternative: classify(withoutPrice, "COMPARABLE_ALTERNATIVE"),
                nonMatchingPack: classify(withoutPrice, "NON_MATCHING_PACK_QUANTITY"),
                insufficient: classify(withoutPrice, "INSUFFICIENT_EVIDENCE"),
                conflicting: classify(withoutPrice, "CONFLICTING_SPECIFICATIONS"),
              },
              rawScored: scored[ch].length,
            },
          ];
        }),
      ),
      picked,
    },
  };
}

// CLI: `node discovery/rank-and-emit.mjs <SKU>`  → emit one SKU.
//      `node discovery/rank-and-emit.mjs`        → emit every SKU with a raw file.
const SKUS = ["XRTB-P001", "XRTB-P003", "XRTB-P005", "XRTB-P006", "XRTB-P007"];

function emitSingleSku(sku) {
  const raw = path.join(__dirname, "raw-candidates", `${sku}.json`);
  if (!existsSync(raw)) {
    console.log(`SKIP ${sku} · no raw candidates file at ${raw}`);
    return null;
  }
  const data = JSON.parse(readFileSync(raw, "utf8"));
  const out = emitCompetitorResearch(data);
  const outPath = path.join(__dirname, "emitted", `${sku}.competitor-research.json`);
  writeFileSync(outPath, JSON.stringify(out, null, 2), "utf8");
  console.log(`EMIT ${sku} → ${outPath}`);
  return out;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const only = process.argv[2];
  const skus = only ? [only] : SKUS;
  for (const s of skus) emitSingleSku(s);
}
