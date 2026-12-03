"use client";

// src/components/nex-native/hq/landscape-product-card.tsx
//
// Cycle 6+ · owner-sealed 2026-12-02. Landscape HQ product card. Default
// layout for the HQ admin catalogue after owner directive:
//
//   "build landscape cards with only the buttons and details admin need
//    for world class details and pricing showing for all buttons etc"
//
// The card is a horizontal row with FIVE sections, left → right:
//
//   1. Identity  · image + status/pilot pills + name + SKU + category
//   2. Commercial · landed £ · X-Rated recommended £ · margin % · gross
//      profit £ (every number sourced from `landedCost`; NEVER mutated).
//   3. Marketplace · one branded button per channel labelled with its
//      cheapest verified delivered price (Amazon £2.45 / eBay £2.70 /
//      Shopee Mall £1.25 / Tokopedia £1.18). Freshness chip per button.
//   4. Decision · one-line BUYING OPPORTUNITY / COMPETITIVE / … ribbon
//      from `computeDecisionSummary` with its reason sentence.
//   5. Actions · View listing · Supplier page · Edit · Admin Details ▾
//
// "Admin Details ▾" is collapsed by default (Phase D · strip card noise).
// Expanding it reveals the full-detail child components already used in
// grid/list modes (quality-gate ribbon · competitor-research cell + inline
// editor · pricing-opportunity-panel · landed-cost editor · bulk-pricing-
// intel editor) so every `data-nex-hq-*` Playwright selector keeps
// resolving — the top-fold is new, the sub-components are reused.
//
// Hard rules preserved from v2:
//   · 45 % markup ALWAYS from approved landed cost (never a competitor).
//   · This component NEVER mutates `nex_product.price_pence`.
//   · PROVISIONAL badge mandatory when landed cost is incomplete.
//   · COMPARISON PENDING for a channel whose delivered price cannot be
//     derived (unknown delivery, missing FX, non-verified top-level).
//
// HQ-only · gated upstream by `requireHqAdmin`. Must never be imported
// on a customer-facing surface.

import * as React from "react";
import { HQ, MARKETPLACE_BRAND } from "./hq-palette";
import { SupplierSourceButton } from "./supplier-source-button";
import { CompetitorResearchCell } from "./competitor-research-cell";
import { CompetitorResearchEditor } from "./competitor-research-editor";
import { LandedCostEditor } from "./landed-cost-editor";
import { BulkPricingIntelEditor } from "./bulk-pricing-intel-editor";
import { PricingOpportunityPanel } from "./pricing-opportunity-panel";
import { QualityGateRibbon } from "./quality-gate-ribbon";
import { CategoryMoveDropdown } from "./category-move-dropdown";
import {
  computeFreshnessState,
  entryDeliveredPence,
  toDeliveredGbpPence,
  type FreshnessState,
} from "@/lib/nex-native/competitor-research/benchmark";
import {
  computeDecisionSummary,
  DECISION_LABEL,
  decisionColourTone,
  type DecisionRecommendation,
  type QualityGateState,
} from "@/lib/nex-native/decision-summary/compute";
import { DEFAULT_MARKUP_PCT } from "@/lib/nex-native/landed-cost/types";
import {
  deriveGrossMarginPct,
  deriveGrossProfitPence,
} from "@/lib/nex-native/landed-cost/markup";
import { computeMultiBuyQuote } from "@/lib/nex-native/multi-buy/compute";
import {
  MULTI_BUY_STATUS,
  type MultiBuyQuote,
  type MultiBuyTier,
} from "@/lib/nex-native/multi-buy/types";
import {
  CHANNEL_HEADING,
  type CompetitorChannel,
  type CompetitorEntry,
  type CompetitorResearch,
  type FxRecord,
} from "@/lib/nex-native/competitor-research/types";
import { readXratedCategory } from "@/lib/nex-native/xrated-quality-gates/product-category";
import { ProductListingLink } from "@/lib/nex-native/product-ui";
import type { ShopProductRow } from "@/lib/nex-native/hq-shop/shop-page-queries";
import type { SupplierSourceRecord } from "@/lib/nex-native/hq-shop/supplier-source-service";
// Cycle-10 M6 · owner-approved 2026-12-03. The Activate Live button
// renders a readiness snapshot computed here (so the admin sees
// WHICH checks block activation without a round-trip) and defers to
// the server action on click — the server re-runs readiness as the
// authoritative gate and additionally honours the
// XRATED_LIVE_ACTIVATION_AUTHORISED env flag.
import { ActivateLiveButton } from "./activate-live-button";
import { computeProductReadiness } from "@/lib/nex-native/hq-shop/readiness";
import { activateProductAction } from "@/app/nex-native/hq/shops/[businessSlug]/_activate-product-action";

/* --------------------------------------------------------------------- */
/* Decision ribbon tone tokens · reuse the palette's status pills.        */
/* --------------------------------------------------------------------- */

const DECISION_TONE_STYLE: Record<
  ReturnType<typeof decisionColourTone>,
  { bg: string; fg: string; border: string }
