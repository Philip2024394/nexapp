"use client";

// src/components/nex-native/hq/bulk-pricing-intel-editor.tsx
//
// Cycle 6 Phase C · owner-sealed 2026-12-02. HQ-only inline editor
// for the admin bulk-pricing intelligence overlay at
// `nex_product.spec.__bulk_pricing_intel`. Displays the current tier
// intel, lets the admin add/edit/remove rows, and persists via the
// `upsertBulkPricingIntelAction` server action.
//
// The editor is strictly ADMIN INTELLIGENCE:
//   · It does NOT change the product's selling price (price_pence).
//   · It does NOT change the buyer-facing wholesale tiers.
//   · Non-standard markup (outside 45 % ± 0.5 %) is flagged clearly
//     per tier · owner rule: "a non-standard bulk markup must be
//     clearly flagged and must never silently substitute for the
//     single-item markup."
//
// Rendered inside the HQ panel · never imported on a customer-facing
// surface. HQ admin role is re-asserted inside the server action.

import * as React from "react";
import { useRouter } from "next/navigation";
import { HQ } from "@/components/nex-native/hq/hq-palette";
import {
  deriveTierMarkupPct,
  deriveTierProfitPencePerPiece,
  isMarkupNonStandard,
} from "@/lib/nex-native/bulk-pricing-intel/parse";
import { computeTierFigures } from "@/lib/nex-native/bulk-pricing-intel/tier-math";
import {
  STANDARD_MARKUP_PCT,
  type BulkPricingIntel,
  type BulkPricingTierIntel,
} from "@/lib/nex-native/bulk-pricing-intel/types";
import { upsertBulkPricingIntelAction } from "@/app/nex-native/hq/_actions/upsert-bulk-pricing-intel";

/* -------------------------------------------------------------------- */
/* Helpers                                                               */
/* -------------------------------------------------------------------- */

function pounds(pence: number | null): string {
  return pence !== null && Number.isFinite(pence)
    ? (pence / 100).toFixed(2)
    : "";
}

function parsePounds(raw: string): number | null {
  const trimmed = raw.trim();
  if (trimmed === "") return null;
  const n = Number.parseFloat(trimmed);
  if (!Number.isFinite(n) || n < 0) return null;
  return Math.round(n * 100);
}

function parsePositiveInt(raw: string): number | null {
  const trimmed = raw.trim();
  if (trimmed === "") return null;
  const n = Number.parseFloat(trimmed);
  if (!Number.isFinite(n) || n <= 0) return null;
  return Math.round(n);
}

function parseMarkup(raw: string): number | null {
  const trimmed = raw.trim();
  if (trimmed === "") return null;
  const n = Number.parseFloat(trimmed);
  if (!Number.isFinite(n) || n < -100 || n > 1000) return null;
  return Math.round(n * 10) / 10;
}

function formatGbp(pence: number | null): string {
  if (pence === null) return "—";
  return new Intl.NumberFormat("en-GB", {
    style: "currency",
    currency: "GBP",
  }).format(pence / 100);
}

/* -------------------------------------------------------------------- */
/* Draft row shape · editor-local only                                   */
/* -------------------------------------------------------------------- */

interface DraftRow {
  readonly rowId: string;
  readonly minQtyInput: string;
  readonly sellPriceInput: string;
  readonly landedCostInput: string;
  readonly markupInput: string;
  readonly evidenceRef: string;
  readonly notes: string;
}

let rowIdCounter = 0;
function freshRowId(): string {
  rowIdCounter += 1;
  return `tier-${rowIdCounter}-${Date.now()}`;
}

function tierToDraft(t: BulkPricingTierIntel): DraftRow {
  return {
    rowId: freshRowId(),
    minQtyInput: String(t.minQty),
    sellPriceInput: pounds(t.sellPricePerPiecePence),
    landedCostInput: pounds(t.landedCostPerPiecePence),
    markupInput:
      t.markupPct !== null && Number.isFinite(t.markupPct)
        ? t.markupPct.toFixed(1)
        : "",
    evidenceRef: t.evidenceRef ?? "",
    notes: t.notes ?? "",
  };
}

