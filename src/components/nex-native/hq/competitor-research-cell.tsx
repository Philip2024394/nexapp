"use client";

// src/components/nex-native/hq/competitor-research-cell.tsx
//
// Owner directive 2026-12-02 rulebook Parts 2 + 9 + owner correction
// 2026-12-02 Cycle 2 + Cycle 4 restyle · HQ product-card competitor
// price intelligence · four-marketplace variant (Amazon UK, eBay UK,
// Shopee Mall, Tokopedia). Renders:
//   · the X-Rated self-price tile at the top
//   · a 2×2 grid of marketplace tiles below · each tile shows price,
//     match-quality chip, delivery, seller/rating/review/sales and
//     ONE primary action button: the admin-verified listing URL for
//     the exact same product. When no verified URL is stored yet, the
//     primary button becomes a small "Find on <Channel> →" research
//     helper that opens the marketplace search page — clearly labelled
//     so nobody mistakes it for the product's listing.
//
// Owner correction Cycle 2: the brand-coloured button must open the
// SAME PRODUCT's exact listing page, never a search results page.
// Search is a research helper only, surfaced in muted styling and
// only when a verified listing has not yet been captured.
//
// Cycle 4: dark charcoal restyle. Shared HQ palette · brand buttons
// keep their brand colours, surrounding chrome darkens.
//
// This component is HQ-gated by the parent panel (`requireHqAdmin`
// upstream). It must never be rendered on a customer-facing surface.

import * as React from "react";
import {
  computeComparison,
  formatPence,
} from "@/lib/nex-native/competitor-research/comparison";
import {
  amazonSearchUrl,
  ebaySearchUrl,
  shopeeMallSearchUrl,
  tokopediaSearchUrl,
} from "@/lib/nex-native/competitor-research/search-urls";
import {
  ALL_CHANNELS,
  CHANNEL_HEADING,
  MEASUREMENT_STATUS_LABEL,
  type CompetitorChannel,
  type CompetitorEntry,
  type CompetitorResearch,
  type MeasurementStatus,
  type PackOffer,
  type ProductMeasurements,
} from "@/lib/nex-native/competitor-research/types";
import { HQ, MARKETPLACE_BRAND } from "./hq-palette";

// Owner-sealed 2026-12-02 · measurement status chip palette. Four
// doctrine values — weight/dims verified = pass, estimated = review,
// not_found = unknown.
const MEASUREMENT_STATUS_STYLE: Record<
  MeasurementStatus,
  { bg: string; fg: string; border: string }
> = {
  weight_verified: {
    bg: HQ.passBg,
    fg: HQ.passFg,
    border: HQ.passBorder,
  },
  dimensions_verified: {
    bg: HQ.passBg,
    fg: HQ.passFg,
    border: HQ.passBorder,
  },
  estimated: {
    bg: HQ.reviewBg,
    fg: HQ.reviewFg,
    border: HQ.reviewBorder,
  },
  not_found: {
    bg: HQ.unknownBg,
    fg: HQ.unknownFg,
    border: HQ.unknownBorder,
  },
};

// Verdict palette · dark-bg tuned.
const VERDICT_STYLE: Record<
  "cheaper" | "more_expensive" | "similar" | "unknown",
  { bg: string; fg: string; border: string; label: string }
> = {
  cheaper: {
    bg: HQ.passBg,
    fg: HQ.passFg,
    border: HQ.passBorder,
    label: "CHEAPER",
  },
  more_expensive: {
    bg: HQ.missingBg,
    fg: HQ.missingFg,
    border: HQ.missingBorder,
    label: "DEARER",
  },
  similar: {
    bg: HQ.reviewBg,
    fg: HQ.reviewFg,
    border: HQ.reviewBorder,
    label: "SIMILAR",
  },
  unknown: {
    bg: HQ.unknownBg,
    fg: HQ.unknownFg,
    border: HQ.unknownBorder,
    label: "UNKNOWN",
  },
};

