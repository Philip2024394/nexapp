"use client";

// src/components/nex-native/hq/pricing-opportunity-panel.tsx
//
// Cycle 6+ · owner-sealed 2026-12-02 · Phase E2 integration.
// Supersedes the Cycle-6 v2 panel while preserving ALL existing
// `data-nex-hq-pricing-*` data-attrs so the existing Playwright evidence
// (tests/e2e-hq-catalogue-c6/hq-pricing-opportunity-panel.spec.ts) keeps
// passing unchanged.
//
// New surface elements · Cycle 6+ five final improvements:
//
//   · Decision summary ribbon (top) · one of six recommendations from
//     `computeDecisionSummary` — BUYING OPPORTUNITY / GOOD SUPPLIER —
//     SAMPLE REQUIRED / COMPETITIVE — READY FOR ADMIN REVIEW / PRICE TOO
//     HIGH / QUALITY CHECK REQUIRED / RESEARCH INCOMPLETE. Shows the
//     one-sentence reason admin reads before acting.
//
//   · Pricing verdict pill (right of ribbon) · four-state verdict from
//     `computePricingVerdict` — Competitive / Review price / Unprofitable
//     / Insufficient data. A `PROMO` chip is appended when the benchmark
//     candidate itself is a live time-limited promotion so admin never
//     anchors on a disappearing deal.
//
//   · Channel-£price buttons · each competitor tile labels the heading
//     as "Amazon £2.45" / "Shopee Mall £1.25" style so admin can see the
//     found price inline with the channel name. Brand colour is applied
//     to the button via `MARKETPLACE_BRAND`.
//
//   · Freshness chip · `computeFreshnessState` drives a per-tile chip:
//     FRESH is silent, AGING amber, STALE red. Stale candidates are
//     already excluded from the benchmark upstream; the chip tells the
//     admin WHY a known candidate might not be driving the verdict.
//
//   · X-Rated tile margin block · markup % AND gross margin % AND gross
//     profit £. The owner-sealed example:
//       landed £10.00 · sell £14.50
//       → gross profit £4.50 · markup 45 % · gross margin 31.03 %.
//
// Hard rules preserved from v2:
//   · 45 % markup is ALWAYS computed from the approved landed cost
//     (never from a competitor price).
//   · This component NEVER mutates `nex_product.price_pence` — it only
//     surfaces a recommendation for admin review.
//   · PROVISIONAL badge mandatory when landed cost is incomplete.
//   · COMPARISON PENDING mandatory when the UK benchmark is null · a
//     missing delta is shown as "—", NEVER fabricated.
//   · Shopee Mall / Tokopedia convert IDR → GBP via the recorded FX
//     rate · null fx → native IDR only + COMPARISON PENDING.
//
// HQ-only · must never be imported on a customer-facing surface.

import * as React from "react";
import { HQ, MARKETPLACE_BRAND } from "./hq-palette";
import {
  deriveGrossMarginPct,
  deriveGrossProfitPence,
} from "@/lib/nex-native/landed-cost/markup";
import {
  DEFAULT_MARKUP_PCT,
  type LandedCostRecord,
} from "@/lib/nex-native/landed-cost/types";
import type {
  CompetitorCandidate,
  CompetitorEntry,
  CompetitorResearch,
} from "@/lib/nex-native/competitor-research/types";
import {
  computeFreshnessState,
  computeUkBenchmark,
  convertIdrPenceToGbpPence,
  entryDeliveredPence,
  pickChannelBenchmarkCandidate,
  type FreshnessState,
  type UkBenchmark,
} from "@/lib/nex-native/competitor-research/benchmark";
import {
  computePricingVerdict,
  type PricingVerdict,
  VERDICT_LABEL,
} from "@/lib/nex-native/pricing-verdict/compute";
import {
  computeDecisionSummary,
  decisionColourTone,
  type DecisionRecommendation,
  type QualityGateState,
} from "@/lib/nex-native/decision-summary/compute";

/* --------------------------------------------------------------------- */
/* Styling tokens                                                         */
/* --------------------------------------------------------------------- */

const VERDICT_STYLE: Record<
  PricingVerdict,
  { bg: string; fg: string; border: string }
> = {
  competitive: { bg: HQ.passBg, fg: HQ.passFg, border: HQ.passBorder },
  review_price: { bg: HQ.reviewBg, fg: HQ.reviewFg, border: HQ.reviewBorder },
  unprofitable: { bg: HQ.missingBg, fg: HQ.missingFg, border: HQ.missingBorder },
  insufficient_data: {
    bg: HQ.unknownBg,
    fg: HQ.unknownFg,
    border: HQ.unknownBorder,
  },
};

