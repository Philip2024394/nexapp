"use client";

// src/components/nex-native/hq/competitor-research-editor.tsx
//
// Owner directive 2026-12-02 rulebook Parts 2 + 4 + 9 + 10 · HQ
// product-card competitor price intelligence · inline collapsible
// editor for FOUR marketplace channels (Amazon UK, eBay UK, Shopee
// Mall, Tokopedia) plus seller / rating / review / sales fields.
//
// Pattern
//   · Submits via `upsertCompetitorResearchAction` (server action).
//   · Prices accepted as pounds (with up to two decimals) · converted
//     to pence on submit so the admin never thinks in pence.
//   · Delivery charge input disabled unless deliveryMode = additional.
//   · listing_url field stores the admin-VERIFIED exact listing URL ·
//     deliberately separate from the Search button above · rulebook
//     Part 9 "never confuse search results with a verified listing".
//   · Partial saves are fine · the server action merges channel-by-
//     channel (`upsert-competitor-research.ts`), so saving Shopee
//     progress does not wipe existing eBay/Amazon data.
//
// HQ-admin only — rendered inside the HQ panel which is already
// gated upstream. The server action re-asserts the admin role so no
// client-side bypass helps.

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  upsertCompetitorResearchAction,
  type UpsertChannelInput,
  type UpsertMeasurementsInput,
  type UpsertPackOfferInput,
} from "@/app/nex-native/hq/_actions/upsert-competitor-research";
import {
  ALL_CHANNELS,
  CHANNEL_HEADING,
  MEASUREMENT_STATUS_LABEL,
  type CompetitorChannel,
  type CompetitorDeliveryMode,
  type CompetitorEntry,
  type CompetitorMatchQuality,
  type CompetitorResearch,
  type MatchClassification,
  type MeasurementStatus,
  type PackOffer,
} from "@/lib/nex-native/competitor-research/types";

const CREAM_BORDER = "#E4D9B8";
const CREAM_BORDER_SOFT = "#EFE7CD";
const CREAM_INK = "#2A2416";
const CREAM_INK_DIM = "#6E6552";
const CREAM_INK_MUTED = "#948A73";
const CREAM_INPUT_BG = "#FFFEF8";

type DraftChannel = {
  priceInput: string;
  currency: string;
  deliveryMode: CompetitorDeliveryMode;
  deliveryChargeInput: string;
  listingUrl: string;
  matchQuality: CompetitorMatchQuality;
  sellerName: string;
  sellerStatus: string;
  ratingInput: string;
  reviewCountInput: string;
  salesCountInput: string;
  packOffers: DraftPackOffer[];
};

type DraftPackOffer = {
  packQuantityInput: string;
  totalPriceInput: string;
  currency: string;
  listingUrl: string;
  sellerName: string;
  matchClassification: MatchClassification | "";
};

// Owner-sealed 2026-12-02 · product-level measurements draft. Captures
// the derived measurements fallback + measurement status chip.
type DraftProductLevel = {
  status: MeasurementStatus;
  derivedWeightG: string;
  derivedLengthMm: string;
  derivedWidthMm: string;
  derivedHeightMm: string;
  derivedSourceUrl: string;
  derivedSourceMarketplace: CompetitorChannel | "";
  derivedBasis: string;
};

function entryToDraft(entry: CompetitorEntry): DraftChannel {
  return {
    priceInput:
      entry.pricePence !== null ? (entry.pricePence / 100).toFixed(2) : "",
    currency: entry.currency ?? "GBP",
    deliveryMode: entry.deliveryMode,
    deliveryChargeInput:
      entry.deliveryChargePence !== null
        ? (entry.deliveryChargePence / 100).toFixed(2)
        : "",
    listingUrl: entry.listingUrl ?? "",
    matchQuality: entry.matchQuality,
    sellerName: entry.sellerName ?? "",
    sellerStatus: entry.sellerStatus ?? "",
    ratingInput:
      entry.ratingOutOf5 !== null ? entry.ratingOutOf5.toFixed(1) : "",
    reviewCountInput:
      entry.reviewCount !== null ? String(entry.reviewCount) : "",
    salesCountInput:
      entry.salesCount !== null ? String(entry.salesCount) : "",
    packOffers: entry.packOffers.map(packOfferToDraft),
  };
}

