// src/lib/nex-native/competitor-research/benchmark.ts
//
// Cycle 6 · owner-sealed 2026-12-02. "Cheapest verified exact match on
// Amazon UK or eBay UK" is the ONE benchmark that drives every bracket
// delta on the HQ product card.
//
// Pure functions · no I/O · safe in every runtime.
//
// Rules (owner-sealed):
//   · Only VERIFIED candidates qualify for the benchmark · approximate
//     matches, no_match and not_researched are ignored.
//   · Delivered price = listing + delivery (when known). If delivery is
//     unknown, the candidate is UNBENCHMARKABLE · it never sets the bar.
//   · Shopee Mall / Tokopedia are NOT benchmark sources. They convert
//     IDR → GBP via the recorded `FxRecord` and compare AGAINST the
//     UK benchmark · their price never becomes the benchmark itself.
//   · When no verified GBP candidate with known delivery exists, the
//     benchmark is `null` → UI must render COMPARISON PENDING for every
//     delta (owner rule: never invent a delta).
//
// This module exposes:
//   · deliveredPence(candidate) — helper used by the parser's cheapest-
//     selection AND by the benchmark here. Kept consistent.
//   · pickChannelBenchmarkCandidate(entry) — cheapest verified candidate
//     for ONE channel's shortlist (duplicates the parser's logic in
//     exported form so UI code can show "we picked this one").
//   · computeUkBenchmark(research) — the benchmark used by the card.
//   · convertIdrPenceToGbpPence(idrPence, fx) — safe FX conversion that
//     returns null when the rate is not recorded.
//   · toDeliveredGbpPence(entry, fx) — effective delivered price for
//     any channel, normalised to GBP pence, with FX applied for IDR
//     channels. Returns null when any requirement is unmet.

import type {
  CompetitorCandidate,
  CompetitorChannel,
  CompetitorEntry,
  CompetitorResearch,
  FxRecord,
  MatchClassification,
} from "./types";

/* --------------------------------------------------------------------- */
/* Freshness · Cycle 6+ improvement 4 · owner-sealed 2026-12-02.          */
/*                                                                       */
/* Owner-sealed thresholds:                                              */
/*   · ≤ 7  days  → FRESH  (no chip in UI).                              */
/*   · 8-30 days  → AGING  (amber "Refresh in N days").                  */
/*   · > 30 days  → STALE  (red  "Needs refresh before relying").        */
/*                                                                       */
/* Any candidate whose freshness is STALE OR whose `isAvailable` !== true*/
/* MUST NOT set the UK benchmark. The admin may still see it, but it is */
/* excluded from `pickChannelBenchmarkCandidate`.                        */
/* --------------------------------------------------------------------- */

export type FreshnessState = "fresh" | "aging" | "stale" | "unknown";

export const FRESH_WINDOW_DAYS = 7;
export const AGING_WINDOW_DAYS = 30;
const MS_PER_DAY = 86_400_000;

/**
 * Compute freshness state from `checkedAt` against a reference `now`.
 * Returns `unknown` when `checkedAt` is null / not parseable so the
 * UI can render a neutral state (do not invent a date).
 */
export function computeFreshnessState(
  checkedAt: string | null,
  now: Date = new Date(),
): FreshnessState {
  if (checkedAt === null) return "unknown";
  const t = Date.parse(checkedAt);
  if (!Number.isFinite(t)) return "unknown";
  const ageDays = Math.floor((now.getTime() - t) / MS_PER_DAY);
  if (ageDays < 0) return "fresh"; // clock skew · do not penalise
  if (ageDays <= FRESH_WINDOW_DAYS) return "fresh";
  if (ageDays <= AGING_WINDOW_DAYS) return "aging";
  return "stale";
}

/**
 * True when the candidate must NOT set the benchmark. Stale OR
 * explicitly marked unavailable disqualifies. Unknown freshness does
 * NOT disqualify on its own (the admin may have just captured the
 * listing without recording checkedAt).
 */