const DECISION_TONE_STYLE: Record<
  ReturnType<typeof decisionColourTone>,
  { bg: string; fg: string; border: string }
> = {
  positive: { bg: HQ.passBg, fg: HQ.passFg, border: HQ.passBorder },
  neutral: { bg: HQ.reviewBg, fg: HQ.reviewFg, border: HQ.reviewBorder },
  caution: { bg: HQ.provisionalBg, fg: HQ.provisionalFg, border: HQ.provisionalBorder },
  warning: { bg: HQ.missingBg, fg: HQ.missingFg, border: HQ.missingBorder },
  unknown: { bg: HQ.unknownBg, fg: HQ.unknownFg, border: HQ.unknownBorder },
};

const FRESHNESS_STYLE: Record<
  Exclude<FreshnessState, "fresh">,
  { bg: string; fg: string; border: string; label: string }
> = {
  aging: {
    bg: HQ.provisionalBg,
    fg: HQ.provisionalFg,
    border: HQ.provisionalBorder,
    label: "AGING",
  },
  stale: {
    bg: HQ.missingBg,
    fg: HQ.missingFg,
    border: HQ.missingBorder,
    label: "STALE",
  },
  unknown: {
    bg: HQ.unknownBg,
    fg: HQ.unknownFg,
    border: HQ.unknownBorder,
    label: "DATE UNKNOWN",
  },
};

/* --------------------------------------------------------------------- */
/* Formatters                                                             */
/* --------------------------------------------------------------------- */

function formatGbp(pence: number | null): string {
  if (pence === null || !Number.isFinite(pence)) return "—";
  return new Intl.NumberFormat("en-GB", {
    style: "currency",
    currency: "GBP",
  }).format(pence / 100);
}

function formatIdr(subUnits: number | null): string {
  if (subUnits === null || !Number.isFinite(subUnits)) return "—";
  const whole = Math.round(subUnits / 100);
  return `Rp ${new Intl.NumberFormat("en-GB").format(whole)}`;
}

/* --------------------------------------------------------------------- */
/* Props                                                                   */
/* --------------------------------------------------------------------- */

export interface PricingOpportunityPanelProps {
  readonly productId: string;
  readonly landed: LandedCostRecord;
  readonly actualPricePence: number | null;
  readonly research: CompetitorResearch;
  /** Quality-gate state from the per-product quality breakdown. Default
   *  `null` — treated as "not yet evaluated", which downgrades the
   *  decision summary to QUALITY CHECK REQUIRED. */
  readonly qualityGate?: QualityGateState;
  /** Compliance cleared · null = unknown · false = failed · true = passed. */
  readonly complianceCleared?: boolean | null;
  /** Trademark cleared · same shape. */
  readonly trademarkCleared?: boolean | null;
  /** Sample tested · same shape. */
  readonly sampleTested?: boolean | null;
  /** Phase F2 · Supplier research outcome. `null` = unknown, `false` =
   *  researched and failed, `true` = verified. Only `true` permits a
   *  BUYING_OPPORTUNITY recommendation. */
  readonly supplierVerified?: boolean | null;
  /** Reference date for freshness + promotion-end comparisons.
   *  Injectable so tests can pin the boundary deterministically. */
  readonly now?: Date;
}

/* --------------------------------------------------------------------- */
/* Panel                                                                   */
/* --------------------------------------------------------------------- */