> = {
  positive: { bg: HQ.passBg, fg: HQ.passFg, border: HQ.passBorder },
  neutral: {
    bg: HQ.accentSoftBg,
    fg: HQ.accent,
    border: HQ.accentSoftBorder,
  },
  caution: { bg: HQ.reviewBg, fg: HQ.reviewFg, border: HQ.reviewBorder },
  warning: { bg: HQ.missingBg, fg: HQ.missingFg, border: HQ.missingBorder },
  unknown: { bg: HQ.unknownBg, fg: HQ.unknownFg, border: HQ.unknownBorder },
};

const FRESHNESS_STYLE: Record<
  FreshnessState,
  { bg: string; fg: string; border: string; label: string } | null
> = {
  fresh: null,
  aging: {
    bg: HQ.reviewBg,
    fg: HQ.reviewFg,
    border: HQ.reviewBorder,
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
    label: "UNKNOWN",
  },
};

const GBP = new Intl.NumberFormat("en-GB", {
  style: "currency",
  currency: "GBP",
});

function fmtGbpPence(pence: number | null): string {
  if (pence === null) return "—";
  return GBP.format(pence / 100);
}

/* --------------------------------------------------------------------- */
/* Per-channel delivered-price resolver                                   */
/* --------------------------------------------------------------------- */

interface ChannelPricing {
  readonly channel: CompetitorChannel;
  readonly label: string;
  readonly deliveredGbpPence: number | null;
  readonly listingUrl: string | null;
  readonly freshness: FreshnessState;
  readonly isResearched: boolean;
}

function resolveChannelPricing(
  channel: CompetitorChannel,
  entry: CompetitorEntry,
  fx: FxRecord,
  now: Date,
): ChannelPricing {
  const isResearched =
    entry.matchQuality !== "not_researched" ||
    entry.pricePence !== null ||
    entry.candidates.length > 0;
  const delivered =
    channel === "amazon" || channel === "ebay"
      ? entryDeliveredPence(entry)
      : toDeliveredGbpPence(entry, fx);
  // Freshness · if the top-level entry has a checkedAt, honour it. For
  // multi-candidate entries we take the cheapest candidate's checkedAt
  // when the parser promoted one.
  const checkedAt =
    entry.candidates.length > 0
      ? entry.candidates[0]!.checkedAt ?? null
      : null;
  return {
    channel,
    label: CHANNEL_HEADING[channel],
    deliveredGbpPence: delivered,
    listingUrl: entry.listingUrl,
    freshness: computeFreshnessState(checkedAt, now),
    isResearched,
  };
}

/* --------------------------------------------------------------------- */
/* Props                                                                   */
/* --------------------------------------------------------------------- */

export interface LandscapeProductCardProps {
  readonly product: ShopProductRow;
  readonly supplier: SupplierSourceRecord | null;
  readonly onEdit: () => void;
  readonly revalidatePath: string;
  readonly viewCount: number | null;
  readonly cartAddCount: number | null;
  /** Phase E · owner directive 2026-12-02 · this shop's product
   *  sections for the Admin Details category-move dropdown. Empty
   *  list → dropdown hidden. */
  readonly sectionOptions?: readonly {
    readonly id: string;
    readonly name: string;
  }[];
  /** Injectable for deterministic tests · defaults to `new Date()`. */
  readonly now?: Date;
}

/* --------------------------------------------------------------------- */
/* Card                                                                    */
/* --------------------------------------------------------------------- */