function packOfferToDraft(p: PackOffer): DraftPackOffer {
  return {
    packQuantityInput: String(p.packQuantity),
    totalPriceInput:
      p.totalPricePence !== null ? (p.totalPricePence / 100).toFixed(2) : "",
    currency: p.currency ?? "GBP",
    listingUrl: p.listingUrl ?? "",
    sellerName: p.sellerName ?? "",
    matchClassification: p.matchClassification ?? "",
  };
}

function productLevelDraft(research: CompetitorResearch): DraftProductLevel {
  const d = research.derivedMeasurements;
  return {
    status: research.measurementStatus,
    derivedWeightG: d?.weightG !== null && d !== null ? String(d.weightG) : "",
    derivedLengthMm:
      d?.lengthMm !== null && d !== null ? String(d.lengthMm) : "",
    derivedWidthMm:
      d?.widthMm !== null && d !== null ? String(d.widthMm) : "",
    derivedHeightMm:
      d?.heightMm !== null && d !== null ? String(d.heightMm) : "",
    derivedSourceUrl: d?.sourceCandidateUrl ?? "",
    derivedSourceMarketplace: d?.sourceMarketplace ?? "",
    derivedBasis: d?.derivationBasis ?? "",
  };
}

function parsePounds(raw: string): number | null {
  const trimmed = raw.trim();
  if (trimmed === "") return null;
  const n = Number.parseFloat(trimmed);
  if (!Number.isFinite(n) || n < 0) return null;
  return Math.round(n * 100);
}

function parseIntField(raw: string): number | null {
  const trimmed = raw.trim();
  if (trimmed === "") return null;
  const n = Number.parseFloat(trimmed);
  if (!Number.isFinite(n) || n < 0) return null;
  return Math.round(n);
}

function parseRating(raw: string): number | null {
  const trimmed = raw.trim();
  if (trimmed === "") return null;
  const n = Number.parseFloat(trimmed);
  if (!Number.isFinite(n) || n < 0 || n > 5) return null;
  return Math.round(n * 10) / 10;
}

function nullIfEmpty(raw: string): string | null {
  const trimmed = raw.trim();
  return trimmed === "" ? null : trimmed;
}

function draftToInput(
  channel: CompetitorChannel,
  d: DraftChannel,
): UpsertChannelInput {
  const pricePence = parsePounds(d.priceInput);
  const chargePence =
    d.deliveryMode === "additional" ? parsePounds(d.deliveryChargeInput) : null;
  return {
    channel,
    pricePence,
    currency: nullIfEmpty(d.currency.toUpperCase()),
    deliveryMode: d.deliveryMode,
    deliveryChargePence: chargePence,
    listingUrl: nullIfEmpty(d.listingUrl),
    matchQuality: d.matchQuality,
    sellerName: nullIfEmpty(d.sellerName),
    sellerStatus: nullIfEmpty(d.sellerStatus),
    ratingOutOf5: parseRating(d.ratingInput),
    reviewCount: parseIntField(d.reviewCountInput),
    salesCount: parseIntField(d.salesCountInput),
    packOffers: d.packOffers
      .map(packDraftToInput)
      .filter((p): p is UpsertPackOfferInput => p !== null),
  };
}

function packDraftToInput(d: DraftPackOffer): UpsertPackOfferInput | null {
  const packQuantity = parseIntField(d.packQuantityInput);
  if (packQuantity === null || packQuantity < 2) return null;
  return {
    packQuantity,
    totalPricePence: parsePounds(d.totalPriceInput),
    pricePerUnitPence: null,
    discountVsSingleBps: null,
    currency: nullIfEmpty(d.currency.toUpperCase()),
    listingUrl: nullIfEmpty(d.listingUrl),
    marketplace: null,
    sellerName: nullIfEmpty(d.sellerName),
    matchClassification:
      d.matchClassification === "" ? null : d.matchClassification,
  };
}