export function PricingOpportunityPanel(
  props: PricingOpportunityPanelProps,
): React.JSX.Element {
  const {
    landed,
    actualPricePence,
    research,
    qualityGate = null,
    complianceCleared = null,
    trademarkCleared = null,
    sampleTested = null,
    supplierVerified = null,
    now,
  } = props;

  // "Approved landed cost" = cost is present AND not provisional.
  const landedApproved =
    landed.landedUnitCostPence !== null && !landed.isProvisional;
  const markupPct = Number.isFinite(landed.markupPct)
    ? landed.markupPct
    : DEFAULT_MARKUP_PCT;

  // Recommended price ALWAYS derives from approved landed cost.
  const recommendedPence = landedApproved
    ? Math.round(landed.landedUnitCostPence! * (1 + markupPct / 100))
    : null;

  const actualVsRecommendedDelta =
    recommendedPence !== null && actualPricePence !== null
      ? actualPricePence - recommendedPence
      : null;

  // Benchmark + verdict + decision via the new modules.
  const benchmark = computeUkBenchmark(research, now);
  const verdictResult = computePricingVerdict({
    landedCostPence: landed.landedUnitCostPence,
    recommendedPricePence: recommendedPence,
    research,
    now,
  });
  const decision = computeDecisionSummary({
    landedCostPence: landed.landedUnitCostPence,
    isLandedProvisional: landed.isProvisional,
    recommendedPricePence: recommendedPence,
    research,
    qualityGate,
    complianceCleared,
    trademarkCleared,
    sampleTested,
    supplierVerified,
    now,
  });

  const verdict = verdictResult.verdict;
  const verdictStyle = VERDICT_STYLE[verdict];
  const decisionStyle = DECISION_TONE_STYLE[decisionColourTone(decision.recommendation)];

  // X-Rated tile margin figures.
  const grossProfitPence = deriveGrossProfitPence(
    recommendedPence,
    landed.landedUnitCostPence,
  );
  const grossMarginPct = deriveGrossMarginPct(
    recommendedPence,
    landed.landedUnitCostPence,
  );

  const deltaPence =
    recommendedPence !== null && benchmark !== null
      ? recommendedPence - benchmark.deliveredPence
      : null;

  return (
    <section
      data-nex-hq-pricing-opportunity-panel
      data-nex-product-id={props.productId}
      data-nex-hq-pricing-verdict={verdict}
      data-nex-hq-pricing-decision={decision.recommendation}
      data-nex-hq-pricing-benchmark-channel={benchmark?.channel ?? "none"}
      data-nex-hq-pricing-benchmark-pence={
        benchmark ? String(benchmark.deliveredPence) : "null"
      }
      data-nex-hq-pricing-promo-active={
        verdictResult.promotionActive ? "true" : "false"
      }
      aria-label="Pricing opportunity"
      style={{
        marginTop: 6,
        padding: "10px 12px",
        borderRadius: 8,
        border: `1px solid ${HQ.border}`,
        background: HQ.bgSurface,
        display: "flex",
        flexDirection: "column",
        gap: 10,
      }}
    >
      {/* Decision summary ribbon · owner-sealed 1-of-6 recommendation. */}
      <div
        data-nex-hq-pricing-decision-ribbon
        data-nex-hq-pricing-decision-recommendation={decision.recommendation}
        style={{
          padding: "6px 10px",
          borderRadius: 6,
          background: decisionStyle.bg,
          color: decisionStyle.fg,
          border: `1px solid ${decisionStyle.border}`,
          display: "flex",
          flexDirection: "column",
          gap: 2,
        }}
      >
        <span
          style={{
            fontSize: 11,
            fontWeight: 800,
            letterSpacing: "0.08em",
            textTransform: "uppercase",
          }}
        >
          {decision.label}
        </span>
        <span
          data-nex-hq-pricing-decision-reason
          style={{ fontSize: 11, fontWeight: 500, lineHeight: 1.35 }}
        >
          {decision.reason}
        </span>
      </div>

      {/* Header row · title + verdict pill + optional promo chip. */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 8,
          flexWrap: "wrap",
        }}
      >
        <span
          style={{
            fontSize: 10,
            fontWeight: 700,
            letterSpacing: "0.12em",
            textTransform: "uppercase",
            color: HQ.inkDim,
          }}
        >
          Pricing opportunity
        </span>
        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <span
            data-nex-hq-pricing-verdict-pill
            style={{
              padding: "3px 10px",
              borderRadius: 999,
              fontSize: 10.5,
              fontWeight: 700,
              letterSpacing: "0.04em",
              textTransform: "uppercase",
              background: verdictStyle.bg,
              color: verdictStyle.fg,
              border: `1px solid ${verdictStyle.border}`,
            }}
          >
            {VERDICT_LABEL[verdict]}
          </span>
          {verdictResult.promotionActive ? (
            <span
              data-nex-hq-pricing-promo-chip
              title={
                verdictResult.promotionEndsAt
                  ? `Promo ends ${verdictResult.promotionEndsAt}`
                  : "Benchmark candidate is a promo"
              }
              style={{
                padding: "2px 8px",
                borderRadius: 999,
                fontSize: 9.5,
                fontWeight: 700,
                letterSpacing: "0.1em",
                textTransform: "uppercase",
                background: HQ.provisionalBg,
                color: HQ.provisionalFg,
                border: `1px solid ${HQ.provisionalBorder}`,
              }}
            >
              PROMO
            </span>
          ) : null}
        </div>
      </div>

      {/* Primary row · 4 GBP tiles. */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(4, minmax(0, 1fr))",
          gap: 8,
        }}
      >
        <XratedColumn
          recommendedPence={recommendedPence}
          actualPricePence={actualPricePence}
          actualVsRecommendedDelta={actualVsRecommendedDelta}
          markupPct={markupPct}
          grossProfitPence={grossProfitPence}
          grossMarginPct={grossMarginPct}
          isProvisional={!landedApproved}
        />
        <GbpCompetitorColumn
          heading="Amazon UK"
          brandLabel="Amazon"
          attr="amazon"
          entry={research.amazon}
          benchmark={benchmark}
          now={now}
        />
        <GbpCompetitorColumn
          heading="eBay UK"
          brandLabel="eBay"
          attr="ebay"
          entry={research.ebay}
          benchmark={benchmark}
          now={now}
        />
        <LandedColumn
          landedPence={landed.landedUnitCostPence}
          isProvisional={!landedApproved}
        />
      </div>

      {/* Secondary row · 2 IDR tiles · GBP equivalent via recorded FX. */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
          gap: 8,
        }}
      >
        <IdrCompetitorColumn
          heading="Shopee Mall"
          brandLabel="Shopee Mall"
          attr="shopee_mall"
          entry={research.shopeeMall}
          fxRatePerGbp={research.fx.ratePerGbp}
          benchmark={benchmark}
          now={now}
        />
        <IdrCompetitorColumn
          heading="Tokopedia"
          brandLabel="Tokopedia"
          attr="tokopedia"
          entry={research.tokopedia}
          fxRatePerGbp={research.fx.ratePerGbp}
          benchmark={benchmark}
          now={now}
        />
      </div>

      {/* Delta summary row · X-Rated vs UK benchmark. */}
      {recommendedPence !== null && benchmark !== null && deltaPence !== null ? (
        <div
          data-nex-hq-pricing-delta
          data-nex-hq-pricing-delta-channel={benchmark.channel}
          data-nex-hq-pricing-delta-pence={String(deltaPence)}
          style={deltaRowStyle()}
        >
          <span style={{ color: HQ.inkDim }}>X-Rated</span>
          <span style={{ color: HQ.inkPrimary, fontWeight: 600 }}>
            {formatGbp(recommendedPence)}
          </span>
          <span style={{ color: HQ.inkDim }}>vs {benchmark.heading}</span>
          <span style={{ color: HQ.inkPrimary, fontWeight: 600 }}>
            {formatGbp(benchmark.deliveredPence)}
          </span>
          <span style={{ color: HQ.inkDim }}>→</span>
          <DeltaBadge deltaPence={deltaPence} />
        </div>
      ) : recommendedPence !== null && benchmark === null ? (
        <div data-nex-hq-pricing-delta-pending style={deltaRowStyle()}>
          <span style={{ color: HQ.inkDim }}>X-Rated</span>
          <span style={{ color: HQ.inkPrimary, fontWeight: 600 }}>
            {formatGbp(recommendedPence)}
          </span>
          <span style={{ color: HQ.inkDim }}>vs UK benchmark</span>
          <ComparisonPendingBadge />
        </div>
      ) : null}
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Columns                                                             */
/* ------------------------------------------------------------------ */

