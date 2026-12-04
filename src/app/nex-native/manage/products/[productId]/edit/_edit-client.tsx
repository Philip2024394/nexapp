"use client";

// src/app/nex-native/manage/products/[productId]/edit/_edit-client.tsx
//
// Edit variant of the shared Create form. Owner-authorised 2026-10-30
// as part of the world-class upload brief. Receives initial values
// pre-filled from the canonical nex_product row (incl. market block
// extracted from spec.__market) and calls updateProductAction.
//
// This file is deliberately parallel to _form-client.tsx (create). We
// keep two shells rather than one over-abstracted shell so each flow
// can evolve independently; the shared bits are the primitives:
// SpecFormBuilder and MarketSelector.

import * as React from "react";
import { useRouter } from "next/navigation";
import { SpecFormBuilder } from "@/components/nex-native/product-create/SpecFormBuilder";
import {
  MarketSelector,
  type MarketSelectorValue,
} from "@/components/nex-native/product-create/MarketSelector";
import {
  ProductImagesEditor,
  productImagesFromStored,
  productImagesToStored,
  type ProductImagesValue,
} from "@/components/nex-native/product-create/ProductImagesEditor";
import {
  VariantsBuilder,
  type VariantDraft,
  type VariantAxis,
} from "@/components/nex-native/product-create/VariantsBuilder";
import {
  DeliveryEditor,
  EMPTY_DELIVERY,
  type DeliveryEditorValue,
  type LocalRadiusDraft,
  type ExportCountryDraft,
} from "@/components/nex-native/product-create/DeliveryEditor";
import {
  IdentityWholesaleEditor,
  type IdentityDraft,
  type WholesaleDraft,
} from "@/components/nex-native/product-create/IdentityWholesaleEditor";
// Owner directive 2026-12-05 · remove MultiTierWholesaleEditor from the
// shared edit form to comply with the universal Single-Price doctrine.
// Existing `spec.__wholesale` data in the database is NOT touched by
// this change · the save payload simply omits the `wholesale` key so
// the server leaves the stored blob frozen. See audit note in the
// cycle report for the surfaces that still read that data (opt-in
// `<businessSlug>/wholesale` page + admin research modules).
import {
  ReturnsEditor,
  type ReturnsDraft,
} from "@/components/nex-native/product-create/ReturnsEditor";
import {
  ColorsEditor,
  type ColorsEditorValue,
  type ColorEntryDraft,
} from "@/components/nex-native/product-create/ColorsEditor";
import {
  CoverVideoEditor,
  type CoverVideoDraft,
} from "@/components/nex-native/product-create/CoverVideoEditor";
import { updateProductAction } from "@/app/nex-native/manage/products/[productId]/edit/_actions";
import { NexInput, NexTextarea } from "@/lib/nex-native/nex-keyboard";
import type { SpecFieldConfig } from "@/lib/nex-native/catalogue/specs/types";
import { DEPARTMENTS, type DepartmentId } from "@/lib/nex-native/catalogue/departments";
import { NEX_FONT_SANS } from "@/lib/nex-native/design-tokens";
import type {
  MetricState,
  PerProductInterestSummary,
} from "@/lib/nex-native/seller-insights/seller-insight-types";

/**
 * Permanent X-Rated pricing rule · owner-sealed 2026-12-02.
 *   SELLING PRICE = SUPPLIER PURCHASE COST × 1.45
 * This is a 45% MARKUP applied to cost, NOT a 45% gross margin.
 *   Example: cost 100000 IDR → markup 45000 IDR → selling 145000 IDR.
 *   Gross margin on that selling price = 45000 / 145000 ≈ 31.03%.
 * Do NOT confuse "markup %" with "margin %" anywhere in code or copy.
 */
const X_RATED_MARKUP_FACTOR = 1.45 as const;
const X_RATED_MARKUP_PERCENT_LABEL = "45%";

function computeMarkedUpSellingPriceIdr(sourcePriceIdr: number): number {
  return Math.round(sourcePriceIdr * X_RATED_MARKUP_FACTOR);
}

function formatIdr(n: number): string {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(n);
}

function metricNumber(m: MetricState): string {
  if (m.state === "available") {
    return new Intl.NumberFormat("en-GB").format(m.count);
  }
  return "—";
}

const INK = "#102033";
const INK_DIM = "#4A6080";
const ACCENT = "#00AFFF";
const RIM = "rgba(0, 175, 255, 0.18)";
const BG = "#FFFFFF";
const RED = "#C8102E";
const AMBER = "#B86E00";

// Owner directive 2026-12-02 Cycle 7 · "edit product page is showing
// white color for product cards when select". In HQ-admin embedded
// mode the form renders over the HQ dark charcoal drawer, so field
// surfaces + text need to flip to a dark-readable palette. The
// standalone merchant edit page is unaffected (embedded=false keeps
// the original light values).
interface EditFormTheme {
  readonly ink: string;
  readonly inkDim: string;
  readonly rim: string;
  readonly bg: string;
  readonly divider: string;
}

const LIGHT_THEME: EditFormTheme = {
  ink: INK,
  inkDim: INK_DIM,
  rim: RIM,
  bg: BG,
  divider: RIM,
};

const DARK_THEME: EditFormTheme = {
  ink: "#F2EFE7",
  inkDim: "#9F9A8B",
  rim: "#3A4150",
  bg: "#0F1114",
  divider: "#2D333E",
};

const EditFormThemeCtx = React.createContext<EditFormTheme>(LIGHT_THEME);
function useEditFormTheme(): EditFormTheme {
  return React.useContext(EditFormThemeCtx);
}

const COMMON_INPUT: React.CSSProperties = {
  padding: "10px 12px",
  borderRadius: 10,
  border: `1.5px solid ${RIM}`,
  background: BG,
  color: INK,
  fontFamily: NEX_FONT_SANS,
  fontSize: 14,
  outline: "none",
  width: "100%",
  boxSizing: "border-box",
};

function buildCommonInput(theme: EditFormTheme): React.CSSProperties {
  return {
    ...COMMON_INPUT,
    background: theme.bg,
    color: theme.ink,
    border: `1.5px solid ${theme.rim}`,
  };
}