function blankDraftRow(): DraftRow {
  return {
    rowId: freshRowId(),
    minQtyInput: "",
    sellPriceInput: "",
    landedCostInput: "",
    markupInput: "",
    evidenceRef: "",
    notes: "",
  };
}

/* -------------------------------------------------------------------- */
/* Public API                                                            */
/* -------------------------------------------------------------------- */

export interface BulkPricingIntelEditorProps {
  readonly productId: string;
  readonly productName: string | null;
  /** Fallback single-item landed cost from `__landed_cost` · when a
   *  tier has no explicit `landedCostPerPiecePence`, the derived
   *  markup/profit are shown against this value and the UI explicitly
   *  labels them "same landed cost · no evidenced bulk discount". */
  readonly singleItemLandedCostPence: number | null;
  readonly intel: BulkPricingIntel;
  readonly revalidatePath?: string;
  readonly onSaved?: () => void;
}

export function BulkPricingIntelEditor({
  productId,
  productName,
  singleItemLandedCostPence,
  intel,
  revalidatePath,
  onSaved,
}: BulkPricingIntelEditorProps): React.JSX.Element {
  const router = useRouter();
  const [rows, setRows] = React.useState<DraftRow[]>(() =>
    intel.tiers.length === 0 ? [] : intel.tiers.map(tierToDraft),
  );
  const [isSaving, setIsSaving] = React.useState(false);
  const [feedback, setFeedback] = React.useState<
    | { readonly tone: "success"; readonly msg: string }
    | { readonly tone: "error"; readonly msg: string }
    | null
  >(null);

  function patchRow(rowId: string, patch: Partial<DraftRow>) {
    setRows((prev) =>
      prev.map((r) => (r.rowId === rowId ? { ...r, ...patch } : r)),
    );
  }

  function addRow() {
    setRows((prev) => [...prev, blankDraftRow()]);
  }

  function removeRow(rowId: string) {
    setRows((prev) => prev.filter((r) => r.rowId !== rowId));
  }

  async function onSave() {
    setIsSaving(true);
    setFeedback(null);
    try {
      const payloadTiers = rows
        .map((r) => {
          const minQty = parsePositiveInt(r.minQtyInput);
          if (minQty === null) return null;
          return {
            minQty,
            sellPricePerPiecePence: parsePounds(r.sellPriceInput),
            landedCostPerPiecePence: parsePounds(r.landedCostInput),
            markupPct: parseMarkup(r.markupInput),
            evidenceRef:
              r.evidenceRef.trim().length === 0 ? null : r.evidenceRef.trim(),
            notes: r.notes.trim().length === 0 ? null : r.notes.trim(),
          };
        })
        .filter((t): t is NonNullable<typeof t> => t !== null);

      const result = await upsertBulkPricingIntelAction({
        productId,
        tiers: payloadTiers,
        revalidatePath,
      });
      if (result.ok) {
        setFeedback({
          tone: "success",
          msg: `Saved · ${result.tiersWritten} tier(s) written · no selling-price or approval changes made.`,
        });
        onSaved?.();
        router.refresh();
      } else {
        setFeedback({ tone: "error", msg: `Save failed · ${result.error}` });
      }
    } catch {
      setFeedback({ tone: "error", msg: "Save failed · unexpected error" });
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <section
      data-nex-hq-bulk-pricing-editor={productId}
      style={{
        background: HQ.bgSurface,
        border: `1px solid ${HQ.border}`,
        borderRadius: 8,
        padding: "12px 14px",
        color: HQ.inkBody,
      }}
    >
      <header
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "baseline",
          marginBottom: 8,
          gap: 12,
        }}
      >
        <div>
          <h4
            style={{
              margin: 0,
              fontSize: 12,
              fontWeight: 600,
              letterSpacing: "0.04em",
              textTransform: "uppercase",
              color: HQ.inkPrimary,
            }}
          >
            Bulk pricing intelligence
          </h4>
          <p style={{ margin: "4px 0 0", fontSize: 11, color: HQ.inkDim }}>
            {productName ?? "This product"} · per-tier cost + markup + profit.
            Standard markup is {STANDARD_MARKUP_PCT} %; non-standard tiers are
            flagged. This editor NEVER changes the selling price.
          </p>
        </div>
        <div style={{ display: "flex", gap: 6 }}>
          <button
            type="button"
            onClick={addRow}
            data-nex-hq-bulk-add
            style={{
              background: HQ.bgTile,
              color: HQ.inkPrimary,
              border: `1px solid ${HQ.border}`,
              borderRadius: 6,
              padding: "4px 10px",
              fontSize: 11,
              cursor: "pointer",
            }}
          >
            + Add tier
          </button>
          <button
            type="button"
            onClick={onSave}
            disabled={isSaving}
            data-nex-hq-bulk-save
            style={{
              background: HQ.accent,
              color: HQ.accentInk,
              border: `1px solid ${HQ.accentSoftBorder}`,
              borderRadius: 6,
              padding: "4px 12px",
              fontSize: 11,
              fontWeight: 600,
              cursor: isSaving ? "progress" : "pointer",
              opacity: isSaving ? 0.6 : 1,
            }}
          >
            {isSaving ? "Saving…" : "Save tiers"}
          </button>
        </div>
      </header>

      {rows.length === 0 ? (
        <p
          data-nex-hq-bulk-empty
          style={{
            fontSize: 11,
            color: HQ.inkDim,
            background: HQ.bgTile,
            border: `1px dashed ${HQ.borderDashed}`,
            borderRadius: 6,
            padding: "10px 12px",
            margin: 0,
          }}
        >
          No bulk tiers recorded yet. Add a tier to capture per-piece landed
          cost + markup. Admin intelligence only · buyer-facing wholesale tiers
          live in the separate wholesale editor.
        </p>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          {rows.map((row) => (
            <BulkTierRow
              key={row.rowId}
              row={row}
              singleItemLandedCostPence={singleItemLandedCostPence}
              onPatch={(patch) => patchRow(row.rowId, patch)}
              onRemove={() => removeRow(row.rowId)}
            />
          ))}
        </div>
      )}

      {feedback && (
        <p
          data-nex-hq-bulk-feedback={feedback.tone}
          style={{
            marginTop: 10,
            fontSize: 11,
            color: feedback.tone === "success" ? HQ.passFg : HQ.missingFg,
            background:
              feedback.tone === "success" ? HQ.passBg : HQ.missingBg,
            border: `1px solid ${
              feedback.tone === "success" ? HQ.passBorder : HQ.missingBorder
            }`,
            borderRadius: 6,
            padding: "6px 10px",
          }}
        >
          {feedback.msg}
        </p>
      )}

      <p
        style={{
          margin: "10px 0 0",
          fontSize: 10,
          color: HQ.inkMuted,
          lineHeight: 1.4,
        }}
      >
        Rule · a bulk tier with no evidenced landed-cost override uses the
        single-item landed cost ({formatGbp(singleItemLandedCostPence)}) and is
        labelled accordingly in derived figures. Non-standard markup is never
        allowed to silently replace the standard {STANDARD_MARKUP_PCT} %.
      </p>
    </section>
  );
}