function XratedColumn({
  recommendedPence,
  actualPricePence,
  actualVsRecommendedDelta,
  markupPct,
  grossProfitPence,
  grossMarginPct,
  isProvisional,
}: {
  recommendedPence: number | null;
  actualPricePence: number | null;
  actualVsRecommendedDelta: number | null;
  markupPct: number;
  grossProfitPence: number | null;
  grossMarginPct: number | null;
  isProvisional: boolean;
}): React.JSX.Element {
  return (
    <div
      data-nex-hq-pricing-xrated-column
      style={columnStyle(HQ.bgTile, HQ.borderStrong)}
    >
      <ColumnHeading>X-Rated</ColumnHeading>
      <span
        data-nex-hq-pricing-xrated-recommended
        data-nex-hq-pricing-xrated-recommended-pence={
          recommendedPence === null ? "null" : String(recommendedPence)
        }
        style={{
          color: HQ.accent,
          fontWeight: 700,
          fontSize: 16,
          letterSpacing: "0.01em",
        }}
      >
        {isProvisional ? "—" : formatGbp(recommendedPence)}
      </span>
      {isProvisional ? (
        <span
          data-nex-hq-pricing-xrated-provisional
          style={provisionalBadgeStyle()}
        >
          PROVISIONAL
        </span>
      ) : (
        <>
          <span style={subLabelStyle()}>
            +{markupPct.toFixed(0)}% markup
          </span>
          {grossMarginPct !== null ? (
            <span
              data-nex-hq-pricing-xrated-gross-margin-pct={String(grossMarginPct)}
              style={{
                ...subLabelStyle(),
                color: HQ.inkBody,
                fontWeight: 600,
              }}
            >
              {grossMarginPct.toFixed(2)}% margin
            </span>
          ) : null}
          {grossProfitPence !== null ? (
            <span
              data-nex-hq-pricing-xrated-gross-profit-pence={String(grossProfitPence)}
              style={{
                ...subLabelStyle(),
                color: HQ.inkBody,
              }}
            >
              {formatGbp(grossProfitPence)} profit / piece
            </span>
          ) : null}
        </>
      )}
      {actualPricePence !== null && recommendedPence !== null ? (
        <span
          data-nex-hq-pricing-xrated-actual-vs-recommended
          data-nex-hq-pricing-xrated-actual-pence={String(actualPricePence)}
          style={{
            ...subLabelStyle(),
            color:
              actualVsRecommendedDelta === null
                ? HQ.inkMuted
                : actualVsRecommendedDelta === 0
                ? HQ.inkDim
                : Math.abs(actualVsRecommendedDelta) /
                    Math.max(recommendedPence, 1) <
                  0.01
                ? HQ.inkDim
                : HQ.reviewFg,
          }}
          title={
            actualVsRecommendedDelta !== null && actualVsRecommendedDelta !== 0
              ? "Actual sell price differs from the recommended price. The card never auto-changes the sell price."
              : undefined
          }
        >
          Actual {formatGbp(actualPricePence)}
        </span>
      ) : null}
    </div>
  );
}