function productDraftToDerivedInput(
  d: DraftProductLevel,
): UpsertMeasurementsInput | null {
  const weightG = parseIntField(d.derivedWeightG);
  const lengthMm = parseIntField(d.derivedLengthMm);
  const widthMm = parseIntField(d.derivedWidthMm);
  const heightMm = parseIntField(d.derivedHeightMm);
  const sourceUrl = nullIfEmpty(d.derivedSourceUrl);
  // Doctrine: derived measurements must carry provenance. If no numeric
  // data AND no URL, treat as "cleared".
  if (
    weightG === null &&
    lengthMm === null &&
    widthMm === null &&
    heightMm === null &&
    sourceUrl === null
  ) {
    return null;
  }
  return {
    weightG,
    lengthMm,
    widthMm,
    heightMm,
    packageWeightG: null,
    packageLengthMm: null,
    packageWidthMm: null,
    packageHeightMm: null,
    dimensions: null,
    source: "derived",
    sourceCandidateUrl: sourceUrl,
    sourceMarketplace:
      d.derivedSourceMarketplace === "" ? null : d.derivedSourceMarketplace,
    derivedAt: sourceUrl !== null ? new Date().toISOString() : null,
    derivationBasis: nullIfEmpty(d.derivedBasis),
    disagreement: null,
    disagreementNote: null,
  };
}

export interface CompetitorResearchEditorProps {
  readonly productId: string;
  readonly research: CompetitorResearch;
  readonly revalidatePath?: string;
  readonly onSaved?: () => void;
}

function pickEntry(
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

export function CompetitorResearchEditor({
  productId,
  research,
  revalidatePath,
  onSaved,
}: CompetitorResearchEditorProps): React.JSX.Element {
  const router = useRouter();
  const [drafts, setDrafts] = React.useState<
    Record<CompetitorChannel, DraftChannel>
  >(() => ({
    amazon: entryToDraft(research.amazon),
    ebay: entryToDraft(research.ebay),
    shopee_mall: entryToDraft(research.shopeeMall),
    tokopedia: entryToDraft(research.tokopedia),
  }));
  const [productDraft, setProductDraft] = React.useState<DraftProductLevel>(
    () => productLevelDraft(research),
  );
  const [saving, setSaving] = React.useState(false);
  const [feedback, setFeedback] = React.useState<string | null>(null);

  const setDraft = React.useCallback(
    (channel: CompetitorChannel, next: DraftChannel) => {
      setDrafts((prev) => ({ ...prev, [channel]: next }));
    },
    [],
  );

  async function handleSave(evt: React.FormEvent): Promise<void> {
    evt.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      const result = await upsertCompetitorResearchAction({
        productId,
        channels: ALL_CHANNELS.map((ch) => draftToInput(ch, drafts[ch])),
        derivedMeasurements: productDraftToDerivedInput(productDraft),
        measurementStatus: productDraft.status,
        revalidatePath,
      });
      if (result.ok) {
        setFeedback("Saved.");
        router.refresh();
        if (onSaved) onSaved();
      } else {
        setFeedback(`Save failed · ${result.error}`);
      }
    } catch {
      setFeedback("Save failed · network error");
    } finally {
      setSaving(false);
    }
  }

  // Preserve a readable single source of truth for defaults when the
  // server returns fresh data.
  React.useEffect(() => {
    setDrafts({
      amazon: entryToDraft(research.amazon),
      ebay: entryToDraft(research.ebay),
      shopee_mall: entryToDraft(research.shopeeMall),
      tokopedia: entryToDraft(research.tokopedia),
    });
    setProductDraft(productLevelDraft(research));
    // Re-run only when the underlying research identity changes — the
    // JSONB record on `nex_product.spec.__competitor_research` is read
    // once per card render, so this effect is light.
  }, [research]);

  // Silence unused-param warning · `pickEntry` is retained for future
  // features that may need to diff draft vs stored entry.
  void pickEntry;

  return (
    <form
      onSubmit={handleSave}
      data-nex-hq-competitor-editor
      data-nex-product-id={productId}
      style={{
        marginTop: 6,
        padding: "10px 12px",
        borderRadius: 8,
        border: `1px solid ${CREAM_BORDER}`,
        background: "#FFFDF4",
        fontSize: 12,
      }}
    >
      <div
        style={{
          fontSize: 10.5,
          fontWeight: 700,
          letterSpacing: "0.1em",
          textTransform: "uppercase",
          color: CREAM_INK_MUTED,
          marginBottom: 6,
        }}
      >
        Edit competitor research · 4 marketplaces
      </div>
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
          gap: 10,
        }}
      >
        {ALL_CHANNELS.map((channel) => (
          <ChannelPanel
            key={channel}
            heading={CHANNEL_HEADING[channel]}
            draft={drafts[channel]}
            onChange={(next) => setDraft(channel, next)}
            testTag={channel}
          />
        ))}
      </div>
      {/* Owner-sealed 2026-12-02 · product-level measurement panel.
          Captures the measurement status chip + optional derived
          measurements (UK fallback). Provenance URL mandatory per
          doctrine when any numeric figure is entered. */}
      <ProductLevelPanel
        draft={productDraft}
        onChange={setProductDraft}
      />
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 10,
          marginTop: 10,
        }}
      >
        <button
          type="submit"
          disabled={saving}
          data-nex-hq-competitor-editor-save
          style={{
            padding: "5px 14px",
            borderRadius: 999,
            fontSize: 11,
            fontWeight: 700,
            letterSpacing: "0.08em",
            textTransform: "uppercase",
            background: saving ? "rgba(181,131,26,0.05)" : "rgba(181,131,26,0.18)",
            color: CREAM_INK,
            border: `1px solid ${CREAM_BORDER}`,
            cursor: saving ? "default" : "pointer",
            fontFamily: "inherit",
          }}
        >
          {saving ? "Saving…" : "Save research"}
        </button>
        {feedback ? (
          <span
            data-nex-hq-competitor-editor-feedback
            style={{ fontSize: 11, color: CREAM_INK_DIM }}
          >
            {feedback}
          </span>
        ) : null}
      </div>
    </form>
  );
}