export interface EditProductFormClientProps {
  readonly productId: string;
  readonly businessId: string;
  readonly businessName: string;
  readonly departmentId: DepartmentId;
  readonly departmentLabel: string;
  readonly categoryId: string;
  readonly categoryLabel: string;
  readonly fields: readonly SpecFieldConfig[];
  readonly initial: {
    readonly name: string;
    readonly description: string;
    readonly pricePenceMajor: string;
    readonly currency: string;
    readonly imageUrl: string;
    readonly galleryUrls: readonly string[];
    readonly stockStatus: "in_stock" | "low_stock" | "sold_out" | "made_to_order";
    readonly dispatchTime: string;
    readonly status: "draft" | "live" | "archived";
    readonly spec: Record<string, unknown>;
    readonly market: MarketSelectorValue;
    readonly variants: readonly VariantDraft[];
    readonly delivery: DeliveryEditorValue;
    readonly identity: IdentityDraft;
    readonly wholesale: WholesaleDraft;
    /**
     * W14 (2026-11-18) · raw `__wholesale` jsonb from the DB (may be
     * null/undefined for products without wholesale). Used to hydrate the
     * multi-tier editor; the legacy `wholesale` draft is retained only
     * for the single-tier IdentityWholesaleEditor contract (currently
     * hidden in the edit flow).
     */
    readonly rawWholesaleSpec?: unknown;
    readonly returns: ReturnsDraft;
    readonly colors: ColorsEditorValue;
    readonly coverVideo: CoverVideoDraft;
    /**
     * Admin-only supplier purchase cost (whole rupiah IDR, NOT pence).
     * Null when never recorded. Only rendered in `embedded` HQ-admin mode.
     * Persisted into `spec.__supplier.source_price_idr` when the admin saves.
     */
    readonly sourcePriceIdr: number | null;
  };
  /**
   * Optional embedded-mode hooks. When present, the form delegates
   * navigation to the host surface instead of driving the Next router
   * directly. Used by the HQ admin slide-out drawer so a successful save
   * closes the drawer + refreshes the HQ shop page rather than navigating
   * the whole app away to the merchant product-detail route.
   *
   *  · onSaved  — called with the saved product id after a successful
   *    updateProductAction. If omitted, falls back to
   *    router.push(/manage/products/[id]) + router.refresh().
   *  · onCancel — called by the × close button. If omitted, falls back
   *    to router.back().
   */
  readonly onSaved?: (productId: string) => void;
  readonly onCancel?: () => void;
  /**
   * When true, the form renders in "page area" mode for embedding inside
   * the HQ admin full-page drawer: wider content column, no router-back
   * close button (the host provides one), padding adjusted to sit flush
   * inside a dedicated panel. Default false preserves the merchant edit
   * route exactly as it was.
   */
  readonly embedded?: boolean;
  /**
   * Admin-only interest stats (views, taps, saves, enquiries, completed
   * orders). Rendered at the top of the form in `embedded` HQ-admin mode.
   * `null` means the stats fetcher returned a denial or threw · the
   * editor still renders without the row. Buyer identities are never
   * included · aggregate counts only.
   */
  readonly adminStats?: PerProductInterestSummary | null;
}