/* -------------------------------------------------------------------- */
/* Single row                                                            */
/* -------------------------------------------------------------------- */

interface BulkTierRowProps {
  readonly row: DraftRow;
  readonly singleItemLandedCostPence: number | null;
  readonly onPatch: (patch: Partial<DraftRow>) => void;
  readonly onRemove: () => void;
}

function BulkTierRow({
  row,
  singleItemLandedCostPence,
  onPatch,
  onRemove,
}: BulkTierRowProps): React.JSX.Element {
  const minQty = parsePositiveInt(row.minQtyInput);
  const sellPence = parsePounds(row.sellPriceInput);
  const landedOverridePence = parsePounds(row.landedCostInput);
  const recordedMarkup = parseMarkup(row.markupInput);
  const landedIsFallback = landedOverridePence === null;
  // Owner Req 2 · delegate the seven-figure math to the shared helper so
  // the editor view and the DB round-trip tests agree on every row.
  const figures = computeTierFigures(
    {
      minQty: minQty ?? 0,
      sellPricePerPiecePence: sellPence,
      landedCostPerPiecePence: landedOverridePence,
      markupPct: recordedMarkup,
      isNonStandardMarkup: false,
      evidenceRef: null,
      notes: null,
    },
    singleItemLandedCostPence,
  );
  const derivedMarkup = deriveTierMarkupPct(sellPence, figures.unitLandedPence);
  const perPieceProfit = deriveTierProfitPencePerPiece(
    sellPence,
    figures.unitLandedPence,
  );
  const effectiveMarkup = figures.markupPct;
  const nonStandard = figures.isNonStandardMarkup;

  return (
    <div
      data-nex-hq-bulk-tier-row
      style={{
        background: HQ.bgTile,
        border: `1px solid ${nonStandard ? HQ.reviewBorder : HQ.border}`,
        borderRadius: 6,
        padding: "8px 10px",
        display: "grid",
        gridTemplateColumns:
          "minmax(72px, 90px) minmax(100px, 1fr) minmax(100px, 1fr) minmax(70px, 90px) auto",
        gap: 8,
        alignItems: "end",
      }}
    >
      <Field
        label="Min qty"
        value={row.minQtyInput}
        inputMode="numeric"
        onChange={(v) => onPatch({ minQtyInput: v })}
        placeholder="e.g. 12"
        data-attr="nex-hq-bulk-min-qty"
      />
      <Field
        label="Sell £/piece"
        value={row.sellPriceInput}
        inputMode="decimal"
        onChange={(v) => onPatch({ sellPriceInput: v })}
        placeholder="e.g. 1.80"
        data-attr="nex-hq-bulk-sell"
      />
      <Field
        label={`Landed £/piece${landedIsFallback ? " (fallback)" : ""}`}
        value={row.landedCostInput}
        inputMode="decimal"
        onChange={(v) => onPatch({ landedCostInput: v })}
        placeholder={
          singleItemLandedCostPence !== null
            ? `fallback ${formatGbp(singleItemLandedCostPence)}`
            : "no single-item landed cost"
        }
        data-attr="nex-hq-bulk-landed"
      />
      <Field
        label="Markup %"
        value={row.markupInput}
        inputMode="decimal"
        onChange={(v) => onPatch({ markupInput: v })}
        placeholder={
          derivedMarkup !== null ? `auto ${derivedMarkup.toFixed(1)}` : ""
        }
        data-attr="nex-hq-bulk-markup"
      />
      <button
        type="button"
        onClick={onRemove}
        data-nex-hq-bulk-remove
        aria-label="Remove tier"
        style={{
          background: "transparent",
          color: HQ.inkDim,
          border: `1px solid ${HQ.border}`,
          borderRadius: 6,
          padding: "4px 8px",
          fontSize: 11,
          cursor: "pointer",
        }}
      >
        Remove
      </button>

      {/* Owner Req 2 · seven admin-facing figures per tier. "Qty · unit
          sell · total sell · unit landed · total gross profit · markup
          % · gross margin %" plus a non-standard-markup flag. */}
      <div
        data-nex-hq-bulk-derived
        style={{
          gridColumn: "1 / -1",
          display: "flex",
          flexWrap: "wrap",
          gap: 10,
          marginTop: 4,
          padding: "6px 8px",
          background: HQ.bgSurface,
          border: `1px solid ${HQ.borderSoft}`,
          borderRadius: 4,
          fontSize: 11,
        }}
      >
        <DerivedCell
          label="Qty"
          value={minQty !== null ? String(minQty) : "—"}
          dataAttr="nex-hq-bulk-derived-qty"
        />
        <DerivedCell
          label="Unit sell"
          value={formatGbp(figures.unitSellPence)}
          dataAttr="nex-hq-bulk-derived-unit-sell"
        />
        <DerivedCell
          label="Total sell"
          value={formatGbp(figures.totalSellPence)}
          dataAttr="nex-hq-bulk-derived-total-sell"
        />
        <DerivedCell
          label="Unit landed"
          value={formatGbp(figures.unitLandedPence)}
          suffix={landedIsFallback ? "(from single-item)" : null}
          dataAttr="nex-hq-bulk-derived-landed"
        />
        <DerivedCell
          label="Total landed"
          value={formatGbp(figures.totalLandedPence)}
          dataAttr="nex-hq-bulk-derived-total-landed"
        />
        <DerivedCell
          label="£ profit / piece"
          value={formatGbp(perPieceProfit)}
          dataAttr="nex-hq-bulk-derived-profit"
        />
        <DerivedCell
          label="Total gross profit"
          value={formatGbp(figures.totalGrossProfitPence)}
          dataAttr="nex-hq-bulk-derived-total-profit"
        />
        <DerivedCell
          label="Markup"
          value={
            effectiveMarkup !== null ? `${effectiveMarkup.toFixed(1)} %` : "—"
          }
          suffix={nonStandard ? "non-standard" : null}
          emphasis={nonStandard ? "warning" : "neutral"}
          dataAttr="nex-hq-bulk-derived-markup"
        />
        <DerivedCell
          label="Gross margin"
          value={
            figures.grossMarginPct !== null
              ? `${figures.grossMarginPct.toFixed(2)} %`
              : "—"
          }
          dataAttr="nex-hq-bulk-derived-margin"
        />
      </div>

      {/* Evidence + notes row · minimal controls */}
      <div
        style={{
          gridColumn: "1 / -1",
          display: "grid",
          gridTemplateColumns: "minmax(100px, 1fr) minmax(140px, 2fr)",
          gap: 8,
          marginTop: 2,
        }}
      >
        <Field
          label="Evidence ref"
          value={row.evidenceRef}
          onChange={(v) => onPatch({ evidenceRef: v })}
          placeholder="quote #, PO, email id"
          data-attr="nex-hq-bulk-evidence"
        />
        <Field
          label="Notes (admin only)"
          value={row.notes}
          onChange={(v) => onPatch({ notes: v })}
          placeholder="e.g. 10 % lot discount confirmed by supplier"
          data-attr="nex-hq-bulk-notes"
        />
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------- */
/* Primitives                                                            */
/* -------------------------------------------------------------------- */

interface FieldProps {
  readonly label: string;
  readonly value: string;
  readonly onChange: (v: string) => void;
  readonly inputMode?: React.HTMLAttributes<HTMLInputElement>["inputMode"];
  readonly placeholder?: string;
  readonly "data-attr"?: string;
}

function Field(props: FieldProps): React.JSX.Element {
  return (
    <label style={{ display: "flex", flexDirection: "column", gap: 2 }}>
      <span
        style={{
          fontSize: 10,
          color: HQ.inkMuted,
          letterSpacing: "0.03em",
          textTransform: "uppercase",
        }}
      >
        {props.label}
      </span>
      <input
        type="text"
        value={props.value}
        onChange={(e) => props.onChange(e.target.value)}
        inputMode={props.inputMode}
        placeholder={props.placeholder}
        data-attr={props["data-attr"]}
        style={{
          background: HQ.bgInput,
          color: HQ.inkPrimary,
          border: `1px solid ${HQ.border}`,
          borderRadius: 4,
          padding: "4px 8px",
          fontSize: 12,
          width: "100%",
        }}
      />
    </label>
  );
}

interface DerivedCellProps {
  readonly label: string;
  readonly value: string;
  readonly suffix?: string | null;
  readonly emphasis?: "warning" | "neutral";
  readonly dataAttr: string;
}

function DerivedCell({
  label,
  value,
  suffix,
  emphasis = "neutral",
  dataAttr,
}: DerivedCellProps): React.JSX.Element {
  const color = emphasis === "warning" ? HQ.reviewFg : HQ.inkBody;
  return (
    <span data-attr={dataAttr} style={{ display: "flex", gap: 4 }}>
      <span style={{ color: HQ.inkMuted }}>{label}:</span>
      <span style={{ color, fontWeight: 600 }}>{value}</span>
      {suffix && (
        <span style={{ color: HQ.inkMuted, fontStyle: "italic" }}>
          {suffix}
        </span>
      )}
    </span>
  );
}