function ChannelPanel({
  heading,
  draft,
  onChange,
  testTag,
}: {
  heading: string;
  draft: DraftChannel;
  onChange: (next: DraftChannel) => void;
  testTag: string;
}): React.JSX.Element {
  return (
    <div
      data-nex-hq-competitor-editor-channel={testTag}
      style={{
        padding: "8px 10px",
        borderRadius: 7,
        border: `1px solid ${CREAM_BORDER_SOFT}`,
        background: "#FFFFFF",
      }}
    >
      <div
        style={{
          fontSize: 10,
          fontWeight: 700,
          letterSpacing: "0.1em",
          textTransform: "uppercase",
          color: CREAM_INK_MUTED,
          marginBottom: 6,
        }}
      >
        {heading}
      </div>
      <FieldRow label="Price">
        <input
          type="number"
          step="0.01"
          min="0"
          value={draft.priceInput}
          onChange={(e) => onChange({ ...draft, priceInput: e.target.value })}
          data-nex-hq-competitor-editor-price={testTag}
          style={inputStyle}
          placeholder="e.g. 24.99"
        />
        <input
          type="text"
          value={draft.currency}
          onChange={(e) =>
            onChange({ ...draft, currency: e.target.value.toUpperCase() })
          }
          maxLength={4}
          style={{ ...inputStyle, width: 56 }}
          aria-label={`${heading} currency`}
        />
      </FieldRow>
      <FieldRow label="Delivery">
        <select
          value={draft.deliveryMode}
          onChange={(e) =>
            onChange({
              ...draft,
              deliveryMode: e.target.value as CompetitorDeliveryMode,
            })
          }
          data-nex-hq-competitor-editor-delivery-mode={testTag}
          style={inputStyle}
        >
          <option value="included">Delivery included</option>
          <option value="additional">+ Delivery charge</option>
          <option value="unknown">Unknown</option>
        </select>
        <input
          type="number"
          step="0.01"
          min="0"
          disabled={draft.deliveryMode !== "additional"}
          value={draft.deliveryChargeInput}
          onChange={(e) =>
            onChange({ ...draft, deliveryChargeInput: e.target.value })
          }
          data-nex-hq-competitor-editor-delivery-charge={testTag}
          style={{
            ...inputStyle,
            width: 96,
            opacity: draft.deliveryMode === "additional" ? 1 : 0.5,
          }}
          placeholder="e.g. 3.99"
        />
      </FieldRow>
      <FieldRow label="Listing URL">
        <input
          type="url"
          value={draft.listingUrl}
          onChange={(e) =>
            onChange({ ...draft, listingUrl: e.target.value })
          }
          data-nex-hq-competitor-editor-listing-url={testTag}
          style={{ ...inputStyle, flex: 1 }}
          placeholder="https://… (admin-verified exact listing)"
          title="The admin-verified exact listing URL. Leave blank until you have confirmed the match from a Search result."
        />
      </FieldRow>
      <FieldRow label="Match">
        <select
          value={draft.matchQuality}
          onChange={(e) =>
            onChange({
              ...draft,
              matchQuality: e.target.value as CompetitorMatchQuality,
            })
          }
          data-nex-hq-competitor-editor-match={testTag}
          style={inputStyle}
        >
          <option value="verified">Verified</option>
          <option value="approximate">Approximate</option>
          <option value="no_match">No match</option>
          <option value="not_researched">Research pending</option>
        </select>
      </FieldRow>
      <FieldRow label="Seller">
        <input
          type="text"
          value={draft.sellerName}
          onChange={(e) =>
            onChange({ ...draft, sellerName: e.target.value })
          }
          data-nex-hq-competitor-editor-seller-name={testTag}
          style={{ ...inputStyle, flex: 1 }}
          placeholder="Seller name"
          maxLength={128}
        />
        <input
          type="text"
          value={draft.sellerStatus}
          onChange={(e) =>
            onChange({ ...draft, sellerStatus: e.target.value })
          }
          data-nex-hq-competitor-editor-seller-status={testTag}
          style={{ ...inputStyle, width: 110 }}
          placeholder="e.g. Mall"
          maxLength={64}
        />
      </FieldRow>
      <FieldRow label="Rating">
        <input
          type="number"
          step="0.1"
          min="0"
          max="5"
          value={draft.ratingInput}
          onChange={(e) =>
            onChange({ ...draft, ratingInput: e.target.value })
          }
          data-nex-hq-competitor-editor-rating={testTag}
          style={{ ...inputStyle, width: 72 }}
          placeholder="0–5"
        />
        <input
          type="number"
          min="0"
          step="1"
          value={draft.reviewCountInput}
          onChange={(e) =>
            onChange({ ...draft, reviewCountInput: e.target.value })
          }
          data-nex-hq-competitor-editor-review-count={testTag}
          style={{ ...inputStyle, width: 96 }}
          placeholder="reviews"
          title="Number of reviews"
        />
        <input
          type="number"
          min="0"
          step="1"
          value={draft.salesCountInput}
          onChange={(e) =>
            onChange({ ...draft, salesCountInput: e.target.value })
          }
          data-nex-hq-competitor-editor-sales-count={testTag}
          style={{ ...inputStyle, width: 96 }}
          placeholder="sales"
          title="Number of sales (Shopee/Tokopedia provide this; Amazon/eBay rarely do — leave blank if unknown)"
        />
      </FieldRow>
      {/* Owner-sealed 2026-12-02 · per-channel pack offers editor. Admin
          can add, remove, or edit competitor pack variants (2-pack,
          4-pack, 10-pack …). Per-unit price + discount are auto-
          computed by the server from totalPrice / packQuantity. */}
      <PackOfferEditor
        offers={draft.packOffers}
        testTag={testTag}
        onChange={(next) => onChange({ ...draft, packOffers: next })}
      />
    </div>
  );
}