function searchUrlFor(
  channel: CompetitorChannel,
  product: { name: string | null; spec: Record<string, unknown> | null | undefined },
): string {
  switch (channel) {
    case "amazon":
      return amazonSearchUrl(product);
    case "ebay":
      return ebaySearchUrl(product);
    case "shopee_mall":
      return shopeeMallSearchUrl(product);
    case "tokopedia":
      return tokopediaSearchUrl(product);
  }
}

function channelEntry(
  research: CompetitorResearch,
  channel: CompetitorChannel,
): CompetitorEntry {
  switch (channel) {
    case "amazon":
      return research.amazon;
    case "ebay":
      return research.ebay;
    case "shopee_mall":
      return research.shopeeMall;
    case "tokopedia":
      return research.tokopedia;
  }
}

export interface CompetitorResearchCellProps {
  readonly product: {
    readonly id: string;
    readonly name: string | null;
    readonly spec: Record<string, unknown> | null | undefined;
  };
  readonly ourPricePence: number | null;
  readonly ourCurrency: string | null;
  readonly research: CompetitorResearch;
  /** Fired when the admin clicks "EDIT RESEARCH" · the parent panel
   *  opens the inline editor. Optional — if not supplied, the edit
   *  button is hidden. */
  readonly onEdit?: () => void;
}