export function isDisqualifiedForBenchmark(
  c: CompetitorCandidate,
  now: Date = new Date(),
): boolean {
  if (c.isAvailable === false) return true;
  const freshness = computeFreshnessState(c.checkedAt, now);
  if (freshness === "stale") return true;
  return false;
}

/* --------------------------------------------------------------------- */

/* --------------------------------------------------------------------- */
/* Exact-match strength · Phase F2 · owner-sealed 2026-12-02 F2-3.        */
/*                                                                       */
/* Count how many of the five Cycle-6+ evidence fields are populated on  */
/* a candidate: brandModel · dimensions · material · packQuantity ·      */
/* qualitySpec. Returns 0-5. Used by the decision engine to require a    */
/* STRONG benchmark before promoting a product to BUYING_OPPORTUNITY.    */
/*                                                                       */
/* `deliveryConfirmed === false` is treated as a HARD disqualifier for   */
/* the strong-match test even if the five fields are populated · if we  */
/* cannot stand behind the delivery price, the benchmark is not strong. */
/* --------------------------------------------------------------------- */

export const STRONG_EXACT_MATCH_MIN_STRENGTH = 3;

export function exactMatchStrength(c: CompetitorCandidate): number {
  if (c.deliveryConfirmed === false) return 0;
  let strength = 0;
  if (c.brandModel !== null && c.brandModel.trim() !== "") strength += 1;
  if (c.dimensions !== null && c.dimensions.trim() !== "") strength += 1;
  if (c.material !== null && c.material.trim() !== "") strength += 1;
  if (c.packQuantity !== null && c.packQuantity > 0) strength += 1;
  if (c.qualitySpec !== null && c.qualitySpec.trim() !== "") strength += 1;
  return strength;
}

/** True when the candidate has enough evidence to be a strong benchmark
 *  (strength >= 3). Weaker candidates can still appear on the admin
 *  card and set the COMPETITIVE / REVIEW price verdict, but they must
 *  not promote a product to BUYING_OPPORTUNITY on their own. */
export function isStrongExactMatch(c: CompetitorCandidate): boolean {
  return exactMatchStrength(c) >= STRONG_EXACT_MATCH_MIN_STRENGTH;
}

/* --------------------------------------------------------------------- */
/* Critical-attributes gate · Phase F2-6 · owner-sealed 2026-12-02.       */
/*                                                                       */
/* Owner F2-6: "Three populated fields must not automatically prove an   */
/* exact match where critical product attributes conflict. Require       */
/* critical specifications to agree and record the reason for match     */
/* classification."                                                      */
/*                                                                       */
/* The strength score alone is a quantity check (3-of-5 populated). It   */
/* does not say WHICH three. A candidate whose populated fields are      */
/* `material` + `qualitySpec` + `isAvailable` still scores 2-3 but tells */
/* us nothing about pack size or model identity · and the owner's       */
/* governing example is pack-size mismatch ("£1.25 for a 10-pack is not  */
/* a benchmark against a £2.45 price for a 25-pack").                   */
/*                                                                       */
/* Critical attributes (ALL must be populated · null disqualifies):      */
/*   · brandModel   · same product identity                              */
/*   · dimensions   · same physical size                                 */
/*   · packQuantity · same count per listing (pack-size mismatch is the  */
/*                     most common silent-error case)                    */
/* --------------------------------------------------------------------- */

export const CRITICAL_MATCH_FIELDS = [
  "brandModel",
  "dimensions",
  "packQuantity",
] as const;

export function hasCriticalMatchEvidence(c: CompetitorCandidate): boolean {
  if (c.brandModel === null || c.brandModel.trim() === "") return false;
  if (c.dimensions === null || c.dimensions.trim() === "") return false;
  if (c.packQuantity === null || c.packQuantity <= 0) return false;
  return true;
}

/** Enumerate which critical attributes are still missing on a candidate.
 *  Returns an empty list when all critical attributes are populated.
 *  Used by the UI to label WHY a candidate did not qualify as a strong
 *  benchmark · the admin reads the list and either captures the missing
 *  evidence or demotes the candidate to "alternative". */