export function LandscapeProductCard({
  product: p,
  supplier,
  onEdit,
  revalidatePath,
  viewCount,
  cartAddCount,
  sectionOptions,
  now,
}: LandscapeProductCardProps): React.JSX.Element {
  const [adminOpen, setAdminOpen] = React.useState(false);
  const [editingCompetitor, setEditingCompetitor] = React.useState(false);
  const [editingLanded, setEditingLanded] = React.useState(false);
  const [editingBulkIntel, setEditingBulkIntel] = React.useState(false);

  const nowRef = React.useMemo(() => now ?? new Date(), [now]);

  /* --- Commercial numbers (from approved landed cost; never price_pence) */
  const markupPct = Number.isFinite(p.landedCost.markupPct)
    ? p.landedCost.markupPct
    : DEFAULT_MARKUP_PCT;
  const landedApproved =
    p.landedCost.landedUnitCostPence !== null && !p.landedCost.isProvisional;
  const recommendedPence = landedApproved
    ? Math.round(p.landedCost.landedUnitCostPence! * (1 + markupPct / 100))
    : null;
  const grossProfitPence = deriveGrossProfitPence(
    recommendedPence,
    p.landedCost.landedUnitCostPence,
  );
  const grossMarginPct = deriveGrossMarginPct(
    recommendedPence,
    p.landedCost.landedUnitCostPence,
  );

  /* --- Universal multi-buy quote (owner-sealed 2026-12-03 doctrine) ---
   * Source of truth is the APPROVED unit cost · i.e. landedUnitCostPence
   * once isProvisional === false. Provisional costs flow through as null
   * so the UI shows "COST PENDING" instead of inventing tier prices.
   * Pure function · never mutates nex_product.price_pence. */
  const multiBuyQuote = React.useMemo<MultiBuyQuote>(
    () =>
      computeMultiBuyQuote(
        landedApproved ? p.landedCost.landedUnitCostPence : null,
        nowRef,
      ),
    [landedApproved, p.landedCost.landedUnitCostPence, nowRef],
  );

  /* --- Decision summary · one-line ribbon above the fold ------------- */
  const decision = computeDecisionSummary({
    landedCostPence: p.landedCost.landedUnitCostPence,
    isLandedProvisional: p.landedCost.isProvisional,
    recommendedPricePence: recommendedPence,
    research: p.competitorResearch,
    // Upstream signals are not yet threaded through the shop-page query.
    // Pass null → downgrades to RESEARCH_INCOMPLETE / QUALITY_CHECK_REQUIRED
    // honestly instead of fabricating a "pass". Admin Details still
    // exposes the quality ribbon so the admin can see WHY.
    qualityGate: null,
    complianceCleared: null,
    trademarkCleared: null,
    sampleTested: null,
    supplierVerified: null,
    now: nowRef,
  });
  const decisionTone = decisionColourTone(decision.recommendation);
  const decisionStyle = DECISION_TONE_STYLE[decisionTone];

  /* --- Readiness snapshot (Cycle-10 M6) -----------------------------
   * Client-side snapshot of the 7-check readiness gate so the Admin
   * can see which checks still block live activation. The server
   * action re-runs this on click as the authoritative source of
   * truth. Supplier evidence status is read from the supplier record
   * prop (same record that drives the Supplier source button). */
  const readinessSnapshot = React.useMemo(
    () =>
      computeProductReadiness({
        product: {
          id: p.id,
          name: p.name ?? "",
          description: p.description,
          sku: p.sku,
          image_url: p.imageUrl,
          spec: p.spec,
        },
        supplierEvidenceStatus: supplier?.evidenceStatus ?? null,
      }),
    [
      p.id,
      p.name,
      p.description,
      p.sku,
      p.imageUrl,
      p.spec,
      supplier?.evidenceStatus,
    ],
  );

  /* --- Marketplace delivered-price per channel ----------------------- */
  const channels: ChannelPricing[] = React.useMemo(() => {
    const r = p.competitorResearch;
    return [
      resolveChannelPricing("amazon", r.amazon, r.fx, nowRef),
      resolveChannelPricing("ebay", r.ebay, r.fx, nowRef),
      resolveChannelPricing("shopee_mall", r.shopeeMall, r.fx, nowRef),
      resolveChannelPricing("tokopedia", r.tokopedia, r.fx, nowRef),
    ];
  }, [p.competitorResearch, nowRef]);

  /* --- Status pill colours ------------------------------------------- */
  const statusBg =
    p.status === "live"
      ? HQ.liveBg
      : p.status === "draft"
      ? HQ.draftBg
      : HQ.archivedBg;
  const statusFg =
    p.status === "live"
      ? HQ.liveFg
      : p.status === "draft"
      ? HQ.draftFg
      : HQ.archivedFg;

  const priceLabel =
    typeof p.pricePence === "number" && p.currency
      ? new Intl.NumberFormat("en-GB", {
          style: "currency",
          currency: p.currency,
        }).format(p.pricePence / 100)
      : "—";

  const categoryLabel =
    p.departmentId || p.categoryId
      ? `${p.departmentId ?? "—"} / ${p.categoryId ?? "—"}`
      : null;

  /* --- Bulk-tier summary count --------------------------------------- */
  const bulkTierCount = p.bulkPricingIntel.tiers.length;
  const bulkNonStandardCount = p.bulkPricingIntel.tiers.filter(
    (t) => t.isNonStandardMarkup,
  ).length;

  return (
    <li
      data-nex-hq-shop-all-product-row
      data-nex-product-id={p.id}
      data-nex-product-status={p.status}
      data-nex-product-is-pilot={p.isPilot ? "1" : "0"}
      data-nex-hq-product-layout="landscape"
      style={{
        display: "flex",
        flexDirection: "column",
        padding: 0,
        borderRadius: 12,
        border: `1px solid ${HQ.border}`,
        background: HQ.bgCard,
        overflow: "hidden",
        fontSize: 12.5,
        boxShadow: "0 2px 8px rgba(0,0,0,0.35)",
        color: HQ.inkPrimary,
      }}
    >
      {/* TOP-FOLD · the 5-section landscape row -------------------------- */}
      <div
        data-nex-hq-landscape-topfold
        style={{
          display: "grid",
          gridTemplateColumns:
            "180px minmax(180px, 1fr) minmax(320px, 1.6fr) minmax(240px, 1.2fr) 140px",
          gap: 14,
          padding: 12,
          alignItems: "stretch",
        }}
      >
        {/* COL 1 · Identity ------------------------------------------------ */}
        <div
          style={{
            position: "relative",
            width: 180,
            aspectRatio: "1 / 1",
            background: HQ.bgSurface,
            borderRadius: 8,
            overflow: "hidden",
            flexShrink: 0,
          }}
          data-nex-hq-product-image-area
        >
          {p.imageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={p.imageUrl}
              alt={p.name ?? "Product image"}
              loading="lazy"
              data-nex-hq-product-image
              style={{
                position: "absolute",
                inset: 0,
                width: "100%",
                height: "100%",
                objectFit: "cover",
              }}
            />
          ) : (
            <div
              data-nex-hq-product-image-placeholder
              style={{
                position: "absolute",
                inset: 0,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                color: HQ.inkMuted,
                fontSize: 11,
                fontWeight: 700,
                letterSpacing: "0.14em",
                textTransform: "uppercase",
              }}
            >
              No image
            </div>
          )}
          <div
            style={{
              position: "absolute",
              top: 8,
              left: 8,
              right: 8,
              display: "flex",
              gap: 6,
              flexWrap: "wrap",
            }}
          >
            <span
              data-nex-product-status-pill
              style={{
                padding: "3px 10px",
                borderRadius: 999,
                fontSize: 10,
                fontWeight: 700,
                letterSpacing: 0.4,
                textTransform: "uppercase",
                background: statusBg,
                color: statusFg,
                boxShadow: "0 1px 3px rgba(0,0,0,0.3)",
              }}
            >
              {p.status}
            </span>
            {p.isPilot ? (
              <span
                data-nex-product-pilot-pill
                title="Pilot upload-process test row · not quality-approved"
                style={{
                  padding: "3px 10px",
                  borderRadius: 999,
                  fontSize: 10,
                  fontWeight: 700,
                  letterSpacing: 0.4,
                  textTransform: "uppercase",
                  background: HQ.accent,
                  color: HQ.accentInk,
                  boxShadow: "0 1px 3px rgba(0,0,0,0.3)",
                }}
              >
                Pilot
              </span>
            ) : null}
          </div>
          {viewCount !== null || cartAddCount !== null ? (
            <div
              data-nex-hq-product-stat-badges
              style={{
                position: "absolute",
                bottom: 6,
                right: 6,
                display: "flex",
                gap: 4,
                flexWrap: "wrap",
                justifyContent: "flex-end",
              }}
            >
              {viewCount !== null ? (
                <span
                  data-nex-hq-product-view-count-badge
                  data-nex-hq-product-view-count={String(viewCount)}
                  title={`${viewCount} product-page view${
                    viewCount === 1 ? "" : "s"
                  } in the last 30 days`}
                  style={miniBadgeStyle}
                >
                  <span aria-hidden>👁</span>
                  <span>{viewCount}</span>
                </span>
              ) : null}
              <span
                data-nex-hq-product-cart-add-badge
                data-nex-hq-product-cart-add-count={
                  cartAddCount === null ? "pending" : String(cartAddCount)
                }
                title={
                  cartAddCount === null
                    ? "Add-to-cart counter pending · server-side counter table not yet applied"
                    : `${cartAddCount} add-to-cart event${
                        cartAddCount === 1 ? "" : "s"
                      } in the last 30 days`
                }
                style={miniBadgeStyle}
              >
                <span aria-hidden>🛒</span>
                <span>{cartAddCount === null ? "—" : cartAddCount}</span>
              </span>
            </div>
          ) : null}
        </div>

        {/* COL 2 · Name · SKU · category · selling price ------------------- */}
        <div
          data-nex-hq-landscape-identity
          style={{
            display: "flex",
            flexDirection: "column",
            gap: 6,
            minWidth: 0,
          }}
        >
          <span
            data-nex-product-name
            style={{
              color: HQ.inkPrimary,
              fontWeight: 700,
              fontSize: 14,
              lineHeight: 1.3,
              overflow: "hidden",
              display: "-webkit-box",
              WebkitLineClamp: 2,
              WebkitBoxOrient: "vertical",
            }}
          >
            {p.name ?? p.id.slice(0, 8)}
          </span>
          {p.sku ? (
            <span
              data-nex-product-sku
              style={{
                color: HQ.inkDim,
                fontFamily: "ui-monospace, Menlo, monospace",
                fontSize: 11,
                letterSpacing: "0.03em",
              }}
            >
              {p.sku}
            </span>
          ) : null}
          {categoryLabel ? (
            <span
              data-nex-product-category
              title={`Customer-facing category · ${p.departmentId ?? "?"} / ${p.categoryId ?? "?"}`}
              style={{
                padding: "2px 8px",
                borderRadius: 999,
                fontSize: 10.5,
                fontWeight: 600,
                background: HQ.bgSurface,
                color: HQ.inkBody,
                border: `1px solid ${HQ.borderSoft}`,
                fontFamily: "ui-monospace, Menlo, monospace",
                maxWidth: "100%",
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
                alignSelf: "flex-start",
              }}
            >
              {categoryLabel}
            </span>
          ) : null}

          {/* Commercial sub-block · landed · recommended · margin · profit */}
          <div
            data-nex-hq-landscape-commercial
            style={{
              marginTop: 4,
              padding: "8px 10px",
              borderRadius: 8,
              background: HQ.bgSurface,
              border: `1px solid ${HQ.borderSoft}`,
              display: "grid",
              gridTemplateColumns: "1fr 1fr",
              gap: "4px 10px",
              fontSize: 11,
            }}
          >
            <KeyValue
              label="Selling"
              value={priceLabel}
              valueColor={HQ.inkPrimary}
            />
            <KeyValue
              label="Landed"
              value={fmtGbpPence(p.landedCost.landedUnitCostPence)}
              valueColor={HQ.inkBody}
              dataAttr="data-nex-hq-landscape-landed"
              extra={
                p.landedCost.isProvisional ? (
                  <span
                    style={{
                      marginLeft: 4,
                      padding: "0 5px",
                      borderRadius: 999,
                      fontSize: 9,
                      fontWeight: 700,
                      letterSpacing: "0.08em",
                      background: HQ.provisionalBg,
                      color: HQ.provisionalFg,
                      border: `1px solid ${HQ.provisionalBorder}`,
                    }}
                  >
                    PROV
                  </span>
                ) : null
              }
            />
            <KeyValue
              label="X-Rated rec"
              value={fmtGbpPence(recommendedPence)}
              valueColor={HQ.accent}
              dataAttr="data-nex-hq-landscape-recommended"
            />
            <KeyValue
              label="Profit"
              value={fmtGbpPence(grossProfitPence)}
              valueColor={HQ.inkBody}
              dataAttr="data-nex-hq-landscape-profit"
            />
            <KeyValue
              label="Markup"
              value={`${markupPct.toFixed(1)}%`}
              valueColor={HQ.inkDim}
              dataAttr="data-nex-hq-landscape-markup"
            />
            <KeyValue
              label="Margin"
              value={
                grossMarginPct === null
                  ? "—"
                  : `${grossMarginPct.toFixed(2)}%`
              }
              valueColor={HQ.inkDim}
              dataAttr="data-nex-hq-landscape-margin"
            />
          </div>

          <MultiBuyBlock quote={multiBuyQuote} />

          {bulkTierCount > 0 ? (
            <span
              data-nex-hq-landscape-bulk-chip
              style={{
                marginTop: 2,
                fontSize: 10,
                color:
                  bulkNonStandardCount > 0 ? HQ.reviewFg : HQ.inkDim,
                fontWeight: 600,
                letterSpacing: "0.04em",
              }}
            >
              Bulk · {bulkTierCount} tier{bulkTierCount === 1 ? "" : "s"}
              {bulkNonStandardCount > 0
                ? ` · ${bulkNonStandardCount} non-standard markup`
                : ""}
            </span>
          ) : null}
        </div>

        {/* COL 3 · Marketplace buttons w/ live delivered £ ----------------- */}
        <div
          data-nex-hq-landscape-marketplace
          style={{
            display: "grid",
            gridTemplateColumns: "1fr 1fr",
            gap: 6,
            alignContent: "start",
          }}
        >
          {channels.map((c) => (
            <ChannelButton key={c.channel} pricing={c} />
          ))}
        </div>

        {/* COL 4 · Decision ribbon + reason -------------------------------- */}
        <div
          data-nex-hq-landscape-decision
          data-nex-hq-landscape-decision-recommendation={decision.recommendation}
          style={{
            display: "flex",
            flexDirection: "column",
            gap: 6,
            padding: "10px 12px",
            borderRadius: 10,
            background: decisionStyle.bg,
            border: `1px solid ${decisionStyle.border}`,
            minWidth: 0,
          }}
        >
          <span
            style={{
              fontSize: 10,
              fontWeight: 700,
              letterSpacing: "0.14em",
              textTransform: "uppercase",
              color: HQ.inkDim,
            }}
          >
            Decision
          </span>
          <span
            data-nex-hq-landscape-decision-label
            style={{
              color: decisionStyle.fg,
              fontSize: 12.5,
              fontWeight: 700,
              lineHeight: 1.25,
              letterSpacing: "0.02em",
            }}
          >
            {DECISION_LABEL[decision.recommendation]}
          </span>
          <span
            data-nex-hq-landscape-decision-reason
            style={{
              color: HQ.inkBody,
              fontSize: 11,
              lineHeight: 1.4,
              overflow: "hidden",
              display: "-webkit-box",
              WebkitLineClamp: 3,
              WebkitBoxOrient: "vertical",
            }}
          >
            {decision.reason}
          </span>
        </div>

        {/* COL 5 · Essential admin actions --------------------------------- */}
        <div
          data-nex-hq-landscape-actions
          style={{
            display: "flex",
            flexDirection: "column",
            gap: 6,
            alignItems: "stretch",
          }}
        >
          <ActivateLiveButton
            productId={p.id}
            productName={p.name}
            currentStatus={p.status}
            readiness={readinessSnapshot}
            onActivate={activateProductAction}
          />
          <ProductListingLink productId={p.id} status={p.status} compact />
          <button
            type="button"
            onClick={onEdit}
            data-nex-hq-product-edit-link
            style={adminActionButtonStyle}
          >
            Edit product
          </button>
          <SupplierSourceButton sku={p.sku} record={supplier} compact />
          <button
            type="button"
            onClick={() => setAdminOpen((prev) => !prev)}
            data-nex-hq-landscape-admin-toggle
            data-nex-hq-landscape-admin-open={adminOpen ? "1" : "0"}
            aria-expanded={adminOpen}
            style={{
              ...adminActionButtonStyle,
              background: adminOpen ? HQ.bgElevated : HQ.bgTile,
              color: HQ.inkPrimary,
              border: `1px solid ${HQ.borderStrong}`,
            }}
          >
            {adminOpen ? "Admin Details ▴" : "Admin Details ▾"}
          </button>
        </div>
      </div>

      {/* BELOW-FOLD · Admin Details (expandable) ------------------------- */}
      {adminOpen ? (
        <div
          data-nex-hq-landscape-admin-details
          style={{
            display: "flex",
            flexDirection: "column",
            gap: 10,
            padding: "12px 14px 14px",
            borderTop: `1px solid ${HQ.borderSoft}`,
            background: HQ.bgPanel,
          }}
        >
          {p.supplierEvidenceRef ? (
            <span
              data-nex-product-supplier-evidence-ref
              title="Internal supplier research record reference · admin only"
              style={{
                padding: "3px 10px",
                borderRadius: 999,
                fontSize: 10.5,
                fontWeight: 600,
                background: HQ.bgSurface,
                color: HQ.inkDim,
                border: `1px dashed ${HQ.borderStrong}`,
                fontFamily: "ui-monospace, Menlo, monospace",
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
                alignSelf: "flex-start",
                maxWidth: "100%",
              }}
            >
              ref: {p.supplierEvidenceRef}
            </span>
          ) : null}

          {sectionOptions && sectionOptions.length > 0 ? (
            <CategoryMoveDropdown
              productId={p.id}
              currentSectionId={p.sectionId}
              sectionOptions={sectionOptions}
              revalidatePath={revalidatePath}
            />
          ) : null}

          <QualityGateRibbon
            productId={p.id}
            spec={p.spec}
            category={readXratedCategory(p.spec)}
            revalidatePath={revalidatePath}
          />
          <CompetitorResearchCell
            product={{ id: p.id, name: p.name, spec: p.spec }}
            ourPricePence={p.pricePence}
            ourCurrency={p.currency}
            research={p.competitorResearch}
            onEdit={() => setEditingCompetitor((prev) => !prev)}
          />
          {editingCompetitor ? (
            <CompetitorResearchEditor
              productId={p.id}
              research={p.competitorResearch}
              revalidatePath={revalidatePath}
              onSaved={() => setEditingCompetitor(false)}
            />
          ) : null}

          <PricingOpportunityPanel
            productId={p.id}
            landed={p.landedCost}
            actualPricePence={p.pricePence}
            research={p.competitorResearch}
          />

          <InlineRow
            dataAttr="data-nex-hq-landed-cost-summary"
            label="Landed cost"
            value={fmtGbpPence(p.landedCost.landedUnitCostPence)}
            trailing={
              <button
                type="button"
                onClick={() => setEditingLanded((prev) => !prev)}
                data-nex-hq-landed-cost-toggle
                style={inlineEditToggleStyle}
              >
                {editingLanded ? "Close" : "Edit landed cost"}
              </button>
            }
          />
          {editingLanded ? (
            <LandedCostEditor
              productId={p.id}
              productName={p.name}
              actualPricePence={p.pricePence}
              landed={p.landedCost}
              revalidatePath={revalidatePath}
              onSaved={() => setEditingLanded(false)}
            />
          ) : null}

          <InlineRow
            dataAttr="data-nex-hq-bulk-pricing-summary"
            label="Bulk tiers"
            value={
              bulkTierCount === 0
                ? "No bulk tiers recorded"
                : `${bulkTierCount} tier${bulkTierCount === 1 ? "" : "s"}${
                    bulkNonStandardCount > 0
                      ? ` · ${bulkNonStandardCount} non-standard markup`
                      : ""
                  }`
            }
            tone={bulkNonStandardCount > 0 ? "review" : "neutral"}
            trailing={
              <button
                type="button"
                onClick={() => setEditingBulkIntel((prev) => !prev)}
                data-nex-hq-bulk-pricing-toggle
                style={inlineEditToggleStyle}
              >
                {editingBulkIntel
                  ? "Close"
                  : bulkTierCount === 0
                  ? "Add tiers"
                  : "Edit tiers"}
              </button>
            }
          />
          {editingBulkIntel ? (
            <BulkPricingIntelEditor
              productId={p.id}
              productName={p.name}
              singleItemLandedCostPence={p.landedCost.landedUnitCostPence}
              intel={p.bulkPricingIntel}
              revalidatePath={revalidatePath}
              onSaved={() => setEditingBulkIntel(false)}
            />
          ) : null}
        </div>
      ) : null}
    </li>
  );
}