function GbpCompetitorColumn({
  heading,
  brandLabel,
  attr,
  entry,
  benchmark,
  now,
}: {
  heading: string;
  brandLabel: string;
  attr: "amazon" | "ebay";
  entry: CompetitorEntry;
  benchmark: UkBenchmark | null;
  now?: Date;
}): React.JSX.Element {
  // Prefer the benchmark-picked candidate (which already respects
  // match-quality, freshness and availability rules).
  const picked = pickChannelBenchmarkCandidate(entry, now);
  const delivered =
    picked !== null
      ? deliveredPenceFor(picked)
      : entry.currency === null || entry.currency === "GBP"
      ? entryDeliveredPence(entry)
      : null;
  const listing =
    picked?.pricePence ??
    (entry.currency === null || entry.currency === "GBP" ? entry.pricePence : null);
  const hasPrice = listing !== null;
  const effectiveLabel =
    delivered !== null ? formatGbp(delivered) : hasPrice ? formatGbp(listing) : "—";

  // Freshness drives the per-tile chip. Sampled from the picked candidate
  // when one exists; otherwise unknown · entries without candidates have
  // no `checkedAt` timestamp on the top-level shape.
  const freshnessSource: string | null = picked?.checkedAt ?? null;
  const freshness = computeFreshnessState(freshnessSource, now);

  // Sub-label per channel · 3 states.
  let subLabel: string;
  if (entry.matchQuality === "no_match") {
    subLabel = "Not listed";
  } else if (!hasPrice) {
    subLabel = "Research pending";
  } else {
    const parts: string[] = ["Normal listing price"];
    const dm = picked?.deliveryMode ?? entry.deliveryMode;
    const dc = picked?.deliveryChargePence ?? entry.deliveryChargePence;
    if (dm === "included") parts.push("inc. delivery");
    else if (dm === "additional")
      parts.push(
        dc !== null ? `+ ${formatGbp(dc)} delivery` : "+ delivery",
      );
    else parts.push("delivery unknown");
    subLabel = parts.join(" · ");
  }

  // Bracket delta vs UK benchmark.
  const isBenchmarkThisChannel =
    benchmark !== null &&
    (attr === "amazon"
      ? benchmark.channel === "amazon"
      : benchmark.channel === "ebay") &&
    delivered !== null &&
    delivered === benchmark.deliveredPence;

  const tileDelta =
    delivered !== null && benchmark !== null
      ? delivered - benchmark.deliveredPence
      : null;

  const brand = MARKETPLACE_BRAND[attr];

  return (
    <div
      data-nex-hq-pricing-competitor-column
      data-nex-hq-pricing-competitor-channel={attr}
      style={columnStyle(HQ.bgTile, HQ.border)}
    >
      <ChannelPriceButton
        brandLabel={brandLabel}
        priceLabel={hasPrice ? formatGbp(delivered ?? listing) : null}
        brand={brand}
      />
      <ColumnHeading>{heading}</ColumnHeading>
      <span
        {...{ [`data-nex-hq-pricing-${attr}-effective`]: "true" }}
        data-nex-hq-pricing-competitor-effective-pence={
          delivered !== null
            ? String(delivered)
            : listing !== null
            ? String(listing)
            : "null"
        }
        style={{
          color: hasPrice ? HQ.inkPrimary : HQ.inkMuted,
          fontWeight: 700,
          fontSize: 16,
          letterSpacing: "0.01em",
        }}
      >
        {effectiveLabel}
      </span>
      <span data-nex-hq-pricing-competitor-sublabel style={subLabelStyle()}>
        {subLabel}
      </span>
      <FreshnessChip state={freshness} />
      {isBenchmarkThisChannel ? (
        <span
          data-nex-hq-pricing-competitor-cheapest
          style={cheapestPillStyle()}
        >
          CHEAPEST
        </span>
      ) : tileDelta !== null ? (
        <TileDeltaBadge
          deltaPence={tileDelta}
          dataAttr="data-nex-hq-pricing-competitor-tile-delta-pence"
        />
      ) : benchmark === null && hasPrice ? (
        <ComparisonPendingBadge />
      ) : null}
    </div>
  );
}