export function missingCriticalMatchFields(
  c: CompetitorCandidate,
): ReadonlyArray<(typeof CRITICAL_MATCH_FIELDS)[number]> {
  const missing: Array<(typeof CRITICAL_MATCH_FIELDS)[number]> = [];
  if (c.brandModel === null || c.brandModel.trim() === "") {
    missing.push("brandModel");
  }
  if (c.dimensions === null || c.dimensions.trim() === "") {
    missing.push("dimensions");
  }
  if (c.packQuantity === null || c.packQuantity <= 0) {
    missing.push("packQuantity");
  }
  return missing;
}

/* --------------------------------------------------------------------- */
/* Four-way match classification · owner-sealed 2026-12-02.               */
/*                                                                       */
/* Owner Req 1 · "Material and quality must be considered critical       */
/* whenever they affect the product's intended use, performance or       */
/* safety. Never promote an alternative to an exact match merely because */
/* three other fields match."                                            */
/*                                                                       */
/* `inferMatchClassification` recommends a classification from the       */
/* candidate's evidence. The admin's recorded `matchClassification` wins */
/* when set; this helper is for the "not yet classified" case + the     */
/* benchmark picker.                                                     */
/*                                                                       */
/* Rules (first match wins):                                             */
/*   1. `conflictingFields` non-empty → CONFLICTING_SPECIFICATIONS.      */
/*   2. Any always-critical field (brandModel · dimensions · packQty)    */
/*      missing → INSUFFICIENT_EVIDENCE.                                 */
/*   3. `materialIsCritical === true` AND `material === null` →          */
/*      INSUFFICIENT_EVIDENCE.                                           */
/*   4. `qualitySpecIsCritical === true` AND `qualitySpec === null` →    */
/*      INSUFFICIENT_EVIDENCE.                                           */
/*   5. Otherwise EXACT_MATCH.                                           */
/*                                                                       */
/* COMPARABLE_ALTERNATIVE is an ADMIN-RECORDED verdict only. Inference   */
/* never emits "comparable" — the admin uses the editor to label a       */
/* candidate "close enough to show, not close enough to benchmark" when  */
/* they have specific product knowledge our always-critical + criticality*/
/* flags can't capture (e.g. same-pack, same-size, but subtly different  */
/* grade of glove lining). The benchmark picker respects that recorded   */
/* verdict and excludes those candidates from setting the benchmark.     */
/* --------------------------------------------------------------------- */

export function inferMatchClassification(
  c: CompetitorCandidate,
): MatchClassification {
  // Rule 1 · recorded conflicts. Defensive against partial fixtures /
  // legacy blobs that pre-date the field (undefined treated as empty).
  const conflicts = c.conflictingFields ?? [];
  if (conflicts.length > 0) {
    return "conflicting_specifications";
  }
  // Rule 2 · always-critical identity fields (same as F2-6).
  if (!hasCriticalMatchEvidence(c)) {
    return "insufficient_evidence";
  }
  // Rule 3 · material criticality.
  if (
    c.materialIsCritical === true &&
    (c.material === null || c.material.trim() === "")
  ) {
    return "insufficient_evidence";
  }
  // Rule 4 · quality-spec criticality.
  if (
    c.qualitySpecIsCritical === true &&
    (c.qualitySpec === null || c.qualitySpec.trim() === "")
  ) {
    return "insufficient_evidence";
  }
  // Rule 5 · all gates passed · default to exact match. Admin can
  // downgrade to COMPARABLE_ALTERNATIVE manually when they know of a
  // subtle product-level difference the flags can't capture.
  return "exact_match";
}

/** Resolve the effective classification for a candidate · the admin's
 *  recorded value wins when set, otherwise the inferred one. Used by
 *  the benchmark picker and the HQ card badge. Handles both `null`
 *  (parser-normalised) and `undefined` (defensive against partial
 *  fixtures / legacy blobs that pre-date the field). */