/* --------------------------------------------------------------------- */
/* Helpers                                                                 */
/* --------------------------------------------------------------------- */

function KeyValue({
  label,
  value,
  valueColor,
  dataAttr,
  extra,
}: {
  label: string;
  value: string;
  valueColor: string;
  dataAttr?: string;
  extra?: React.ReactNode;
}): React.JSX.Element {
  const attr: Record<string, string> = {};
  if (dataAttr) attr[dataAttr] = "";
  return (
    <div
      style={{ display: "flex", flexDirection: "column", gap: 1, minWidth: 0 }}
    >
      <span
        style={{
          fontSize: 9,
          fontWeight: 700,
          letterSpacing: "0.1em",
          textTransform: "uppercase",
          color: HQ.inkDim,
        }}
      >
        {label}
      </span>
      <span
        {...attr}
        style={{
          color: valueColor,
          fontWeight: 700,
          fontSize: 12.5,
          display: "inline-flex",
          alignItems: "center",
          gap: 4,
        }}
      >
        {value}
        {extra}
      </span>
    </div>
  );
}

/* --------------------------------------------------------------------- */
/* MultiBuyBlock · owner-sealed 2026-12-03 universal multi-buy doctrine.  */
/* Buy 1 · Buy 3 · Buy 10 derived from approved landed unit cost. Never   */
/* fabricates tier prices when the cost is provisional / missing.         */
/* --------------------------------------------------------------------- */