export function CompetitorResearchCell({
  product,
  ourPricePence,
  ourCurrency,
  research,
  onEdit,
}: CompetitorResearchCellProps): React.JSX.Element {
  return (
    <div
      data-nex-hq-competitor-cell
      data-nex-product-id={product.id}
      style={{
        flex: "1 1 100%",
        marginTop: 6,
        padding: "10px 12px",
        borderRadius: 8,
        border: `1px solid ${HQ.border}`,
        background: HQ.bgSurface,
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 8,
          marginBottom: 8,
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
          Competitor pricing · 4 marketplaces
        </span>
        <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
          {/* Owner-sealed 2026-12-02 · measurement status chip. One of
              four doctrine values — surfaces the product-level measure-
              ment confidence before the admin opens the details. */}
          <MeasurementStatusChip status={research.measurementStatus} />
          {research.researchDate ? (
            <span
              style={{
                fontSize: 10,
                color: HQ.inkDim,
                fontFamily: "ui-monospace, Menlo, monospace",
              }}
              title="Date competitor research was last captured"
            >
              {research.researchDate}
            </span>
          ) : (
            <span
              style={{
                fontSize: 10,
                fontWeight: 700,
                letterSpacing: "0.1em",
                textTransform: "uppercase",
                color: HQ.accent,
                padding: "2px 8px",
                borderRadius: 999,
                border: `1px dashed ${HQ.accentSoftBorder}`,
                background: HQ.accentSoftBg,
              }}
            >
              Research needed
            </span>
          )}
          {onEdit ? (
            <button
              type="button"
              onClick={onEdit}
              data-nex-hq-competitor-edit
              style={{
                padding: "3px 10px",
                borderRadius: 999,
                fontSize: 10.5,
                fontWeight: 700,
                letterSpacing: "0.08em",
                textTransform: "uppercase",
                background: HQ.accentSoftBg,
                color: HQ.accent,
                border: `1px solid ${HQ.accentSoftBorder}`,
                cursor: "pointer",
                fontFamily: "inherit",
              }}
            >
              Edit research
            </button>
          ) : null}
        </div>
      </div>

      {/* X-Rated self-price tile sits across the full row above the
          2×2 marketplace grid so verdicts below can compare against it
          at a glance. */}
      <PriceColumn
        heading="X-Rated · our sell price"
        priceLabel={formatPence(ourPricePence, ourCurrency)}
        sub="From this product's own record · not scraped"
      />

      {/* Owner-sealed 2026-12-02 · product-level measurements block.
          Rendered only when there is at least one observed or derived
          figure. Derived rows are italicised and carry a DERIVED chip
          with provenance (UK marketplace + listing URL) per doctrine. */}
      <MeasurementBlock research={research} />

      <div
        style={{
          marginTop: 8,
          display: "grid",
          gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
          gap: 8,
        }}
      >
        {ALL_CHANNELS.map((channel) => (
          <ChannelTile
            key={channel}
            channel={channel}
            heading={CHANNEL_HEADING[channel]}
            entry={channelEntry(research, channel)}
            ourPricePence={ourPricePence}
            searchUrl={searchUrlFor(channel, {
              name: product.name,
              spec: product.spec ?? null,
            })}
          />
        ))}
      </div>
    </div>
  );
}

function PriceColumn({
  heading,
  priceLabel,
  sub,
}: {
  heading: string;
  priceLabel: string;
  sub: string;
}): React.JSX.Element {
  return (
    <div
      data-nex-hq-competitor-xrated
      style={{
        padding: "8px 10px",
        borderRadius: 6,
        border: `1px solid ${HQ.borderStrong}`,
        background: HQ.bgTile,
        minWidth: 0,
      }}
    >
      <div
        style={{
          fontSize: 9.5,
          fontWeight: 700,
          letterSpacing: "0.1em",
          textTransform: "uppercase",
          color: HQ.accent,
        }}
      >
        {heading}
      </div>
      <div
        data-nex-hq-competitor-price
        style={{
          fontSize: 16,
          fontWeight: 700,
          color: HQ.inkPrimary,
          marginTop: 2,
          overflow: "hidden",
          textOverflow: "ellipsis",
          whiteSpace: "nowrap",
        }}
      >
        {priceLabel}
      </div>
      <div style={{ fontSize: 10, color: HQ.inkDim, marginTop: 2 }}>{sub}</div>
    </div>
  );
}

function ChannelTile({
  channel,
  heading,
  entry,
  ourPricePence,
  searchUrl,
}: {
  channel: CompetitorChannel;
  heading: string;
  entry: CompetitorEntry;
  ourPricePence: number | null;
  searchUrl: string;
}): React.JSX.Element {
  const comparison = computeComparison(ourPricePence, entry);
  const deliveredLabel = formatPence(entry.pricePence, entry.currency);
  const verdict = comparison?.verdict ?? "unknown";
  const verdictStyle = VERDICT_STYLE[verdict];
  const brand = MARKETPLACE_BRAND[channel];
  const hasVerifiedListing = entry.listingUrl !== null;
  const hasPrice = entry.pricePence !== null;
  const hasSellerInfo =
    entry.sellerName !== null ||
    entry.ratingOutOf5 !== null ||
    entry.reviewCount !== null ||
    entry.salesCount !== null;
  const hasKnownDelivery = entry.deliveryMode !== "unknown";
  const hasDelta =
    comparison !== null &&
    comparison.differencePence !== null &&
    comparison.differencePercent !== null;

  // Owner directive 2026-12-02 Cycle 7 (third pass) · when the tile has
  // no captured data yet (not_researched), strip every empty row so the
  // card is just heading + brand button. Once an admin pastes a price
  // via Edit research, the price / verdict / delivery / delta / seller
  // rows re-appear automatically.
  return (
    <div
      data-nex-hq-competitor-channel
      data-nex-competitor-channel={channel}
      style={{
        padding: "8px 10px",
        borderRadius: 6,
        border: `1px solid ${HQ.border}`,
        background: HQ.bgTile,
        minWidth: 0,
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
          gap: 4,
        }}
      >
        <div
          style={{
            fontSize: 9.5,
            fontWeight: 700,
            letterSpacing: "0.1em",
            textTransform: "uppercase",
            color: HQ.inkBody,
          }}
        >
          {heading}
        </div>
        {hasPrice ? (
          <div
            data-nex-hq-competitor-verdict={verdict}
            style={{
              padding: "1px 7px",
              borderRadius: 999,
              fontSize: 9,
              fontWeight: 700,
              letterSpacing: "0.08em",
              background: verdictStyle.bg,
              color: verdictStyle.fg,
              border: `1px solid ${verdictStyle.border}`,
            }}
          >
            {verdictStyle.label}
          </div>
        ) : null}
      </div>
      {hasPrice ? (
        <div
          data-nex-hq-competitor-price
          style={{
            fontSize: 15,
            fontWeight: 700,
            color: HQ.inkPrimary,
            overflow: "hidden",
            textOverflow: "ellipsis",
            whiteSpace: "nowrap",
          }}
          title={
            entry.listingUrl !== null
              ? `Verified listing: ${entry.listingUrl}`
              : "No verified listing URL captured"
          }
        >
          {deliveredLabel}
        </div>
      ) : null}
      {hasKnownDelivery ? (
        <div style={{ display: "flex" }}>{renderDeliveryPill(entry)}</div>
      ) : null}
      {hasSellerInfo ? <SellerSummary entry={entry} /> : null}
      {entry.packOffers.length > 0 ? (
        <PackOffersList offers={entry.packOffers} />
      ) : null}
      {hasDelta ? (
        <div
          data-nex-hq-competitor-delta
          style={{
            fontSize: 10,
            color: HQ.inkDim,
          }}
        >
          {formatDelta(
            comparison!.differencePence!,
            comparison!.differencePercent!,
            entry.currency,
          )}
        </div>
      ) : null}

      {/* Owner correction 2026-12-02 · Cycle 2.
          Primary action is the admin-verified listing URL for the same
          product. When that URL exists, the brand-coloured button opens
          it. When it does not yet exist, the brand button shows
          "Research pending" in a muted style — NEVER opens a search
          page — and a small secondary "Find on {Channel} →" helper
          link appears beneath for the admin to start the lookup. This
          guarantees no user ever mistakes a search-results page for
          the product's listing. */}
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          gap: 4,
          marginTop: 2,
        }}
      >
        {hasVerifiedListing ? (
          <a
            href={entry.listingUrl!}
            target="_blank"
            rel="noreferrer"
            data-nex-hq-competitor-view-listing={channel}
            style={{
              padding: "6px 12px",
              borderRadius: 999,
              fontSize: 10.5,
              fontWeight: 700,
              letterSpacing: "0.05em",
              textTransform: "uppercase",
              background: brand.solidBg,
              color: brand.solidFg,
              border: `1px solid ${brand.solidBorder}`,
              textDecoration: "none",
              fontFamily: "inherit",
              textAlign: "center",
              boxShadow: "0 1px 2px rgba(0,0,0,0.4)",
            }}
            title={`Open the admin-verified ${heading} listing for this exact product`}
          >
            View listing on {heading} ↗
          </a>
        ) : entry.matchQuality === "no_match" ? (
          /* Owner directive 2026-12-02 Cycle 7 · admin has confirmed
             the product is NOT sold on this marketplace. The button
             must say so clearly — not "Research pending". A muted
             neutral pill is rendered instead of a search helper so
             the admin does not keep re-researching a confirmed
             negative. Clicking it still opens the marketplace search
             page in case the admin wants to re-verify. §7 masquerade
             rule preserved — this is NOT marked as a verified listing. */
          <a
            href={searchUrl}
            target="_blank"
            rel="noreferrer"
            data-nex-hq-competitor-no-match={channel}
            data-nex-hq-competitor-search-helper={channel}
            style={{
              padding: "8px 12px",
              borderRadius: 8,
              fontSize: 11,
              fontWeight: 800,
              letterSpacing: "0.06em",
              textTransform: "uppercase",
              background: HQ.unknownBg,
              color: HQ.inkDim,
              border: `1px solid ${HQ.unknownBorder}`,
              textDecoration: "none",
              fontFamily: "inherit",
              textAlign: "center",
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              gap: 6,
            }}
            title={`Admin confirmed this product is NOT listed on ${heading}. Click to re-verify via a ${heading} search.`}
          >
            <span aria-hidden>⊘</span>
            Not listed on {heading}
          </a>
        ) : (
          <>
            {/* Owner directive 2026-12-02 Cycle 7 (second pass) ·
                research helper upgraded to a prominent FILLED brand-
                tinted button so it reads as an unmistakable URL
                button on every card. The §7 masquerade rule stays
                intact: the solid "View listing" button uses the FULL
                brand colour (brand.solidBg), while this research
                button uses a tinted surface + heavier brand border +
                the 🔍 glyph so no admin can mistake it for a
                verified listing. data-nex-hq-competitor-search-helper
                attribute is unchanged so the Playwright masquerade-
                regression suite keeps its grip. */}
            <a
              href={searchUrl}
              target="_blank"
              rel="noreferrer"
              data-nex-hq-competitor-search-helper={channel}
              data-nex-hq-competitor-listing-pending={channel}
              style={{
                padding: "8px 12px",
                borderRadius: 8,
                fontSize: 11,
                fontWeight: 800,
                letterSpacing: "0.06em",
                textTransform: "uppercase",
                background: hexToRgba(brand.solidBg, 0.18),
                color: brand.solidBg,
                border: `2px dashed ${brand.solidBg}`,
                textDecoration: "none",
                fontFamily: "inherit",
                textAlign: "center",
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                gap: 6,
              }}
              title={`Research helper · opens a ${heading} SEARCH page (NOT the product's listing). Find the exact item, then paste its URL into "Edit research" to mark this cell VERIFIED.`}
            >
              <span aria-hidden>🔍</span>
              Research on {heading}
            </a>
          </>
        )}
      </div>
    </div>
  );
}