export function EditProductFormClient(props: EditProductFormClientProps): React.JSX.Element {
  const router = useRouter();
  const [name, setName] = React.useState(props.initial.name);
  const [description, setDescription] = React.useState(props.initial.description);
  const [price, setPrice] = React.useState(props.initial.pricePenceMajor);
  const [currency, setCurrency] = React.useState(props.initial.currency);
  const [images, setImages] = React.useState<ProductImagesValue>(
    productImagesFromStored(props.initial.imageUrl, props.initial.galleryUrls),
  );
  const [stockStatus, setStockStatus] = React.useState(props.initial.stockStatus);
  const [dispatchTime, setDispatchTime] = React.useState(props.initial.dispatchTime);
  const [status, setStatus] = React.useState(props.initial.status);
  const [spec, setSpec] = React.useState<Record<string, unknown>>(props.initial.spec);
  const [market, setMarket] = React.useState<MarketSelectorValue>(props.initial.market);
  const [variants, setVariants] = React.useState<readonly VariantDraft[]>(props.initial.variants);
  const [delivery, setDelivery] = React.useState<DeliveryEditorValue>(props.initial.delivery);
  const [identity, setIdentity] = React.useState<IdentityDraft>(props.initial.identity);
  const [wholesale, setWholesale] = React.useState<WholesaleDraft>(props.initial.wholesale);
  // Owner directive 2026-12-05 · make category editable from the HQ edit
  // form. We hold department + category in client state so the admin can
  // recategorise a product in-place. Spec fields are category-specific
  // (SpecFormBuilder is driven by `props.fields`, baked on the server),
  // so when the admin changes the ids we wipe the spec blob at save
  // time · the next render of this route rehydrates with the new
  // field list. Category-independent sub-specs (__market / __delivery /
  // __identity / __returns / __colors / __coverVideo / __wholesale) are
  // merged server-side from their own inputs and survive a change.
  const [departmentId, setDepartmentId] = React.useState<DepartmentId>(
    props.departmentId,
  );
  const [categoryId, setCategoryId] = React.useState<string>(props.categoryId);
  const [returns, setReturns] = React.useState<ReturnsDraft>(props.initial.returns);
  const [colors, setColors] = React.useState<ColorsEditorValue>(props.initial.colors);
  const [coverVideo, setCoverVideo] = React.useState<CoverVideoDraft>(props.initial.coverVideo);
  // Admin-only supplier purchase cost · stored as a string while editing
  // so the input accepts empty / typing states, parsed at submit.
  const [sourcePriceIdrText, setSourcePriceIdrText] = React.useState<string>(
    props.initial.sourcePriceIdr === null
      ? ""
      : String(props.initial.sourcePriceIdr),
  );
  const parsedSourcePriceIdr: number | null = React.useMemo(() => {
    const t = sourcePriceIdrText.trim();
    if (t === "") return null;
    const n = Number(t);
    if (!Number.isFinite(n) || n < 0) return null;
    return Math.round(n);
  }, [sourcePriceIdrText]);
  // Infer the initial variant type from the pre-filled data:
  // · any colour entries → "colour"
  // · any variant row    → use its stored axis (default "size")
  // · neither            → "none"
  const [variantType, setVariantType] = React.useState<"none" | VariantAxis>(() => {
    if (props.initial.colors.entries.length > 0) return "colour";
    const firstVariant = props.initial.variants[0];
    if (firstVariant && firstVariant.axis !== "" && firstVariant.axis !== "colour") {
      return firstVariant.axis;
    }
    if (firstVariant) return "size";
    return "none";
  });

  const exportDestinationIsos = React.useMemo(
    () => delivery.export.map((d) => d.iso.trim().toUpperCase()).filter((iso) => /^[A-Z]{2}$/.test(iso)),
    [delivery.export],
  );
  const [submitting, setSubmitting] = React.useState<null | "save" | "publish" | "archive">(null);
  const [error, setError] = React.useState<string | null>(null);
  // Preview-before-save · owner directive 2026-12-02. Opens a modal
  // rendering the current (unsaved) form values as the customer-facing
  // listing would show them · no persistence, no round-trip.
  const [showPreview, setShowPreview] = React.useState(false);

  const canSubmit = name.trim().length > 0 && price.trim().length > 0 && !Number.isNaN(Number(price));

  const submit = async (desiredStatus: "draft" | "live" | "archived", busyKey: "save" | "publish" | "archive") => {
    if (!canSubmit && desiredStatus !== "archived") {
      setError("Enter a name and price before saving.");
      return;
    }
    setError(null);
    setSubmitting(busyKey);
    try {
      const pricePence = Math.round(Number(price) * 100);
      // Owner directive 2026-12-05 · if the admin re-categorised the
      // product, the server zod schema for the new category will reject
      // the current spec blob (fields differ). Wipe category-specific
      // spec; the next page render rebuilds SpecFormBuilder with the new
      // field list and the admin can enter fresh specs. Category-
      // independent sub-specs (__market / __delivery / __identity /
      // __returns / __colors / __coverVideo / __wholesale) are stored
      // under reserved `__` keys that are merged by their own server
      // paths and survive the wipe.
      const categoryChanged =
        departmentId !== props.departmentId || categoryId !== props.categoryId;
      const specPayload = categoryChanged ? {} : spec;
      const result = await updateProductAction({
        productId: props.productId,
        departmentId,
        categoryId,
        name: name.trim(),
        description: description.trim() ? description.trim() : null,
        pricePence,
        currency: currency.trim().toUpperCase(),
        imageUrl: productImagesToStored(images).image_url,
        galleryUrls: productImagesToStored(images).gallery_urls,
        stockStatus,
        dispatchTime: dispatchTime.trim() || null,
        status: desiredStatus,
        spec: specPayload,
        market: toMarketPayload(market),
        delivery: toDeliveryPayload(delivery, market.scope, currency),
        identity: toIdentityPayload(identity),
        // Owner directive 2026-12-05 · the `wholesale` input key is
        // intentionally omitted. The server leaves `spec.__wholesale`
        // untouched when the field is undefined, so any legacy tier data
        // in the database stays frozen rather than being deleted. The
        // HQ edit form no longer surfaces a multi-tier editor (single-
        // price doctrine); the opt-in `<businessSlug>/wholesale` page
        // still reads whatever tier data was previously stored.
        returns: toReturnsPayload(returns),
        colors:
          variantType === "colour"
            ? toColorsPayload(colors)
            : { entries: [] },
        coverVideo: toCoverVideoPayload(coverVideo),
        variants:
          variantType !== "none" && variantType !== "colour"
            ? toVariantPayload(variants).map((v) => ({ ...v, attribute: variantType }))
            : [],
        // Admin-only field. Server-side gate drops it silently for non-admins
        // so it's safe to always forward · the merchant form never mounts the
        // input, so the state defaults match the stored value and no churn
        // happens unless the admin touches it.
        //   · "" (empty)  → null  → clear __supplier block
        //   · valid number → persist as spec.__supplier.source_price_idr
        //   · invalid text → null (parser rejected) → treated as clear
        // When embedded=false (merchant route), state was seeded from the
        // stored value so parsedSourcePriceIdr round-trips unchanged.
        sourcePriceIdr: parsedSourcePriceIdr,
      });
      if (!result.ok) {
        setError(`${result.code}: ${result.message}`);
        setSubmitting(null);
        return;
      }
      if (props.onSaved) {
        props.onSaved(result.data.productId);
      } else {
        router.push(`/nex-native/manage/products/${result.data.productId}`);
        router.refresh();
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setSubmitting(null);
    }
  };

  const embedded = props.embedded === true;
  const theme = embedded ? DARK_THEME : LIGHT_THEME;
  const commonInput = buildCommonInput(theme);
  return (
    <EditFormThemeCtx.Provider value={theme}>
    <main
      style={{
        minHeight: embedded ? "auto" : "100dvh",
        background: embedded ? "transparent" : "#F7F9FC",
        color: theme.ink,
        fontFamily: "Inter, system-ui, sans-serif",
        padding: embedded ? 32 : 24,
      }}
    >
      <div
        style={{
          maxWidth: embedded ? 1200 : 640,
          margin: "0 auto",
          position: "relative",
        }}
      >
        {embedded ? null : (
        <button
          type="button"
          onClick={() => {
            if (props.onCancel) props.onCancel();
            else router.back();
          }}
          aria-label="Close"
          style={{
            position: "absolute",
            top: 0,
            right: 0,
            width: 36,
            height: 36,
            borderRadius: "50%",
            border: `1.5px solid ${RIM}`,
            background: "#FFFFFF",
            color: INK,
            fontSize: 20,
            lineHeight: 1,
            cursor: "pointer",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            boxShadow: "0 1px 2px rgba(16,32,51,0.06)",
          }}
        >
          ×
        </button>
        )}
        {embedded ? (
          <AdminMarkupAndStatsBanner
            sourcePriceIdrText={sourcePriceIdrText}
            onSourcePriceChange={setSourcePriceIdrText}
            parsedSourcePriceIdr={parsedSourcePriceIdr}
            onApplyMarkup={(recommendedSellingIdr) => {
              // Confirm before overwriting so an admin can't lose a manually-
              // set selling price by accidentally tapping Apply · owner rule
              // 2026-12-02 ("no silent overwrite").
              const currentPrice = price.trim();
              const currentIsNum =
                currentPrice !== "" && !Number.isNaN(Number(currentPrice));
              const message = currentIsNum
                ? `Replace current price ${currency} ${Number(currentPrice).toLocaleString()} with ${currency} ${recommendedSellingIdr.toLocaleString()} (supplier cost × 1.45)?`
                : `Set price to ${currency} ${recommendedSellingIdr.toLocaleString()} (supplier cost × 1.45)?`;
              if (window.confirm(message)) {
                setPrice(String(recommendedSellingIdr));
              }
            }}
            stats={props.adminStats ?? null}
            currency={currency}
          />
        ) : null}
        <div style={{ marginBottom: 12 }}>
          <StatusChip status={status} />
        </div>
        <h1 style={{ fontSize: 22, fontWeight: 800, margin: 0, marginBottom: 20, paddingRight: 48 }}>
          Edit product
        </h1>

        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <Field label="Product name" required>
            <NexInput type="text" value={name} onChange={(next) => setName(next)} maxLength={120} style={commonInput} />
          </Field>
          {/* Owner directive 2026-12-05 · editable department + category.
              Replaces the immutable headline-only treatment. The ids are
              drawn from the `DEPARTMENTS` taxonomy (enabled departments
              only) and change together: picking a new department resets
              the category to the first in that department. On save, if
              either id differs from the server-rendered props, the
              category-specific spec blob is wiped so the server zod
              schema does not reject the stored spec against the new
              category's field set. */}
          <CategoryPicker
            departmentId={departmentId}
            categoryId={categoryId}
            onChange={(nextDept, nextCat) => {
              setDepartmentId(nextDept);
              setCategoryId(nextCat);
            }}
            originalDepartmentId={props.departmentId}
            originalCategoryId={props.categoryId}
            commonInput={commonInput}
            theme={theme}
          />
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 16, marginTop: 16 }}>
          <Field label="Stock status">
            <select value={stockStatus} onChange={(e) => setStockStatus(e.target.value as EditProductFormClientProps["initial"]["stockStatus"])} style={commonInput}>
              <option value="in_stock">In stock</option>
              <option value="low_stock">Low stock</option>
              <option value="sold_out">Sold out</option>
              <option value="made_to_order">Made to order</option>
            </select>
          </Field>
          <Field label="Dispatch time">
            <NexInput
              type="text"
              value={dispatchTime}
              onChange={(next) => setDispatchTime(next)}
              placeholder="e.g. Ships within 2 business days"
              maxLength={120}
              style={commonInput}
            />
          </Field>
          <Field label="Description">
            <NexTextarea
              value={description}
              onChange={(next) => setDescription(next.slice(0, 500))}
              rows={3}
              maxLength={500}
              style={{ ...commonInput, resize: "vertical", minHeight: 70 }}
            />
            <div
              style={{
                marginTop: 4,
                fontSize: 11,
                fontWeight: 700,
                textAlign: "right",
                color: description.length >= 450 ? "#C8102E" : "#4A6080",
              }}
            >
              {description.length} / 500
            </div>
          </Field>
          <div style={{ display: "grid", gridTemplateColumns: "2fr 1fr", gap: 12 }}>
            <Field label="Price" required>
              <NexInput
                type="number"
                value={price}
                onChange={(next) => setPrice(next)}
                min={0}
                step="0.01"
                planes={["numbers"]}
                style={commonInput}
              />
            </Field>
            <Field label="Price">
              <select value={currency} onChange={(e) => setCurrency(e.target.value)} style={commonInput}>
                <option value="IDR">IDR</option>
                <option value="USD">USD</option>
                <option value="EUR">EUR</option>
                <option value="GBP">GBP</option>
              </select>
            </Field>
          </div>
          {/* ── MEDIA · images + cover video together ──────────── */}
          <ProductImagesEditor
            value={images}
            onChange={setImages}
            businessId={props.businessId}
          />
          <CoverVideoEditor
            value={coverVideo}
            onChange={setCoverVideo}
            businessId={props.businessId}
          />

          {/* ── VARIANTS · type selector + slide-down ──────────── */}
          <div style={{ marginTop: 4, paddingTop: 14, borderTop: `1px solid ${theme.divider}` }}>
            <h2 style={{ fontSize: 15, fontWeight: 800, margin: 0, color: theme.ink }}>
              Variants
            </h2>
            <p style={{ fontSize: 11.5, color: theme.inkDim, margin: "4px 0 10px", lineHeight: 1.5 }}>
              Does this product come in different versions? Pick one type.
            </p>
            <Field label="Variant type">
              <select
                value={variantType}
                onChange={(e) => setVariantType(e.target.value as typeof variantType)}
                style={commonInput}
              >
                <option value="none">No variants</option>
                <option value="colour">Colour</option>
                <option value="size">Size</option>
                <option value="material">Material</option>
                <option value="style">Style / Model</option>
                <option value="pack_size">Pack size</option>
                <option value="fit">Fit</option>
                <option value="other">Other</option>
              </select>
            </Field>
            {variantType === "colour" ? (
              <div style={{ marginTop: 10 }}>
                <ColorsEditor
                  value={colors} onChange={setColors}
                  businessId={props.businessId}
                  baseCurrency={currency}
                />
              </div>
            ) : variantType !== "none" ? (
              <div style={{ marginTop: 10 }}>
                <VariantsBuilder value={variants} onChange={setVariants} />
              </div>
            ) : null}
          </div>

          <div style={{ marginTop: 4, paddingTop: 14, borderTop: `1px solid ${theme.divider}` }}>
            <DeliveryEditor scope={market.scope} value={delivery} onChange={setDelivery} productCurrency={currency} />
          </div>
          <div style={{ marginTop: 4, paddingTop: 14, borderTop: `1px solid ${theme.divider}` }}>
            {/* Owner directive 2026-12-05 · the IdentityWholesaleEditor's
                legacy single-tier WholesaleBlock remains hidden; the
                multi-tier editor that previously sat below it has been
                removed in line with the universal Single-Price doctrine.
                The `wholesale`/setWholesale state stays wired to satisfy
                the IdentityWholesaleEditor prop contract and is not
                persisted. */}
            <IdentityWholesaleEditor
              identity={identity} onIdentityChange={setIdentity}
              wholesale={wholesale} onWholesaleChange={setWholesale}
              hideWholesale
            />
          </div>
          <div style={{ marginTop: 4, paddingTop: 14, borderTop: `1px solid ${theme.divider}` }}>
            <ReturnsEditor
              value={returns} onChange={setReturns}
              destinationIsos={exportDestinationIsos}
            />
          </div>

          <div style={{ marginTop: 10, paddingTop: 14, borderTop: `1px solid ${theme.divider}` }}>
            <h2 style={{ fontSize: 15, fontWeight: 800, margin: 0, marginBottom: 12 }}>{props.categoryLabel} details</h2>
            <SpecFormBuilder fields={props.fields} value={spec} onChange={setSpec} />
          </div>

          <div style={{ marginTop: 4, paddingTop: 14, borderTop: `1px solid ${theme.divider}` }}>
            <MarketSelector value={market} onChange={setMarket} />
          </div>

          {error ? (
            <div role="alert" style={{ marginTop: 8, padding: "10px 12px", background: "rgba(200,16,46,0.08)", color: RED, borderRadius: 8, fontSize: 13, fontWeight: 700 }}>
              {error}
            </div>
          ) : null}

          <div style={{ display: "flex", flexWrap: "wrap", gap: 10, marginTop: 10 }}>
            <button
              type="button"
              onClick={() => setShowPreview(true)}
              disabled={submitting !== null}
              style={buttonStyle(INK, true, submitting === null)}
            >
              Preview
            </button>
            <button
              type="button"
              onClick={() => submit("draft", "save")}
              disabled={submitting !== null}
              style={buttonStyle(ACCENT, true, submitting === null)}
            >
              {submitting === "save" ? "Saving…" : "Save changes"}
            </button>
            <button
              type="button"
              onClick={() => submit("live", "publish")}
              disabled={!canSubmit || submitting !== null}
              style={buttonStyle(ACCENT, false, canSubmit && submitting === null)}
            >
              {submitting === "publish" ? "Publishing…" : status === "live" ? "Save & keep live" : "Publish live"}
            </button>
            <button
              type="button"
              onClick={() => {
                if (confirm("Archive this product? It will no longer be visible to buyers.")) {
                  submit("archived", "archive");
                }
              }}
              disabled={submitting !== null}
              style={{ ...buttonStyle(AMBER, true, submitting === null), marginLeft: "auto" }}
            >
              {submitting === "archive" ? "Archiving…" : "Archive"}
            </button>
          </div>
        </div>
      </div>
      {showPreview ? (
        <ProductPreviewModal
          onClose={() => setShowPreview(false)}
          name={name}
          description={description}
          price={price}
          currency={currency}
          images={images}
          stockStatus={stockStatus}
          dispatchTime={dispatchTime}
          status={status}
          categoryLabel={props.categoryLabel}
          businessName={props.businessName}
          variantType={variantType}
          variants={variants}
          colors={colors}
          coverVideo={coverVideo}
          spec={spec}
          fields={props.fields}
        />
      ) : null}
    </main>
    </EditFormThemeCtx.Provider>
  );
}