function MultiBuyBlock({
  quote,
}: {
  quote: MultiBuyQuote;
}): React.JSX.Element {
  const pending = quote.status !== MULTI_BUY_STATUS.READY;
  return (
    <div
      data-nex-hq-landscape-multibuy
      data-nex-hq-multibuy-status={quote.status}
      style={{
        marginTop: 4,
        padding: "8px 10px",
        borderRadius: 8,
        background: HQ.bgSurface,
        border: `1px solid ${HQ.borderSoft}`,
        display: "flex",
        flexDirection: "column",
        gap: 6,
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 8,
        }}
      >
        <span
          style={{
            fontSize: 9,
            fontWeight: 700,
            letterSpacing: "0.1em",
            textTransform: "uppercase",
            color: HQ.inkDim,
          }}
        >
          Multi-buy · on approved cost
        </span>
        {pending ? (
          <span
            data-nex-hq-multibuy-pending-chip
            style={{
              padding: "0 6px",
              borderRadius: 999,
              fontSize: 9,
              fontWeight: 700,
              letterSpacing: "0.08em",
              background: HQ.provisionalBg,
              color: HQ.provisionalFg,
              border: `1px solid ${HQ.provisionalBorder}`,
              textTransform: "uppercase",
            }}
          >
            Cost pending
          </span>
        ) : null}
      </div>
      {pending ? (
        <span style={{ fontSize: 11, color: HQ.inkDim }}>
          Approved unit cost not set — Buy 1 / 3 / 10 unavailable until a
          landed cost is approved.
        </span>
      ) : (
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "1fr",
            gap: 4,
          }}
        >
          {quote.tiers.map((tier) => (
            <MultiBuyTierRow key={tier.quantity} tier={tier} />
          ))}
        </div>
      )}
    </div>
  );
}

