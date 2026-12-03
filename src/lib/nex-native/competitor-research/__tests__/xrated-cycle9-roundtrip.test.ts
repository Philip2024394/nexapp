// src/lib/nex-native/competitor-research/__tests__/xrated-cycle9-roundtrip.test.ts
//
// Owner build 2026-12-02 · Option B.
//
// Loads the five emitted `CompetitorResearch` JSONB files produced by
// tests/e2e-hq-catalogue-c6/discovery/rank-and-emit.mjs for the Cycle-9
// SKUs (XRTB-P001/P003/P005/P006/P007) and proves that:
//
//   1. parseCompetitorResearch accepts the shape we emit without losing
//      the primary supplier / competitor fields.
//   2. hasAnyResearch returns true for each SKU (there is at least one
//      verified or approximate listing on at least one channel).
//   3. scrubCompetitorResearchFromSpec strips the admin-only
//      __competitor_research subkey — the round-trip of
//      parse → scrub → parse yields EMPTY_RESEARCH.
//
// No DB access, no network — pure deserialisation of local JSON.

import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  hasAnyResearch,
  parseCompetitorResearch,
  scrubCompetitorResearchFromSpec,
} from "../parse";
import { COMPETITOR_RESEARCH_SPEC_KEY, EMPTY_RESEARCH } from "../types";

const SKUS = [
  "XRTB-P001",
  "XRTB-P003",
  "XRTB-P005",
  "XRTB-P006",
  "XRTB-P007",
] as const;

const EMITTED_DIR = path.resolve(
  __dirname,
  "../../../../../tests/e2e-hq-catalogue-c6/discovery/emitted",
);

type EmittedEnvelope = {
  sku: string;
  name: string;
  spec: Record<string, unknown>;
};

function loadEmitted(sku: string): EmittedEnvelope {
  const file = path.join(EMITTED_DIR, `${sku}.competitor-research.json`);
  return JSON.parse(readFileSync(file, "utf8")) as EmittedEnvelope;
}