function SellerSummary({
  entry,
}: {
  entry: CompetitorEntry;
}): React.JSX.Element {
  const parts: string[] = [];
  if (entry.sellerName !== null) {
    parts.push(
      entry.sellerStatus !== null
        ? `${entry.sellerName} · ${entry.sellerStatus}`
        : entry.sellerName,
    );
  }
  if (entry.ratingOutOf5 !== null) {
    parts.push(`★ ${entry.ratingOutOf5.toFixed(1)}`);
  }
  if (entry.reviewCount !== null) {
    parts.push(`${formatCompactCount(entry.reviewCount)} reviews`);
  }
  if (entry.salesCount !== null) {
    parts.push(`${formatCompactCount(entry.salesCount)} sold`);
  }
  if (parts.length === 0) return <></>;
  return (
    <div
      data-nex-hq-competitor-seller-summary
      style={{
        fontSize: 10,
        color: HQ.inkDim,
        overflow: "hidden",
        textOverflow: "ellipsis",
        whiteSpace: "nowrap",
      }}
      title={parts.join(" · ")}
    >
      {parts.join(" · ")}
    </div>
  );
}

function formatCompactCount(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}k`;
  return String(n);
}

/** Convert a brand #RRGGBB hex colour to an rgba() with the given
 *  alpha. Used for the research-helper button's tinted background so
 *  it reads as a prominent brand-coloured button without matching the
 *  solid colour of the verified-listing primary CTA (§7 masquerade
 *  rule). */
function hexToRgba(hex: string, alpha: number): string {
  const m = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!m) return hex;
  const r = parseInt(m[1].slice(0, 2), 16);
  const g = parseInt(m[1].slice(2, 4), 16);
  const b = parseInt(m[1].slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function renderDeliveryPill(entry: CompetitorEntry): React.JSX.Element {
  if (entry.deliveryMode === "included") {
    return (
      <span
        data-nex-hq-competitor-delivery="included"
        style={{
          padding: "1px 7px",
          borderRadius: 999,
          fontSize: 9,
          fontWeight: 700,
          letterSpacing: "0.08em",
          background: HQ.passBg,
          color: HQ.passFg,
          border: `1px solid ${HQ.passBorder}`,
        }}
      >
        Delivery included
      </span>
    );
  }
  if (entry.deliveryMode === "additional") {
    const chargeLabel =
      typeof entry.deliveryChargePence === "number"
        ? formatPence(entry.deliveryChargePence, entry.currency)
        : "—";
    return (
      <span
        data-nex-hq-competitor-delivery="additional"
        style={{
          padding: "1px 7px",
          borderRadius: 999,
          fontSize: 9,
          fontWeight: 700,
          letterSpacing: "0.08em",
          background: HQ.reviewBg,
          color: HQ.reviewFg,
          border: `1px solid ${HQ.reviewBorder}`,
        }}
      >
        + Delivery {chargeLabel}
      </span>
    );
  }
  return (
    <span
      data-nex-hq-competitor-delivery="unknown"
      style={{
        padding: "1px 7px",
        borderRadius: 999,
        fontSize: 9,
        fontWeight: 700,
        letterSpacing: "0.08em",
        background: HQ.unknownBg,
        color: HQ.inkDim,
        border: `1px solid ${HQ.unknownBorder}`,
      }}
    >
      Delivery unknown
    </span>
  );
}

function formatDelta(
  differencePence: number,
  differencePercent: number,
  currency: string | null,
): string {
  const absPence = Math.abs(differencePence);
  const absPercent = Math.abs(differencePercent);
  const sign = differencePence < 0 ? "-" : differencePence > 0 ? "+" : "±";
  const moneyLabel = formatPence(absPence, currency);
  return `${sign}${moneyLabel} (${sign}${absPercent.toFixed(1)}%) vs delivered`;
}

/* Owner-sealed 2026-12-02 · measurement status chip. One of four
   doctrine values; palette comes from MEASUREMENT_STATUS_STYLE. */
function MeasurementStatusChip({
  status,
}: {
  status: MeasurementStatus;
}): React.JSX.Element {
  const palette = MEASUREMENT_STATUS_STYLE[status];
  return (
    <span
      data-nex-hq-measurement-status={status}
      style={{
        padding: "2px 8px",
        borderRadius: 999,
        fontSize: 10,
        fontWeight: 700,
        letterSpacing: "0.1em",
        textTransform: "uppercase",
        background: palette.bg,
        color: palette.fg,
        border: `1px solid ${palette.border}`,
      }}
      title="Product-level measurement status · one of weight verified / dimensions verified / estimated / not found"
    >
      {MEASUREMENT_STATUS_LABEL[status]}
    </span>
  );
}

/* Owner-sealed 2026-12-02 · product-level measurements block.
   Preference: observed > derived > nothing. Derived rows are italic
   and carry a DERIVED chip with UK provenance (marketplace + URL). */
function MeasurementBlock({
  research,
}: {
  research: CompetitorResearch;
}): React.JSX.Element {
  // Collect observed measurements from the four channel primaries
  // (any candidate on a channel with a non-null measurements block).
  const observed: ProductMeasurements | null = pickFirstObservedMeasurements(
    research,
  );
  const derived: ProductMeasurements | null = research.derivedMeasurements;
  if (observed === null && derived === null) {
    return (
      <div
        data-nex-hq-measurement-block="empty"
        style={{
          marginTop: 6,
          padding: "6px 10px",
          borderRadius: 6,
          border: `1px dashed ${HQ.border}`,
          background: HQ.bgTile,
          fontSize: 10,
          color: HQ.inkDim,
        }}
      >
        No measurements captured · research pending
      </div>
    );
  }
  return (
    <div
      data-nex-hq-measurement-block={observed !== null ? "observed" : "derived"}
      style={{
        marginTop: 6,
        padding: "8px 10px",
        borderRadius: 6,
        border: `1px solid ${HQ.border}`,
        background: HQ.bgTile,
        display: "flex",
        flexDirection: "column",
        gap: 4,
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 6,
        }}
      >
        <span
          style={{
            fontSize: 9.5,
            fontWeight: 700,
            letterSpacing: "0.1em",
            textTransform: "uppercase",
            color: HQ.inkBody,
          }}
        >
          Physical measurements
        </span>
        {observed === null && derived !== null ? (
          <span
            data-nex-hq-measurement-derived-chip
            style={{
              padding: "1px 7px",
              borderRadius: 999,
              fontSize: 9,
              fontWeight: 700,
              letterSpacing: "0.08em",
              background: HQ.reviewBg,
              color: HQ.reviewFg,
              border: `1px solid ${HQ.reviewBorder}`,
            }}
            title="Fallback from a UK marketplace listing because the Indonesian primary did not surface the field (derived-measurement doctrine)."
          >
            DERIVED
          </span>
        ) : null}
      </div>
      <MeasurementRows
        m={observed !== null ? observed : derived!}
        italic={observed === null}
      />
      {observed === null && derived !== null && derived.sourceCandidateUrl ? (
        <a
          href={derived.sourceCandidateUrl}
          target="_blank"
          rel="noreferrer"
          data-nex-hq-measurement-derived-source
          style={{
            fontSize: 9.5,
            color: HQ.accent,
            textDecoration: "underline",
            marginTop: 2,
          }}
          title={`Derived from ${derived.sourceMarketplace ?? "UK marketplace"} listing${derived.derivedAt ? ` on ${derived.derivedAt}` : ""}`}
        >
          Source: {derived.sourceMarketplace ?? "UK marketplace"} ↗
        </a>
      ) : null}
      {(observed?.disagreement ?? false) || (derived?.disagreement ?? false) ? (
        <div
          data-nex-hq-measurement-disagreement
          style={{
            fontSize: 9.5,
            color: HQ.missingFg,
            fontStyle: "italic",
            marginTop: 2,
          }}
        >
          ⚠ Range reported · sources disagree ·{" "}
          {observed?.disagreementNote ?? derived?.disagreementNote ?? ""}
        </div>
      ) : null}
    </div>
  );
}

function MeasurementRows({
  m,
  italic,
}: {
  m: ProductMeasurements;
  italic: boolean;
}): React.JSX.Element {
  const rows: string[] = [];
  if (m.weightG !== null) rows.push(`Weight: ${formatGrams(m.weightG)}`);
  if (m.lengthMm !== null || m.widthMm !== null || m.heightMm !== null) {
    rows.push(`Dims: ${formatDimTriple(m.lengthMm, m.widthMm, m.heightMm)}`);
  } else if (m.dimensions !== null) {
    rows.push(`Dims: ${m.dimensions}`);
  }
  if (m.packageWeightG !== null) {
    rows.push(`Packaging weight: ${formatGrams(m.packageWeightG)}`);
  }
  if (
    m.packageLengthMm !== null ||
    m.packageWidthMm !== null ||
    m.packageHeightMm !== null
  ) {
    rows.push(
      `Packaging dims: ${formatDimTriple(m.packageLengthMm, m.packageWidthMm, m.packageHeightMm)}`,
    );
  }
  if (rows.length === 0) {
    return (
      <div style={{ fontSize: 10, color: HQ.inkDim }}>No figures captured</div>
    );
  }
  return (
    <div
      style={{
        fontSize: 10.5,
        color: HQ.inkPrimary,
        display: "flex",
        flexDirection: "column",
        gap: 2,
        fontStyle: italic ? "italic" : "normal",
      }}
    >
      {rows.map((r, i) => (
        <span key={i}>{r}</span>
      ))}
    </div>
  );
}

function pickFirstObservedMeasurements(
  research: CompetitorResearch,
): ProductMeasurements | null {
  for (const channel of ALL_CHANNELS) {
    const entry = channelEntry(research, channel);
    for (const c of entry.candidates) {
      if (c.measurements !== null && c.measurements.source !== "derived") {
        return c.measurements;
      }
    }
  }
  return null;
}

function formatGrams(g: number): string {
  if (g >= 1000) return `${(g / 1000).toFixed(2)} kg (${g} g)`;
  return `${g} g`;
}

function formatDimTriple(
  l: number | null,
  w: number | null,
  h: number | null,
): string {
  const parts: string[] = [];
  if (l !== null) parts.push(`L ${formatMm(l)}`);
  if (w !== null) parts.push(`W ${formatMm(w)}`);
  if (h !== null) parts.push(`H ${formatMm(h)}`);
  return parts.join(" × ");
}

function formatMm(mm: number): string {
  if (mm >= 1000) return `${(mm / 1000).toFixed(2)} m`;
  if (mm >= 10) return `${(mm / 10).toFixed(1)} cm`;
  return `${mm} mm`;
}

/* Owner-sealed 2026-12-02 · multi-pack offers list. Each offer renders
   pack-qty · total · per-unit · savings · direct listing button. Admin-
   only; public scrub strips the parent research blob entirely. */
function PackOffersList({
  offers,
}: {
  offers: readonly PackOffer[];
}): React.JSX.Element {
  return (
    <div
      data-nex-hq-pack-offers
      style={{
        marginTop: 2,
        padding: "6px 8px",
        borderRadius: 6,
        border: `1px solid ${HQ.border}`,
        background: HQ.bgSurface,
        display: "flex",
        flexDirection: "column",
        gap: 4,
      }}
    >
      <div
        style={{
          fontSize: 9,
          fontWeight: 700,
          letterSpacing: "0.1em",
          textTransform: "uppercase",
          color: HQ.inkDim,
        }}
      >
        Pack offers · {offers.length}
      </div>
      {offers.map((p, i) => (
        <PackOfferRow key={`${p.packQuantity}-${i}`} offer={p} />
      ))}
    </div>
  );
}

function PackOfferRow({ offer }: { offer: PackOffer }): React.JSX.Element {
  const totalLabel = formatPence(offer.totalPricePence, offer.currency);
  const perUnitLabel = formatPence(offer.pricePerUnitPence, offer.currency);
  const discount = offer.discountVsSingleBps;
  const priceResearchPending =
    offer.totalPricePence === null && offer.pricePerUnitPence === null;
  return (
    <div
      data-nex-hq-pack-offer-row
      data-nex-hq-pack-quantity={offer.packQuantity}
      data-nex-hq-pack-price-pending={priceResearchPending ? "true" : undefined}
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 6,
        fontSize: 10,
        color: HQ.inkPrimary,
      }}
    >
      <span style={{ fontWeight: 700 }}>×{offer.packQuantity}</span>
      {priceResearchPending ? (
        <span
          data-nex-hq-pack-pending-chip
          title="Pack offer URL captured but price has not yet been researched"
          style={{
            padding: "0 6px",
            borderRadius: 999,
            fontSize: 9,
            fontWeight: 700,
            background: HQ.bgSurface,
            color: HQ.inkDim,
            border: `1px dashed ${HQ.border}`,
            letterSpacing: "0.04em",
            textTransform: "uppercase",
          }}
        >
          Price research pending
        </span>
      ) : (
        <span>
          {totalLabel}
          <span style={{ color: HQ.inkDim }}>
            {" · "}
            {perUnitLabel}/ea
          </span>
        </span>
      )}
      {!priceResearchPending && discount !== null && discount > 0 ? (
        <span
          data-nex-hq-pack-discount
          style={{
            padding: "0 6px",
            borderRadius: 999,
            fontSize: 9,
            fontWeight: 700,
            background: HQ.passBg,
            color: HQ.passFg,
            border: `1px solid ${HQ.passBorder}`,
          }}
          title={`Saves ${(discount / 100).toFixed(1)}% vs single-unit`}
        >
          -{(discount / 100).toFixed(0)}%
        </span>
      ) : null}
      {offer.listingUrl !== null ? (
        <a
          href={offer.listingUrl}
          target="_blank"
          rel="noreferrer"
          data-nex-hq-pack-listing
          style={{
            fontSize: 10,
            color: HQ.accent,
            textDecoration: "underline",
          }}
          title={`Open the ×${offer.packQuantity} pack listing${offer.marketplace ? ` on ${offer.marketplace}` : ""}`}
        >
          Open ↗
        </a>
      ) : null}
    </div>
  );
}