export function effectiveMatchClassification(
  c: CompetitorCandidate,
): MatchClassification {
  if (c.matchClassification !== null && c.matchClassification !== undefined) {
    return c.matchClassification;
  }
  return inferMatchClassification(c);
}

/** Delivered price in pence for a candidate, in the candidate's own
 *  currency. Null when price absent or delivery mode unknown. */
export function deliveredPence(c: CompetitorCandidate): number | null {
  if (c.pricePence === null) return null;
  switch (c.deliveryMode) {
    case "included":
      return c.pricePence;
    case "additional":
      return c.pricePence + (c.deliveryChargePence ?? 0);
    case "unknown":
    default:
      return null;
  }
}

/** Delivered price for a top-level `CompetitorEntry` (which is already
 *  the parser-picked cheapest verified candidate when candidates exist).
 *  Null on same conditions as `deliveredPence`. */
export function entryDeliveredPence(e: CompetitorEntry): number | null {
  if (e.pricePence === null) return null;
  switch (e.deliveryMode) {
    case "included":
      return e.pricePence;
    case "additional":
      return e.pricePence + (e.deliveryChargePence ?? 0);
    case "unknown":
    default:
      return null;
  }
}

/* --------------------------------------------------------------------- */

/** Cheapest verified candidate from a single channel's shortlist. Same
 *  rule as the parser · exposed so the UI can label "picked" candidate.
 *
 *  Cycle 6+ · STALE / unavailable candidates are disqualified from the
 *  benchmark (owner rule: "Never assume yesterday's deal still exists"
 *  · 4th final improvement). The `now` parameter is injectable so
 *  tests can drive the age boundary deterministically. */
export function pickChannelBenchmarkCandidate(
  entry: CompetitorEntry,
  now: Date = new Date(),
): CompetitorCandidate | null {
  let best: CompetitorCandidate | null = null;
  let bestDelivered: number | null = null;
  for (const c of entry.candidates) {
    if (c.matchQuality !== "verified") continue;
    if (isDisqualifiedForBenchmark(c, now)) continue;
    // Owner Req 1 · admin-recorded COMPARABLE_ALTERNATIVE and
    // CONFLICTING_SPECIFICATIONS candidates stay visible on the card
    // but never anchor the bracket-delta math. INSUFFICIENT_EVIDENCE
    // candidates still set the benchmark · the downstream critical-
    // attributes gate in the decision engine demotes those products
    // to COMPETITIVE_READY_FOR_REVIEW, which is where they belong.
    const cls = effectiveMatchClassification(c);
    if (cls === "comparable_alternative") continue;
    if (cls === "conflicting_specifications") continue;
    const delivered = deliveredPence(c);
    if (delivered === null) continue;
    if (bestDelivered === null || delivered < bestDelivered) {
      best = c;
      bestDelivered = delivered;
    }
  }
  return best;
}

/* --------------------------------------------------------------------- */

export interface UkBenchmark {
  readonly channel: Extract<CompetitorChannel, "amazon" | "ebay">;
  readonly heading: "Amazon UK" | "eBay UK";
  readonly deliveredPence: number;
  /** The exact candidate picked · may be `null` when the benchmark was
   *  derived from an entry's top-level fields (legacy blob with no
   *  candidates[] but a single verified listing recorded directly). */
  readonly candidate: CompetitorCandidate | null;
}

/**
 * Compute the single UK benchmark (cheapest verified delivered price
 * on Amazon UK OR eBay UK). Returns null when neither channel has a
 * verified exact match with known delivery.
 *
 * Owner rule: "Use the cheapest verified delivered price for an exact
 * matching Amazon UK or eBay UK product as the UK benchmark."
 */
export function computeUkBenchmark(
  research: CompetitorResearch,
  now: Date = new Date(),
): UkBenchmark | null {
  const amazon = pickUkBenchmarkFor(research.amazon, "amazon", "Amazon UK", now);
  const ebay = pickUkBenchmarkFor(research.ebay, "ebay", "eBay UK", now);
  if (amazon === null && ebay === null) return null;
  if (amazon === null) return ebay;
  if (ebay === null) return amazon;
  return amazon.deliveredPence <= ebay.deliveredPence ? amazon : ebay;
}