function PackOfferEditor({
  offers,
  onChange,
  testTag,
}: {
  offers: DraftPackOffer[];
  onChange: (next: DraftPackOffer[]) => void;
  testTag: string;
}): React.JSX.Element {
  function add(): void {
    onChange([
      ...offers,
      {
        packQuantityInput: "2",
        totalPriceInput: "",
        currency: "GBP",
        listingUrl: "",
        sellerName: "",
        matchClassification: "",
      },
    ]);
  }
  function remove(idx: number): void {
    onChange(offers.filter((_, i) => i !== idx));
  }
  function update(idx: number, next: DraftPackOffer): void {
    onChange(offers.map((o, i) => (i === idx ? next : o)));
  }
  return (
    <div
      data-nex-hq-competitor-editor-pack-offers={testTag}
      style={{
        marginTop: 6,
        padding: "6px 8px",
        borderRadius: 6,
        border: `1px dashed ${CREAM_BORDER_SOFT}`,
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          marginBottom: 4,
        }}
      >
        <span
          style={{
            fontSize: 10,
            fontWeight: 700,
            letterSpacing: "0.1em",
            textTransform: "uppercase",
            color: CREAM_INK_MUTED,
          }}
        >
          Pack offers · {offers.length}
        </span>
        <button
          type="button"
          onClick={add}
          data-nex-hq-competitor-editor-pack-add={testTag}
          style={{
            padding: "2px 8px",
            borderRadius: 999,
            fontSize: 10,
            fontWeight: 700,
            background: "rgba(181,131,26,0.12)",
            color: CREAM_INK,
            border: `1px solid ${CREAM_BORDER}`,
            cursor: "pointer",
            fontFamily: "inherit",
          }}
        >
          + Add pack
        </button>
      </div>
      {offers.map((o, i) => (
        <div
          key={i}
          data-nex-hq-competitor-editor-pack-row
          style={{
            display: "flex",
            gap: 4,
            flexWrap: "wrap",
            marginBottom: 4,
            alignItems: "center",
          }}
        >
          <input
            type="number"
            min="2"
            step="1"
            value={o.packQuantityInput}
            onChange={(e) => update(i, { ...o, packQuantityInput: e.target.value })}
            style={{ ...inputStyle, width: 60 }}
            placeholder="×qty"
            title="Pack quantity (≥2)"
          />
          <input
            type="number"
            step="0.01"
            min="0"
            value={o.totalPriceInput}
            onChange={(e) => update(i, { ...o, totalPriceInput: e.target.value })}
            style={{ ...inputStyle, width: 80 }}
            placeholder="total"
          />
          <input
            type="url"
            value={o.listingUrl}
            onChange={(e) => update(i, { ...o, listingUrl: e.target.value })}
            style={{ ...inputStyle, flex: 1, minWidth: 100 }}
            placeholder="https://… direct pack listing"
          />
          <button
            type="button"
            onClick={() => remove(i)}
            data-nex-hq-competitor-editor-pack-remove
            style={{
              padding: "2px 7px",
              borderRadius: 4,
              fontSize: 10,
              background: "transparent",
              color: CREAM_INK_DIM,
              border: `1px solid ${CREAM_BORDER_SOFT}`,
              cursor: "pointer",
            }}
            title="Remove this pack offer"
          >
            ×
          </button>
        </div>
      ))}
    </div>
  );
}