describe("XRTB Cycle-9 CompetitorResearch roundtrip", () => {
  for (const sku of SKUS) {
    describe(sku, () => {
      const env = loadEmitted(sku);

      it("envelope sku matches filename", () => {
        expect(env.sku).toBe(sku);
      });

      it("spec carries the admin-only __competitor_research subkey", () => {
        expect(env.spec).toHaveProperty(COMPETITOR_RESEARCH_SPEC_KEY);
      });

      it("parseCompetitorResearch narrows all four channels", () => {
        const research = parseCompetitorResearch(env.spec);
        expect(research).toBeTruthy();
        expect(research.ebay).toBeDefined();
        expect(research.amazon).toBeDefined();
        expect(research.shopeeMall).toBeDefined();
        expect(research.tokopedia).toBeDefined();
      });

      it("has at least one researched channel", () => {
        const research = parseCompetitorResearch(env.spec);
        expect(hasAnyResearch(research)).toBe(true);
      });

      it("every non-empty candidate has a well-formed HTTPS listing URL", () => {
        const research = parseCompetitorResearch(env.spec);
        for (const channel of [
          research.ebay,
          research.amazon,
          research.shopeeMall,
          research.tokopedia,
        ]) {
          for (const c of channel.candidates) {
            if (c.listingUrl !== null) {
              expect(c.listingUrl.startsWith("https://")).toBe(true);
            }
          }
        }
      });

      it("every priced candidate uses GBP pence (benchmarkable)", () => {
        const research = parseCompetitorResearch(env.spec);
        for (const channel of [
          research.ebay,
          research.amazon,
          research.shopeeMall,
          research.tokopedia,
        ]) {
          for (const c of channel.candidates) {
            if (c.pricePence !== null) {
              expect(c.currency).toBe("GBP");
              expect(c.pricePence).toBeGreaterThan(0);
            }
          }
        }
      });

      it("scrubCompetitorResearchFromSpec removes the admin subkey and returns EMPTY_RESEARCH on re-parse", () => {
        const scrubbed = scrubCompetitorResearchFromSpec(env.spec);
        expect(scrubbed).not.toHaveProperty(COMPETITOR_RESEARCH_SPEC_KEY);
        // Input must not be mutated.
        expect(env.spec).toHaveProperty(COMPETITOR_RESEARCH_SPEC_KEY);
        expect(parseCompetitorResearch(scrubbed)).toEqual(EMPTY_RESEARCH);
      });

      it("primary tokopedia pick, when present, is the cheapest exact_match of its candidate list", () => {
        const research = parseCompetitorResearch(env.spec);
        const toko = research.tokopedia;
        if (toko.candidates.length === 0 || toko.pricePence === null) return;
        const exacts = toko.candidates.filter(
          (c) =>
            c.matchClassification === "exact_match" && c.pricePence !== null,
        );
        if (exacts.length === 0) return;
        const cheapest = exacts.reduce((a, b) =>
          (a.pricePence ?? Infinity) <= (b.pricePence ?? Infinity) ? a : b,
        );
        expect(toko.pricePence).toBe(cheapest.pricePence);
      });

      /* Owner-sealed 2026-12-02 · measurement + multi-pack contract. */

      it("measurementStatus is one of the four doctrine values", () => {
        const research = parseCompetitorResearch(env.spec);
        expect([
          "weight_verified",
          "dimensions_verified",
          "estimated",
          "not_found",
        ]).toContain(research.measurementStatus);
      });

      it("every candidate measurements, when present, carries a provenance source", () => {
        const research = parseCompetitorResearch(env.spec);
        for (const channel of [
          research.ebay,
          research.amazon,
          research.shopeeMall,
          research.tokopedia,
        ]) {
          for (const c of channel.candidates) {
            if (c.measurements !== null) {
              expect(c.measurements.source).not.toBeNull();
            }
          }
        }
      });

      it("derivedMeasurements, when present, carries source='derived' and a UK sourceCandidateUrl", () => {
        const research = parseCompetitorResearch(env.spec);
        const dm = research.derivedMeasurements;
        if (dm === null) return;
        expect(dm.source).toBe("derived");
        expect(dm.sourceCandidateUrl).toMatch(/^https:\/\//);
        expect(["amazon", "ebay"]).toContain(dm.sourceMarketplace);
      });

      it("pack offers, when present, carry packQuantity > 1 and a listingUrl", () => {
        const research = parseCompetitorResearch(env.spec);
        for (const channel of [
          research.ebay,
          research.amazon,
          research.shopeeMall,
          research.tokopedia,
        ]) {
          for (const p of channel.packOffers) {
            expect(p.packQuantity).toBeGreaterThan(1);
            expect(p.listingUrl).toMatch(/^https:\/\//);
            if (p.totalPricePence !== null && p.pricePerUnitPence !== null) {
              // Per-unit price rounds within ±1 pence of total/qty.
              const expectedPerUnit = Math.round(
                p.totalPricePence / p.packQuantity,
              );
              expect(Math.abs(p.pricePerUnitPence - expectedPerUnit)).toBeLessThanOrEqual(1);
            }
          }
        }
      });
    });
  }

  it("XRTB-P006 (pack-only product) emits pack offers on at least one UK channel", () => {
    const env = loadEmitted("XRTB-P006");
    const research = parseCompetitorResearch(env.spec);
    const totalPacks =
      research.ebay.packOffers.length + research.amazon.packOffers.length;
    expect(totalPacks).toBeGreaterThan(0);
  });

  it("XRTB-P006 does NOT classify a 2-pack as an EXACT_MATCH single-unit primary", () => {
    const env = loadEmitted("XRTB-P006");
    const research = parseCompetitorResearch(env.spec);
    // Target pack = 1. No single-unit primary should sneak through on
    // Amazon or eBay (they only offer 2 / 4 / 10 packs for this SKU).
    for (const channel of [research.ebay, research.amazon]) {
      for (const c of channel.candidates) {
        if (c.matchClassification === "exact_match") {
          expect(c.packQuantity).toBe(1);
        }
      }
    }
  });
});