function IdrCompetitorColumn({
  heading,
  brandLabel,
  attr,
  entry,
  fxRatePerGbp,
  benchmark,
  now,
}: {
  heading: string;
  brandLabel: string;
  attr: "shopee_mall" | "tokopedia";
  entry: CompetitorEntry;
  fxRatePerGbp: number | null;
  benchmark: UkBenchmark | null;
  now?: Date;
}): React.JSX.Element {
  const idrSubunits = entry.pricePence;
  const deliveredIdr = entryDeliveredPence(entry);
  const idrForConversion = deliveredIdr ?? idrSubunits;
  const gbpEquivalent =
    idrForConversion !== null && fxRatePerGbp !== null
      ? convertIdrPenceToGbpPence(idrForConversion, {
          ratePerGbp: fxRatePerGbp,
          fromCurrency: "IDR",
          toCurrency: "GBP",
          source: null,
          recordedAt: null,
        })
      : null;

  const hasIdr = idrSubunits !== null;
  const brand = MARKETPLACE_BRAND[attr];

  // Freshness comes from the picked candidate · entries without a
  // candidate shortlist have no top-level `checkedAt` to read.
  const picked = pickChannelBenchmarkCandidate(entry, now);
  const freshness = computeFreshnessState(picked?.checkedAt ?? null, now);

  let subLabel: string;
  if (entry.matchQuality === "no_match") {
    subLabel = "Not listed";
  } else if (!hasIdr) {
    subLabel = "Research pending";
  } else if (fxRatePerGbp === null) {
    subLabel = "FX pending · native IDR only";
  } else {
    const parts: string[] = [];
    if (entry.deliveryMode === "included") parts.push("inc. delivery");
    else if (entry.deliveryMode === "additional")
      parts.push(
        entry.deliveryChargePence !== null
          ? `+ ${formatIdr(entry.deliveryChargePence)} delivery`
          : "+ delivery",
      );
    else parts.push("delivery unknown");
    subLabel = parts.join(" · ");
  }

  const tileDelta =
    gbpEquivalent !== null && benchmark !== null
      ? gbpEquivalent - benchmark.deliveredPence
      : null;

  return (
    <div
      data-nex-hq-pricing-competitor-column
      data-nex-hq-pricing-competitor-channel={attr}
      style={columnStyle(HQ.bgTile, HQ.border)}
    >
      <ChannelPriceButton
        brandLabel={brandLabel}
        priceLabel={gbpEquivalent !== null ? formatGbp(gbpEquivalent) : null}
        brand={brand}
      />
      <ColumnHeading>{heading}</ColumnHeading>
      <span
        data-nex-hq-pricing-competitor-native
        data-nex-hq-pricing-competitor-native-currency="IDR"
        data-nex-hq-pricing-competitor-native-subunits={
          idrSubunits === null ? "null" : String(idrSubunits)
        }
        style={{
          color: hasIdr ? HQ.inkPrimary : HQ.inkMuted,
          fontWeight: 700,
          fontSize: 15,
          letterSpacing: "0.01em",
        }}
      >
        {formatIdr(idrSubunits)}
      </span>
      {gbpEquivalent !== null ? (
        <span
          data-nex-hq-pricing-competitor-gbp-equivalent
          data-nex-hq-pricing-competitor-gbp-equivalent-pence={String(gbpEquivalent)}
          style={{
            color: HQ.inkBody,
            fontSize: 12.5,
            fontWeight: 600,
          }}
        >
          {formatGbp(gbpEquivalent)} GBP
        </span>
      ) : null}
      <span data-nex-hq-pricing-competitor-sublabel style={subLabelStyle()}>
        {subLabel}
      </span>
      <FreshnessChip state={freshness} />
      {tileDelta !== null ? (
        <TileDeltaBadge
          deltaPence={tileDelta}
          dataAttr="data-nex-hq-pricing-competitor-tile-delta-pence"
        />
      ) : hasIdr && (benchmark === null || fxRatePerGbp === null) ? (
        <ComparisonPendingBadge />
      ) : null}
    </div>
  );
}