/* Owner-sealed 2026-12-02 · product-level measurement status + derived
   measurements panel. Admin chooses one of four status chip values and
   optionally fills derived weight/dims with a UK provenance URL. */
function ProductLevelPanel({
  draft,
  onChange,
}: {
  draft: DraftProductLevel;
  onChange: (next: DraftProductLevel) => void;
}): React.JSX.Element {
  const STATUSES: readonly MeasurementStatus[] = [
    "weight_verified",
    "dimensions_verified",
    "estimated",
    "not_found",
  ];
  return (
    <div
      data-nex-hq-competitor-editor-product-level
      style={{
        marginTop: 10,
        padding: "8px 10px",
        borderRadius: 7,
        border: `1px solid ${CREAM_BORDER_SOFT}`,
        background: "#FFFFFF",
      }}
    >
      <div
        style={{
          fontSize: 10,
          fontWeight: 700,
          letterSpacing: "0.1em",
          textTransform: "uppercase",
          color: CREAM_INK_MUTED,
          marginBottom: 6,
        }}
      >
        Product-level measurements
      </div>
      <FieldRow label="Status">
        <select
          value={draft.status}
          onChange={(e) =>
            onChange({ ...draft, status: e.target.value as MeasurementStatus })
          }
          data-nex-hq-competitor-editor-measurement-status
          style={inputStyle}
        >
          {STATUSES.map((s) => (
            <option key={s} value={s}>
              {MEASUREMENT_STATUS_LABEL[s]}
            </option>
          ))}
        </select>
      </FieldRow>
      <FieldRow label="Derived (g, mm)">
        <input
          type="number"
          step="1"
          min="0"
          value={draft.derivedWeightG}
          onChange={(e) =>
            onChange({ ...draft, derivedWeightG: e.target.value })
          }
          data-nex-hq-competitor-editor-derived-weight-g
          style={{ ...inputStyle, width: 80 }}
          placeholder="weight g"
        />
        <input
          type="number"
          step="1"
          min="0"
          value={draft.derivedLengthMm}
          onChange={(e) =>
            onChange({ ...draft, derivedLengthMm: e.target.value })
          }
          data-nex-hq-competitor-editor-derived-length-mm
          style={{ ...inputStyle, width: 70 }}
          placeholder="L mm"
        />
        <input
          type="number"
          step="1"
          min="0"
          value={draft.derivedWidthMm}
          onChange={(e) =>
            onChange({ ...draft, derivedWidthMm: e.target.value })
          }
          data-nex-hq-competitor-editor-derived-width-mm
          style={{ ...inputStyle, width: 70 }}
          placeholder="W mm"
        />
        <input
          type="number"
          step="1"
          min="0"
          value={draft.derivedHeightMm}
          onChange={(e) =>
            onChange({ ...draft, derivedHeightMm: e.target.value })
          }
          data-nex-hq-competitor-editor-derived-height-mm
          style={{ ...inputStyle, width: 70 }}
          placeholder="H mm"
        />
      </FieldRow>
      <FieldRow label="Source URL">
        <input
          type="url"
          value={draft.derivedSourceUrl}
          onChange={(e) =>
            onChange({ ...draft, derivedSourceUrl: e.target.value })
          }
          data-nex-hq-competitor-editor-derived-source-url
          style={{ ...inputStyle, flex: 1 }}
          placeholder="https://… UK candidate listing (provenance required)"
        />
        <select
          value={draft.derivedSourceMarketplace}
          onChange={(e) =>
            onChange({
              ...draft,
              derivedSourceMarketplace:
                (e.target.value as CompetitorChannel | "") || "",
            })
          }
          data-nex-hq-competitor-editor-derived-marketplace
          style={inputStyle}
        >
          <option value="">— marketplace —</option>
          <option value="amazon">Amazon UK</option>
          <option value="ebay">eBay UK</option>
        </select>
      </FieldRow>
      <FieldRow label="Basis">
        <input
          type="text"
          value={draft.derivedBasis}
          onChange={(e) =>
            onChange({ ...draft, derivedBasis: e.target.value })
          }
          data-nex-hq-competitor-editor-derived-basis
          style={{ ...inputStyle, flex: 1 }}
          placeholder="e.g. same size, same material, cheapest exact match"
          maxLength={256}
        />
      </FieldRow>
    </div>
  );
}


const inputStyle: React.CSSProperties = {
  padding: "4px 8px",
  borderRadius: 6,
  border: `1px solid ${CREAM_BORDER}`,
  background: CREAM_INPUT_BG,
  color: CREAM_INK,
  fontSize: 12,
  fontFamily: "inherit",
};

function FieldRow({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}): React.JSX.Element {
  return (
    <label
      style={{
        display: "flex",
        alignItems: "center",
        gap: 6,
        marginBottom: 4,
        flexWrap: "wrap",
      }}
    >
      <span
        style={{
          fontSize: 10,
          fontWeight: 600,
          color: CREAM_INK_DIM,
          width: 72,
          flexShrink: 0,
        }}
      >
        {label}
      </span>
      {children}
    </label>
  );
}