function MultiBuyTierRow({
  tier,
}: {
  tier: MultiBuyTier;
}): React.JSX.Element {
  const unit = fmtGbpPence(tier.unitPricePence);
  const total = fmtGbpPence(tier.totalPricePence);
  const markupPct = (tier.markupBps / 100).toFixed(0);
  const marginPct = (tier.grossMarginBps / 100).toFixed(2);
  const savingLabel =
    tier.savingVsBuy1Pence > 0
      ? `save ${fmtGbpPence(tier.savingVsBuy1Pence)} (${(
          tier.savingVsBuy1Bps / 100
        ).toFixed(1)}%)`
      : "—";
  return (
    <div
      data-nex-hq-multibuy-tier={String(tier.quantity)}
      style={{
        display: "grid",
        gridTemplateColumns: "48px 1fr auto auto",
        gap: 6,
        alignItems: "baseline",
        fontSize: 11,
      }}
    >
      <span
        style={{
          fontWeight: 700,
          color: HQ.inkPrimary,
          fontSize: 11.5,
        }}
      >
        Buy {tier.quantity}
      </span>
      <span style={{ color: HQ.inkBody }}>
        <span
          data-nex-hq-multibuy-unit-price
          style={{ fontWeight: 700, color: HQ.accent }}
        >
          {unit}
        </span>
        <span style={{ color: HQ.inkDim }}>{" /ea · "}</span>
        <span data-nex-hq-multibuy-total-price>{total}</span>
        <span style={{ color: HQ.inkDim }}>{" total"}</span>
      </span>
      <span
        data-nex-hq-multibuy-markup
        style={{
          fontSize: 10,
          fontWeight: 700,
          color: HQ.inkDim,
          letterSpacing: "0.04em",
        }}
      >
        {markupPct}% markup · {marginPct}% margin
      </span>
      <span
        data-nex-hq-multibuy-saving
        style={{
          fontSize: 10,
          color: tier.savingVsBuy1Pence > 0 ? HQ.inkBody : HQ.inkDim,
          fontWeight: tier.savingVsBuy1Pence > 0 ? 700 : 500,
        }}
      >
        {savingLabel}
      </span>
    </div>
  );
}