function LandedColumn({
  landedPence,
  isProvisional,
}: {
  landedPence: number | null;
  isProvisional: boolean;
}): React.JSX.Element {
  return (
    <div
      data-nex-hq-pricing-landed-column
      style={columnStyle(HQ.bgTile, HQ.border)}
    >
      <ColumnHeading>Landed cost</ColumnHeading>
      <span
        data-nex-hq-pricing-landed-approved
        data-nex-hq-pricing-landed-pence={
          landedPence === null ? "null" : String(landedPence)
        }
        style={{
          color: landedPence === null ? HQ.inkMuted : HQ.inkPrimary,
          fontWeight: 700,
          fontSize: 16,
          letterSpacing: "0.01em",
        }}
      >
        {formatGbp(landedPence)}
      </span>
      {isProvisional ? (
        <span
          data-nex-hq-pricing-landed-provisional
          style={provisionalBadgeStyle()}
        >
          PROVISIONAL
        </span>
      ) : (
        <span style={subLabelStyle()}>Approved cost</span>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Small bits                                                          */
/* ------------------------------------------------------------------ */

/** Local helper mirroring `deliveredPence(candidate)` from the benchmark
 *  module · kept inline so the panel does not import a private helper. */
function deliveredPenceFor(c: CompetitorCandidate): number | null {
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

function ChannelPriceButton({
  brandLabel,
  priceLabel,
  brand,
}: {
  brandLabel: string;
  priceLabel: string | null;
  brand: (typeof MARKETPLACE_BRAND)[keyof typeof MARKETPLACE_BRAND];
}): React.JSX.Element {
  return (
    <span
      data-nex-hq-pricing-channel-price-button
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 6,
        padding: "3px 8px",
        borderRadius: 6,
        background: brand.solidBg,
        color: brand.solidFg,
        border: `1px solid ${brand.solidBorder}`,
        fontSize: 11,
        fontWeight: 700,
        alignSelf: "flex-start",
        letterSpacing: "0.01em",
      }}
    >
      <span>{brandLabel}</span>
      <span style={{ opacity: 0.95 }}>{priceLabel ?? "—"}</span>
    </span>
  );
}

function FreshnessChip({
  state,
}: {
  state: FreshnessState;
}): React.JSX.Element | null {
  if (state === "fresh") return null;
  const style = FRESHNESS_STYLE[state];
  return (
    <span
      data-nex-hq-pricing-competitor-freshness
      data-nex-hq-pricing-competitor-freshness-state={state}
      style={{
        padding: "1px 6px",
        borderRadius: 4,
        fontSize: 9.5,
        fontWeight: 700,
        letterSpacing: "0.1em",
        background: style.bg,
        color: style.fg,
        border: `1px solid ${style.border}`,
        alignSelf: "flex-start",
        textTransform: "uppercase",
      }}
    >
      {style.label}
    </span>
  );
}

function DeltaBadge({ deltaPence }: { deltaPence: number }): React.JSX.Element {
  const cheaper = deltaPence < 0;
  const same = deltaPence === 0;
  const bg = same ? HQ.unknownBg : cheaper ? HQ.passBg : HQ.missingBg;
  const fg = same ? HQ.unknownFg : cheaper ? HQ.passFg : HQ.missingFg;
  const border = same
    ? HQ.unknownBorder
    : cheaper
    ? HQ.passBorder
    : HQ.missingBorder;
  const abs = Math.abs(deltaPence);
  const label = same
    ? "= same price"
    : cheaper
    ? `−${formatGbp(abs)} cheaper`
    : `+${formatGbp(abs)} dearer`;
  return (
    <span
      style={{
        padding: "2px 8px",
        borderRadius: 999,
        fontSize: 11,
        fontWeight: 700,
        background: bg,
        color: fg,
        border: `1px solid ${border}`,
      }}
    >
      {label}
    </span>
  );
}

function TileDeltaBadge({
  deltaPence,
  dataAttr,
}: {
  deltaPence: number;
  dataAttr: string;
}): React.JSX.Element {
  const cheaper = deltaPence < 0;
  const same = deltaPence === 0;
  const bg = same ? HQ.unknownBg : cheaper ? HQ.passBg : HQ.missingBg;
  const fg = same ? HQ.unknownFg : cheaper ? HQ.passFg : HQ.missingFg;
  const border = same
    ? HQ.unknownBorder
    : cheaper
    ? HQ.passBorder
    : HQ.missingBorder;
  const abs = Math.abs(deltaPence);
  const label = same
    ? "= benchmark"
    : cheaper
    ? `(−${formatGbp(abs)})`
    : `(+${formatGbp(abs)})`;
  return (
    <span
      {...{ [dataAttr]: String(deltaPence) }}
      style={{
        padding: "1px 6px",
        borderRadius: 4,
        fontSize: 10.5,
        fontWeight: 700,
        background: bg,
        color: fg,
        border: `1px solid ${border}`,
        alignSelf: "flex-start",
      }}
    >
      {label}
    </span>
  );
}

function ComparisonPendingBadge(): React.JSX.Element {
  return (
    <span
      data-nex-hq-pricing-comparison-pending
      style={{
        padding: "1px 6px",
        borderRadius: 4,
        fontSize: 9.5,
        fontWeight: 700,
        letterSpacing: "0.1em",
        background: HQ.unknownBg,
        color: HQ.unknownFg,
        border: `1px solid ${HQ.unknownBorder}`,
        alignSelf: "flex-start",
        textTransform: "uppercase",
      }}
    >
      COMPARISON PENDING
    </span>
  );
}

function cheapestPillStyle(): React.CSSProperties {
  return {
    padding: "1px 6px",
    borderRadius: 4,
    fontSize: 9.5,
    fontWeight: 700,
    letterSpacing: "0.1em",
    background: HQ.passBg,
    color: HQ.passFg,
    border: `1px solid ${HQ.passBorder}`,
    alignSelf: "flex-start",
    textTransform: "uppercase",
  };
}

function ColumnHeading({
  children,
}: {
  children: React.ReactNode;
}): React.JSX.Element {
  return (
    <span
      style={{
        fontSize: 9.5,
        fontWeight: 700,
        letterSpacing: "0.12em",
        textTransform: "uppercase",
        color: HQ.inkDim,
      }}
    >
      {children}
    </span>
  );
}

function columnStyle(bg: string, border: string): React.CSSProperties {
  return {
    padding: "8px 10px",
    borderRadius: 6,
    border: `1px solid ${border}`,
    background: bg,
    display: "flex",
    flexDirection: "column",
    gap: 4,
    minWidth: 0,
  };
}

function subLabelStyle(): React.CSSProperties {
  return {
    fontSize: 10.5,
    color: HQ.inkDim,
    lineHeight: 1.3,
  };
}

function provisionalBadgeStyle(): React.CSSProperties {
  return {
    display: "inline-block",
    padding: "1px 6px",
    borderRadius: 4,
    fontSize: 9.5,
    fontWeight: 700,
    letterSpacing: "0.1em",
    background: HQ.provisionalBg,
    color: HQ.provisionalFg,
    border: `1px solid ${HQ.provisionalBorder}`,
    alignSelf: "flex-start",
  };
}

function deltaRowStyle(): React.CSSProperties {
  return {
    fontSize: 11.5,
    color: HQ.inkBody,
    display: "flex",
    alignItems: "center",
    gap: 6,
    flexWrap: "wrap",
  };
}