/**
 * Preview-before-save modal · owner directive 2026-12-02. Renders a
 * read-only approximation of the customer-facing listing from the
 * current (unsaved) form state. Nothing is persisted and no network
 * call is made. The preview is intentionally rendered inline here
 * rather than routing to the real listing page because the real
 * listing page reads the stored row · it would show the OLD state,
 * which defeats the purpose of "preview before save".
 */
function ProductPreviewModal(props: {
  onClose: () => void;
  name: string;
  description: string;
  price: string;
  currency: string;
  images: ProductImagesValue;
  stockStatus: "in_stock" | "low_stock" | "sold_out" | "made_to_order";
  dispatchTime: string;
  status: "draft" | "live" | "archived";
  categoryLabel: string;
  businessName: string;
  variantType: "none" | VariantAxis;
  variants: readonly VariantDraft[];
  colors: ColorsEditorValue;
  coverVideo: CoverVideoDraft;
  spec: Record<string, unknown>;
  fields: readonly SpecFieldConfig[];
}): React.JSX.Element {
  const stored = productImagesToStored(props.images);
  const mainImage = stored.image_url || stored.gallery_urls[0] || "";
  const gallery = stored.gallery_urls.filter((u) => u && u !== mainImage);
  const priceNum = Number(props.price);
  const priceDisplay =
    props.price.trim() !== "" && Number.isFinite(priceNum)
      ? `${props.currency} ${priceNum.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
      : "— no price —";
  const stockLabel: Record<typeof props.stockStatus, string> = {
    in_stock: "In stock",
    low_stock: "Low stock",
    sold_out: "Sold out",
    made_to_order: "Made to order",
  };
  const specEntries = props.fields
    .map((f) => {
      const raw = props.spec[f.key];
      if (raw === undefined || raw === null || raw === "") return null;
      const value =
        typeof raw === "string" || typeof raw === "number" || typeof raw === "boolean"
          ? String(raw)
          : JSON.stringify(raw);
      return { key: f.key, label: f.label ?? f.key, value };
    })
    .filter((x): x is { key: string; label: string; value: string } => x !== null);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Listing preview"
      onClick={props.onClose}
      style={{
        position: "fixed",
        inset: 0,
        background: "rgba(16,32,51,0.55)",
        zIndex: 1000,
        display: "flex",
        alignItems: "flex-start",
        justifyContent: "center",
        padding: "24px 16px",
        overflowY: "auto",
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          background: BG,
          borderRadius: 16,
          maxWidth: 520,
          width: "100%",
          padding: 20,
          boxShadow: "0 10px 40px rgba(16,32,51,0.25)",
          position: "relative",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 10 }}>
          <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: "0.08em", textTransform: "uppercase", color: INK_DIM }}>
            Preview · not yet saved
          </div>
          <button
            type="button"
            onClick={props.onClose}
            aria-label="Close preview"
            style={{
              width: 32,
              height: 32,
              borderRadius: "50%",
              border: `1.5px solid ${RIM}`,
              background: "#FFFFFF",
              color: INK,
              fontSize: 18,
              lineHeight: 1,
              cursor: "pointer",
            }}
          >
            ×
          </button>
        </div>
        <div style={{ marginBottom: 8 }}>
          <StatusChip status={props.status} />
        </div>
        {mainImage ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={mainImage}
            alt={props.name || "Product image"}
            style={{
              width: "100%",
              aspectRatio: "1 / 1",
              objectFit: "cover",
              borderRadius: 12,
              background: "#F2F4F7",
            }}
          />
        ) : (
          <div
            style={{
              width: "100%",
              aspectRatio: "1 / 1",
              borderRadius: 12,
              background: "#F2F4F7",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              color: INK_DIM,
              fontSize: 12,
              fontWeight: 700,
            }}
          >
            No image yet
          </div>
        )}
        {gallery.length > 0 ? (
          <div style={{ display: "flex", gap: 6, marginTop: 8, flexWrap: "wrap" }}>
            {gallery.slice(0, 6).map((u) => (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                key={u}
                src={u}
                alt=""
                style={{
                  width: 54,
                  height: 54,
                  objectFit: "cover",
                  borderRadius: 8,
                  background: "#F2F4F7",
                }}
              />
            ))}
          </div>
        ) : null}
        {props.coverVideo.url ? (
          <div style={{ marginTop: 10, fontSize: 11.5, color: INK_DIM, fontWeight: 700 }}>
            Cover video attached · {Math.max(1, Math.round(props.coverVideo.durationSeconds))}s
          </div>
        ) : null}
        <h2 style={{ fontSize: 18, fontWeight: 800, margin: "12px 0 2px", color: INK }}>
          {props.name.trim() || <span style={{ color: INK_DIM }}>— no name —</span>}
        </h2>
        <div style={{ fontSize: 11.5, color: INK_DIM, marginBottom: 6 }}>
          {props.categoryLabel} · {props.businessName}
        </div>
        <div style={{ fontSize: 20, fontWeight: 800, color: ACCENT, marginBottom: 6 }}>
          {priceDisplay}
        </div>
        <div style={{ fontSize: 12, color: INK_DIM, marginBottom: 10 }}>
          {stockLabel[props.stockStatus]}
          {props.dispatchTime.trim() ? ` · ${props.dispatchTime.trim()}` : ""}
        </div>
        {props.description.trim() ? (
          <p style={{ fontSize: 13.5, lineHeight: 1.5, color: INK, margin: "0 0 12px", whiteSpace: "pre-wrap" }}>
            {props.description.trim()}
          </p>
        ) : (
          <p style={{ fontSize: 12, color: INK_DIM, fontStyle: "italic", margin: "0 0 12px" }}>
            — no description —
          </p>
        )}
        {props.variantType === "colour" && props.colors.entries.length > 0 ? (
          <div style={{ marginBottom: 12 }}>
            <div style={{ fontSize: 11, fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.04em", color: INK_DIM, marginBottom: 6 }}>
              Colours
            </div>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              {props.colors.entries
                .filter((e: ColorEntryDraft) => e.name.trim() && /^#[0-9A-Fa-f]{6}$/.test(e.hex))
                .map((e: ColorEntryDraft) => (
                  <div key={e.hex + e.name} style={{ display: "flex", alignItems: "center", gap: 6, padding: "4px 8px", border: `1px solid ${RIM}`, borderRadius: 999 }}>
                    <span style={{ width: 14, height: 14, borderRadius: "50%", background: e.hex, border: `1px solid ${RIM}` }} />
                    <span style={{ fontSize: 12, fontWeight: 700, color: INK }}>{e.name.trim()}</span>
                  </div>
                ))}
            </div>
          </div>
        ) : null}
        {props.variantType !== "none" && props.variantType !== "colour" && props.variants.length > 0 ? (
          <div style={{ marginBottom: 12 }}>
            <div style={{ fontSize: 11, fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.04em", color: INK_DIM, marginBottom: 6 }}>
              {props.variantType}
            </div>
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
              {props.variants
                .filter((v) => v.name.trim())
                .map((v, i) => (
                  <span key={`${v.name}-${i}`} style={{ padding: "4px 10px", border: `1px solid ${RIM}`, borderRadius: 999, fontSize: 12, fontWeight: 700, color: INK }}>
                    {v.name.trim()}
                  </span>
                ))}
            </div>
          </div>
        ) : null}
        {specEntries.length > 0 ? (
          <div style={{ marginBottom: 12, paddingTop: 10, borderTop: `1px solid ${RIM}` }}>
            <div style={{ fontSize: 11, fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.04em", color: INK_DIM, marginBottom: 6 }}>
              {props.categoryLabel} details
            </div>
            <dl style={{ display: "grid", gridTemplateColumns: "140px 1fr", rowGap: 4, columnGap: 8, margin: 0, fontSize: 12.5 }}>
              {specEntries.map((e) => (
                <React.Fragment key={e.key}>
                  <dt style={{ color: INK_DIM, fontWeight: 700 }}>{e.label}</dt>
                  <dd style={{ margin: 0, color: INK, fontWeight: 600, overflowWrap: "anywhere" }}>{e.value}</dd>
                </React.Fragment>
              ))}
            </dl>
          </div>
        ) : null}
        <div style={{ fontSize: 10.5, color: INK_DIM, fontWeight: 700, fontStyle: "italic", marginTop: 12, paddingTop: 10, borderTop: `1px solid ${RIM}` }}>
          This preview reflects your unsaved changes. Nothing has been written to the catalogue yet · close the preview and use Save changes or Publish live to apply.
        </div>
      </div>
    </div>
  );
}

function buttonStyle(color: string, outlined: boolean, enabled: boolean): React.CSSProperties {
  return {
    padding: "12px 20px",
    borderRadius: 999,
    border: outlined ? `1.5px solid ${color}` : "none",
    background: outlined ? "transparent" : color,
    color: outlined ? color : "#031018",
    fontWeight: 800,
    fontSize: 14,
    cursor: enabled ? "pointer" : "not-allowed",
    opacity: enabled ? 1 : 0.5,
  };
}

function StatusChip(props: { status: "draft" | "live" | "archived" }): React.JSX.Element {
  const palette: Record<typeof props.status, { bg: string; fg: string; label: string }> = {
    draft:    { bg: "rgba(74, 96, 128, 0.14)", fg: INK_DIM, label: "Draft" },
    live:     { bg: "rgba(0, 175, 255, 0.14)", fg: ACCENT,  label: "Live" },
    archived: { bg: "rgba(184, 110, 0, 0.14)", fg: AMBER,   label: "Archived" },
  };
  const p = palette[props.status];
  return (
    <span style={{ display: "inline-block", padding: "2px 8px", background: p.bg, color: p.fg, borderRadius: 999, fontSize: 10.5, fontWeight: 800, letterSpacing: "0.04em", textTransform: "uppercase" }}>
      {p.label}
    </span>
  );
}

/** Mirror of Create form's toCoverVideoPayload. */
function toCoverVideoPayload(v: CoverVideoDraft): Record<string, unknown> | null {
  if (!v.url || v.durationSeconds <= 0) return null;
  const out: Record<string, unknown> = {
    url: v.url,
    duration_seconds: Math.min(Math.max(1, Math.round(v.durationSeconds)), 30),
  };
  if (v.objectPath) out.object_path = v.objectPath;
  return out;
}

/** Mirror of Create form's toColorsPayload. */
function toColorsPayload(v: ColorsEditorValue): Record<string, unknown> {
  const toPenceOpt = (raw: string): number | undefined => {
    const t = raw.trim(); if (t === "") return undefined;
    const n = Number(t); if (!Number.isFinite(n) || n < 0) return undefined;
    return Math.round(n * 100);
  };
  const entries = v.entries
    .filter((e) => e.name.trim().length > 0 && /^#[0-9A-Fa-f]{6}$/.test(e.hex))
    .map((e, i) => {
      const price = toPenceOpt(e.priceMajor);
      const out: Record<string, unknown> = {
        name: e.name.trim(),
        hex: e.hex.toUpperCase(),
        position: i,
      };
      if (price !== undefined) out.price_pence_override = price;
      if (e.imageUrl.trim()) out.image_url = e.imageUrl.trim();
      return out;
    });
  return { entries };
}

/** Mirror of Create form's simplified toReturnsPayload. */
function toReturnsPayload(v: ReturnsDraft): Record<string, unknown> {
  const sellerPolicy: Record<string, unknown> = {};
  if (v.policyText.trim()) sellerPolicy.policy_text = v.policyText.trim();
  if (v.daysOption !== null) sellerPolicy.days_option = v.daysOption;
  return { seller_policy: sellerPolicy };
}

/** Mirror of Create form's toIdentityPayload (simplified 2026-10-31 ·
 *  dims + weight moved to DeliverySpec.package). */
function toIdentityPayload(v: IdentityDraft): Record<string, unknown> {
  const out: Record<string, unknown> = { condition: v.condition };
  // Owner directive 2026-10-31: condition_notes only applies to USED
  // items. Drop stale text when the condition is anything else.
  if (v.condition === "used" && v.conditionNotes.trim()) {
    out.condition_notes = v.conditionNotes.trim();
  }
  const m = v.countryOfManufacture.trim().toUpperCase();
  if (/^[A-Z]{2}$/.test(m)) out.country_of_manufacture = m;
  const o = v.countryOfOrigin.trim().toUpperCase();
  if (/^[A-Z]{2}$/.test(o)) out.country_of_origin = o;
  return out;
}

/** Mirror of Create form's toWholesalePayload (simplified 2026-10-31 ·
 *  single row: min_qty + price_per_piece_pence). */
function toWholesalePayload(v: WholesaleDraft): Record<string, unknown> {
  const toPenceOpt = (raw: string): number | undefined => {
    const t = raw.trim(); if (t === "") return undefined;
    const n = Number(t); if (!Number.isFinite(n) || n < 0) return undefined;
    return Math.round(n * 100);
  };
  const toIntOpt = (raw: string): number | undefined => {
    const t = raw.trim(); if (t === "") return undefined;
    const n = Number(t); if (!Number.isFinite(n) || n < 0) return undefined;
    return Math.round(n);
  };
  const out: Record<string, unknown> = { offered: v.offered };
  const mq = toIntOpt(v.minQty); if (mq !== undefined) out.min_qty = mq;
  const pp = toPenceOpt(v.pricePerPieceMajor); if (pp !== undefined) out.price_per_piece_pence = pp;
  return out;
}

/** Mirror of Create form's toDeliveryPayload. Package dims + weight
 *  shared across local + export; currency inherited from product. */
function toDeliveryPayload(
  v: DeliveryEditorValue,
  scope: "local" | "export" | "both",
  productCurrency: string,
): { package?: unknown; local?: unknown; export?: unknown } {
  const toPenceOpt = (raw: string): number | undefined => {
    const t = raw.trim(); if (t === "") return undefined;
    const n = Number(t); if (!Number.isFinite(n) || n < 0) return undefined;
    return Math.round(n * 100);
  };
  const toPositiveNumOpt = (raw: string): number | undefined => {
    const t = raw.trim(); if (t === "") return undefined;
    const n = Number(t); if (!Number.isFinite(n) || n <= 0) return undefined;
    return n;
  };
  const toPositiveIntOpt = (raw: string): number | undefined => {
    const n = toPositiveNumOpt(raw); return n === undefined ? undefined : Math.round(n);
  };

  const mapLocal = (r: LocalRadiusDraft) => {
    const km = toPositiveIntOpt(r.km);
    const price_pence = toPenceOpt(r.priceMajor);
    if (km === undefined || price_pence === undefined) return null;
    const row: Record<string, unknown> = { km, price_pence, currency: productCurrency };
    const dd = toPositiveIntOpt(r.deliveryDays); if (dd !== undefined) row.delivery_days = dd;
    return row;
  };
  const mapExport = (d: ExportCountryDraft) => {
    const iso = d.iso.trim().toUpperCase();
    const price_pence = toPenceOpt(d.priceMajor);
    if (!/^[A-Z]{2}$/.test(iso) || price_pence === undefined) return null;
    const row: Record<string, unknown> = { iso, price_pence, currency: productCurrency };
    const dd = toPositiveIntOpt(d.deliveryDays); if (dd !== undefined) row.delivery_days = dd;
    return row;
  };

  const out: { package?: unknown; local?: unknown; export?: unknown } = {};
  const pkg: Record<string, unknown> = {};
  if (v.packageInfo.dimensions.trim()) pkg.dimensions = v.packageInfo.dimensions.trim();
  const wkg = toPositiveNumOpt(v.packageInfo.weightKg);
  if (wkg !== undefined) pkg.weight_kg = wkg;
  if (Object.keys(pkg).length > 0) out.package = pkg;

  if (scope === "local" || scope === "both") {
    const radii = v.local.map(mapLocal).filter((x): x is NonNullable<ReturnType<typeof mapLocal>> => x !== null);
    out.local = { radii };
  }
  if (scope === "export" || scope === "both") {
    const countries = v.export.map(mapExport).filter((x): x is NonNullable<ReturnType<typeof mapExport>> => x !== null);
    out.export = { countries };
  }
  return out;
}

/** Mirror of the Create form's toVariantPayload. Drops blank-name
 *  drafts silently. Includes existingId so the server diff-sync knows
 *  which rows are updates vs new inserts. */
function toVariantPayload(drafts: readonly VariantDraft[]) {
  return drafts
    .filter((d) => d.name.trim().length > 0)
    .map((d, i) => {
      const priceRaw = d.priceMajor.trim();
      const priceNum = priceRaw === "" ? null : Number(priceRaw);
      const price_pence =
        priceNum !== null && Number.isFinite(priceNum) && priceNum >= 0
          ? Math.round(priceNum * 100)
          : null;
      return {
        existingId: d.existingId,
        name: d.name.trim(),
        attribute: d.axis === "" ? null : d.axis,
        price_pence,
        stock_status: d.stock === "" ? null : d.stock,
        position: i,
      };
    });
}

function toMarketPayload(v: MarketSelectorValue): { scope: "local" | "export" | "both"; local?: Record<string, unknown>; export?: Record<string, unknown> } {
  const toPence = (raw: unknown): number | undefined => {
    if (raw === undefined || raw === null || raw === "") return undefined;
    const n = Number(raw);
    if (!Number.isFinite(n) || n < 0) return undefined;
    return Math.round(n * 100);
  };
  const cleanLocal = (obj: Record<string, unknown>) => {
    const { price_pence_major, ...rest } = obj;
    const price_pence = toPence(price_pence_major);
    const out: Record<string, unknown> = { ...rest };
    if (price_pence !== undefined) out.price_pence = price_pence;
    return out;
  };
  const cleanExport = (obj: Record<string, unknown>) => {
    const cleaned = cleanLocal(obj);
    const countries = cleaned.countries;
    if (typeof countries === "string") {
      const list = countries.split(",").map((c) => c.trim()).filter(Boolean);
      if (list.length > 0) cleaned.countries = list;
      else delete cleaned.countries;
    }
    return cleaned;
  };
  const payload: { scope: "local" | "export" | "both"; local?: Record<string, unknown>; export?: Record<string, unknown> } = { scope: v.scope };
  if (v.scope === "local" || v.scope === "both") payload.local = cleanLocal(v.local);
  if (v.scope === "export" || v.scope === "both") payload.export = cleanExport(v.export);
  return payload;
}

function Field(props: { label: string; required?: boolean; children: React.ReactNode }): React.JSX.Element {
  const theme = useEditFormTheme();
  return (
    <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
      <span style={{ fontSize: 13, fontWeight: 700, color: theme.ink }}>
        {props.label}
        {props.required ? <span style={{ color: RED, marginLeft: 4 }}>*</span> : null}
      </span>
      {props.children}
    </label>
  );
}

/**
 * Owner directive 2026-12-05 · editable Department + Category picker.
 *
 * Replaces the old immutable "Edit <category>" heading treatment. The
 * picker reads the hardcoded A2 `DEPARTMENTS` taxonomy and emits the
 * two ids together so parent state stays coherent.
 *
 * Behaviour:
 *   · Changing department resets category to the first category of
 *     the newly selected department (every department has ≥1 category
 *     in the sealed taxonomy).
 *   · Changing category fires onChange with the same department id.
 *   · If the product's current department is NOT in the enabled set,
 *     we still surface it in the options list so legacy records remain
 *     editable (the picker is not a department-provisioning tool).
 *   · When either id differs from the server-rendered original props,
 *     a visible warning explains that the category-specific spec blob
 *     will be cleared on save (the server zod schema validates the
 *     spec against the destination category's field set).
 *
 * The picker does not touch the database. The actual move happens on
 * `updateProductAction` via the existing `departmentId` + `categoryId`
 * inputs.
 */
function CategoryPicker(props: {
  readonly departmentId: DepartmentId;
  readonly categoryId: string;
  readonly onChange: (nextDepartmentId: DepartmentId, nextCategoryId: string) => void;
  readonly originalDepartmentId: DepartmentId;
  readonly originalCategoryId: string;
  readonly commonInput: React.CSSProperties;
  readonly theme: EditFormTheme;
}): React.JSX.Element {
  const { departmentId, categoryId, onChange, originalDepartmentId, originalCategoryId, commonInput, theme } = props;

  // Surface enabled departments plus the current one (if it happens to
  // be disabled in the taxonomy) so legacy products stay editable.
  const visibleDepartments = React.useMemo(() => {
    const enabled = DEPARTMENTS.filter((d) => d.enabled);
    const currentInEnabled = enabled.some((d) => d.id === departmentId);
    if (currentInEnabled) return enabled;
    const current = DEPARTMENTS.find((d) => d.id === departmentId);
    return current ? [current, ...enabled] : enabled;
  }, [departmentId]);

  const activeDepartment = React.useMemo(
    () => DEPARTMENTS.find((d) => d.id === departmentId) ?? null,
    [departmentId],
  );

  // If the product's stored category isn't in the active department's
  // category list (data drift), surface it anyway as a disabled option
  // so the user can see what was saved before overriding it.
  const visibleCategories = React.useMemo(() => {
    const list = activeDepartment?.categories ?? [];
    const present = list.some((c) => c.id === categoryId);
    if (present || !categoryId) return list;
    return [{ id: categoryId, label: `${categoryId} · unknown` } as const, ...list];
  }, [activeDepartment, categoryId]);

  const changed = departmentId !== originalDepartmentId || categoryId !== originalCategoryId;

  function handleDepartmentChange(nextDeptId: string): void {
    const nextDept = DEPARTMENTS.find((d) => d.id === nextDeptId);
    if (!nextDept) return;
    const nextCat = nextDept.categories[0];
    if (!nextCat) return;
    onChange(nextDept.id, nextCat.id);
  }

  function handleCategoryChange(nextCatId: string): void {
    onChange(departmentId, nextCatId);
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "1fr 1fr",
          gap: 10,
        }}
      >
        <Field label="Department" required>
          <select
            value={departmentId}
            onChange={(e) => handleDepartmentChange(e.target.value)}
            style={commonInput}
          >
            {visibleDepartments.map((d) => (
              <option key={d.id} value={d.id}>
                {d.label}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Category" required>
          <select
            value={categoryId}
            onChange={(e) => handleCategoryChange(e.target.value)}
            style={commonInput}
          >
            {visibleCategories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </select>
        </Field>
      </div>
      {changed ? (
        <div
          role="status"
          style={{
            padding: "10px 12px",
            borderRadius: 10,
            border: `1px dashed ${theme.rim}`,
            background: theme.bg,
            color: theme.inkDim,
            fontSize: 12,
            lineHeight: 1.4,
          }}
        >
          <strong style={{ color: theme.ink, fontWeight: 800 }}>Category will be moved on save.</strong>{" "}
          Category-specific specification fields (dimensions, material,
          certifications &amp; other structured attributes) will be cleared
          because the destination category has its own field set. Core
          fields (name, description, price, images, availability, status,
          supplier &amp; wholesale data) are preserved. Re-enter the new
          category&rsquo;s spec after saving.
        </div>
      ) : null}
    </div>
  );
}

/**
 * HQ-admin banner: supplier cost input + 45% markup recommendation +
 * interest stats. Rendered only in `embedded` mode by the drawer caller.
 *
 * The banner never silently overwrites the selling-price field · the
 * "Apply 45% markup" button prompts confirmation. Owner-sealed
 * 2026-12-02 pricing rule:
 *   SELLING PRICE = SUPPLIER PURCHASE COST × 1.45
 */
function AdminMarkupAndStatsBanner(props: {
  readonly sourcePriceIdrText: string;
  readonly onSourcePriceChange: (next: string) => void;
  readonly parsedSourcePriceIdr: number | null;
  readonly onApplyMarkup: (recommendedSellingIdr: number) => void;
  readonly stats: PerProductInterestSummary | null;
  readonly currency: string;
}): React.JSX.Element {
  const hasCost =
    props.parsedSourcePriceIdr !== null && props.parsedSourcePriceIdr > 0;
  const markupIdr = hasCost
    ? computeMarkedUpSellingPriceIdr(props.parsedSourcePriceIdr!) -
      props.parsedSourcePriceIdr!
    : 0;
  const recommendedSellingIdr = hasCost
    ? computeMarkedUpSellingPriceIdr(props.parsedSourcePriceIdr!)
    : 0;
  const currencyNote =
    props.currency !== "IDR"
      ? ` · note: product is priced in ${props.currency}, markup uses IDR`
      : "";

  return (
    <section
      aria-label="HQ admin · supplier cost + markup + interest stats"
      data-nex-hq-admin-markup-banner
      style={{
        marginBottom: 16,
        padding: 14,
        borderRadius: 12,
        border: "1px solid rgba(181,131,26,0.35)",
        background: "linear-gradient(180deg, #FFFBF0 0%, #FFF6DF 100%)",
        color: "#2A2416",
        display: "flex",
        flexDirection: "column",
        gap: 12,
      }}
    >
      <div
        style={{
          fontSize: 10.5,
          fontWeight: 700,
          color: "#8A6A10",
          textTransform: "uppercase",
          letterSpacing: "0.12em",
        }}
      >
        HQ admin · pricing + interest
      </div>

      {/* Row 1 · markup */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "minmax(0, 1fr) auto auto auto auto",
          gap: 10,
          alignItems: "end",
        }}
      >
        <Field label={`Supplier purchase cost (IDR)${currencyNote}`}>
          <NexInput
            type="number"
            value={props.sourcePriceIdrText}
            onChange={(next) => props.onSourcePriceChange(next)}
            min={0}
            step="1"
            placeholder="e.g. 100000"
            planes={["numbers"]}
            style={{
              ...COMMON_INPUT,
              background: "#FFFFFF",
              borderColor: "rgba(181,131,26,0.4)",
            }}
          />
        </Field>
        <MarkupStat
          label={`Markup (${X_RATED_MARKUP_PERCENT_LABEL})`}
          value={hasCost ? formatIdr(markupIdr) : "—"}
        />
        <MarkupStat
          label="Recommended selling"
          value={hasCost ? formatIdr(recommendedSellingIdr) : "—"}
          emphasise
        />
        <MarkupStat
          label="Markup rule"
          value="× 1.45"
          mono
        />
        <button
          type="button"
          disabled={!hasCost}
          onClick={() => props.onApplyMarkup(recommendedSellingIdr)}
          data-nex-apply-markup-button
          style={{
            padding: "10px 14px",
            borderRadius: 10,
            border: "1px solid rgba(181,131,26,0.4)",
            background: hasCost ? "#B5831A" : "#D8CDA4",
            color: "#FFFFFF",
            fontSize: 13,
            fontWeight: 700,
            cursor: hasCost ? "pointer" : "not-allowed",
            whiteSpace: "nowrap",
          }}
        >
          Apply 45% markup
        </button>
      </div>

      {/* Row 2 · interest stats */}
      <div
        aria-label="Interest stats (last 30 days)"
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(5, minmax(0, 1fr))",
          gap: 8,
          padding: "10px 12px",
          borderRadius: 10,
          background: "rgba(255,255,255,0.65)",
          border: "1px solid rgba(181,131,26,0.2)",
        }}
      >
        <StatCell label="Views (30d)" m={props.stats?.views.events ?? null} />
        <StatCell label="Taps (30d)" m={props.stats?.taps.events ?? null} />
        <StatCell label="Saves (30d)" m={props.stats?.saves.events ?? null} />
        <StatCell
          label="Enquiries (30d)"
          m={props.stats?.enquiries.events ?? null}
        />
        <StatCell
          label="Completed orders (30d)"
          m={props.stats?.completedOrders.events ?? null}
        />
      </div>
    </section>
  );
}

function MarkupStat(props: {
  readonly label: string;
  readonly value: string;
  readonly emphasise?: boolean;
  readonly mono?: boolean;
}): React.JSX.Element {
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        gap: 2,
        minWidth: 110,
      }}
    >
      <span
        style={{
          fontSize: 10.5,
          fontWeight: 700,
          color: "#6E6552",
          textTransform: "uppercase",
          letterSpacing: "0.08em",
        }}
      >
        {props.label}
      </span>
      <span
        style={{
          fontSize: props.emphasise ? 15 : 13,
          fontWeight: props.emphasise ? 800 : 700,
          color: "#2A2416",
          fontFamily: props.mono
            ? "ui-monospace, Menlo, monospace"
            : undefined,
          whiteSpace: "nowrap",
        }}
      >
        {props.value}
      </span>
    </div>
  );
}

function StatCell(props: {
  readonly label: string;
  readonly m: MetricState | null;
}): React.JSX.Element {
  const value = props.m ? metricNumber(props.m) : "—";
  const unavailable = props.m?.state === "unavailable";
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        gap: 2,
      }}
    >
      <span
        style={{
          fontSize: 10,
          fontWeight: 700,
          color: "#6E6552",
          textTransform: "uppercase",
          letterSpacing: "0.08em",
        }}
      >
        {props.label}
      </span>
      <span
        title={unavailable ? `unavailable: ${(props.m as { reason: string }).reason}` : undefined}
        style={{
          fontSize: 16,
          fontWeight: 800,
          color: unavailable ? "#948A73" : "#2A2416",
        }}
      >
        {value}
      </span>
    </div>
  );
}