function pickUkBenchmarkFor(
  entry: CompetitorEntry,
  channel: Extract<CompetitorChannel, "amazon" | "ebay">,
  heading: "Amazon UK" | "eBay UK",
  now: Date,
): UkBenchmark | null {
  // Prefer a candidate shortlist pick when present.
  const picked = pickChannelBenchmarkCandidate(entry, now);
  if (picked !== null) {
    const delivered = deliveredPence(picked);
    if (delivered !== null) {
      return { channel, heading, deliveredPence: delivered, candidate: picked };
    }
  }
  // Owner Req 1 · when a candidate shortlist exists but no candidate
  // qualified as EXACT_MATCH (picker returned null), do NOT fall back
  // to the top-level entry. The top-level is a parser promotion of the
  // cheapest *verified* candidate — if none of those pass the
  // classification filter, the fallback would silently re-admit a
  // comparable/conflicting listing as the benchmark. Legacy entries
  // without a shortlist are the only valid fallback path.
  if (entry.candidates.length > 0) return null;
  // Fallback: top-level entry is itself a verified listing with known
  // delivery (legacy shape before candidates[] was introduced).
  if (entry.matchQuality !== "verified") return null;
  if (entry.currency !== null && entry.currency !== "GBP") return null;
  const topDelivered = entryDeliveredPence(entry);
  if (topDelivered === null) return null;
  return {
    channel,
    heading,
    deliveredPence: topDelivered,
    candidate: null,
  };
}

/* --------------------------------------------------------------------- */

/**
 * Convert an IDR amount in pence (i.e. IDR × 100 to match the pence
 * convention — stored as integer "sub-units") to GBP pence using the
 * recorded FX rate.
 *
 * Returns null when:
 *   · idrSubunits is null / non-finite / negative, OR
 *   · the FX rate is not recorded (owner rule: never silently convert).
 *
 * `ratePerGbp` is IDR-per-1-GBP · GBP = IDR / ratePerGbp. We work in
 * sub-units for both currencies: idrSubunits / ratePerGbp = GBP pence
 * (both have ×100 scaling so the ratio is identical to IDR→GBP).
 */
export function convertIdrPenceToGbpPence(
  idrSubunits: number | null,
  fx: FxRecord,
): number | null {
  if (idrSubunits === null) return null;
  if (!Number.isFinite(idrSubunits) || idrSubunits < 0) return null;
  if (fx.ratePerGbp === null || fx.ratePerGbp <= 0) return null;
  // Both idrSubunits and the result are ×100 · ratio preserved.
  return Math.round(idrSubunits / fx.ratePerGbp);
}

/**
 * Effective delivered price for ANY channel, normalised to GBP pence.
 *
 *   · GBP channels (Amazon UK · eBay UK) → delivered GBP pence or null
 *     when delivery unknown.
 *   · IDR channels (Shopee Mall · Tokopedia) → delivered IDR sub-units
 *     converted to GBP via `fx`. Null when FX missing or delivery
 *     unknown.
 *
 * Owner rule — "Where delivery, currency or exact product matching is
 * unknown, show COMPARISON PENDING. Never invent a difference."
 */
export function toDeliveredGbpPence(
  entry: CompetitorEntry,
  fx: FxRecord,
): number | null {
  const delivered = entryDeliveredPence(entry);
  if (delivered === null) return null;
  // Currency check · treat null currency as GBP only for the UK
  // channels (caller must know whether the entry is a UK channel; we
  // decide here based on the entry's stated currency).
  if (entry.currency === null || entry.currency === "GBP") {
    return delivered;
  }
  if (entry.currency === "IDR") {
    return convertIdrPenceToGbpPence(delivered, fx);
  }
  // Any other currency → refuse until an explicit FX path exists.
  return null;
}