function ChannelButton({
  pricing,
}: {
  pricing: ChannelPricing;
}): React.JSX.Element {
  const brand = MARKETPLACE_BRAND[pricing.channel];
  const fresh = FRESHNESS_STYLE[pricing.freshness];
  const priceText =
    pricing.deliveredGbpPence !== null
      ? fmtGbpPence(pricing.deliveredGbpPence)
      : pricing.isResearched
      ? "COMPARISON PENDING"
      : "Not researched";
  const disabled = pricing.listingUrl === null;
  const baseStyle: React.CSSProperties = {
    display: "flex",
    flexDirection: "column",
    alignItems: "flex-start",
    gap: 2,
    padding: "8px 10px",
    borderRadius: 8,
    fontFamily: "inherit",
    fontSize: 11,
    fontWeight: 700,
    letterSpacing: "0.02em",
    background: disabled ? HQ.bgTile : brand.solidBg,
    color: disabled ? HQ.inkDim : brand.solidFg,
    border: `1px solid ${disabled ? HQ.border : brand.solidBorder}`,
    textAlign: "left",
    textDecoration: "none",
    cursor: disabled ? "not-allowed" : "pointer",
    opacity: disabled ? 0.85 : 1,
    width: "100%",
    boxSizing: "border-box",
  };
  const content = (
    <>
      <span style={{ fontSize: 10.5, letterSpacing: "0.06em" }}>
        {pricing.label}
      </span>
      <span
        data-nex-hq-landscape-channel-price={pricing.channel}
        style={{ fontSize: 14, letterSpacing: "0.01em" }}
      >
        {priceText}
      </span>
      {fresh ? (
        <span
          style={{
            marginTop: 2,
            padding: "1px 6px",
            borderRadius: 999,
            background: fresh.bg,
            color: fresh.fg,
            border: `1px solid ${fresh.border}`,
            fontSize: 9,
            fontWeight: 700,
            letterSpacing: "0.1em",
          }}
        >
          {fresh.label}
        </span>
      ) : null}
    </>
  );
  if (disabled) {
    return (
      <span
        data-nex-hq-landscape-channel={pricing.channel}
        data-nex-hq-landscape-channel-disabled="1"
        style={baseStyle}
        title={`${pricing.label} · no listing URL captured`}
      >
        {content}
      </span>
    );
  }
  return (
    <a
      href={pricing.listingUrl!}
      target="_blank"
      rel="noopener noreferrer"
      data-nex-hq-landscape-channel={pricing.channel}
      data-nex-hq-landscape-channel-disabled="0"
      style={baseStyle}
    >
      {content}
    </a>
  );
}

function InlineRow({
  dataAttr,
  label,
  value,
  trailing,
  tone = "neutral",
}: {
  dataAttr: string;
  label: string;
  value: string;
  trailing: React.ReactNode;
  tone?: "neutral" | "review";
}): React.JSX.Element {
  const toneBg = tone === "review" ? HQ.reviewBg : HQ.bgSurface;
  const toneBorder = tone === "review" ? HQ.reviewBorder : HQ.border;
  const toneFg = tone === "review" ? HQ.reviewFg : HQ.inkBody;
  const attr: Record<string, string> = { [dataAttr]: "" };
  return (
    <div
      {...attr}
      style={{
        padding: "6px 10px",
        borderRadius: 8,
        border: `1px solid ${toneBorder}`,
        background: toneBg,
        display: "flex",
        alignItems: "center",
        gap: 8,
        flexWrap: "wrap",
        fontSize: 11,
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
        {label}
      </span>
      <span style={{ color: toneFg }}>{value}</span>
      <span style={{ marginLeft: "auto" }}>{trailing}</span>
    </div>
  );
}

const adminActionButtonStyle: React.CSSProperties = {
  padding: "7px 10px",
  borderRadius: 8,
  fontSize: 11,
  fontWeight: 700,
  letterSpacing: "0.04em",
  background: HQ.accentSoftBg,
  color: HQ.accent,
  border: `1px solid ${HQ.accentSoftBorder}`,
  cursor: "pointer",
  fontFamily: "inherit",
  textAlign: "center",
};

const inlineEditToggleStyle: React.CSSProperties = {
  background: HQ.bgTile,
  color: HQ.inkPrimary,
  border: `1px solid ${HQ.border}`,
  borderRadius: 6,
  padding: "2px 10px",
  fontSize: 11,
  cursor: "pointer",
  fontFamily: "inherit",
};

const miniBadgeStyle: React.CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  gap: 3,
  padding: "2px 7px",
  borderRadius: 999,
  fontSize: 10,
  fontWeight: 700,
  letterSpacing: "0.03em",
  background: "rgba(7, 21, 42, 0.78)",
  color: "#F2F5F8",
  border: "1px solid rgba(255, 255, 255, 0.18)",
  boxShadow: "0 1px 3px rgba(0, 0, 0, 0.45)",
  backdropFilter: "blur(4px)",
};
