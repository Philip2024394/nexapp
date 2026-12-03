"use client";

// src/components/nex-native/hq/landed-cost-editor.tsx
//
// Owner directive 2026-12-02 rulebook Parts 7 + 8 · HQ-only landed
// cost + 45 % markup recorder. Lets an admin record supplier cost
// (pence OR IDR), freight, duty/VAT, handling, other — and see the
// auto-computed landed unit cost and recommended selling price at
// the current markup (default 45 %).
//
// INVARIANT · this editor NEVER changes `nex_product.price_pence`.
// It writes to `nex_product.spec.__landed_cost` only. The admin must
// separately edit the product's selling price if they want to apply
// the recommendation. The form shows a prominent reminder of this.
//
// HQ-admin only — rendered inside the HQ panel which is already
// gated upstream. The server action re-asserts the admin role so no
// client-side bypass helps.

import * as React from "react";
import { useRouter } from "next/navigation";
import { upsertLandedCostAction } from "@/app/nex-native/hq/_actions/upsert-landed-cost";
import { computeLandedAndRecommended } from "@/lib/nex-native/landed-cost/markup";
import {
  DEFAULT_MARKUP_PCT,
  type LandedCostRecord,
} from "@/lib/nex-native/landed-cost/types";

const CREAM_BORDER = "#E4D9B8";
const CREAM_BORDER_SOFT = "#EFE7CD";
const CREAM_INK = "#2A2416";
const CREAM_INK_DIM = "#6E6552";
const CREAM_INK_MUTED = "#948A73";
const CREAM_INPUT_BG = "#FFFEF8";
const WARN_BG = "rgba(181,131,26,0.10)";
const WARN_BORDER = "rgba(181,131,26,0.45)";

type Draft = {
  supplierCostInput: string;
  supplierCostIdrInput: string;
  freightInput: string;
  dutyVatInput: string;
  handlingInput: string;
  otherInput: string;
  markupPctInput: string;
  notes: string;
};

function pounds(pence: number | null): string {
  return pence !== null ? (pence / 100).toFixed(2) : "";
}

function recordToDraft(record: LandedCostRecord): Draft {
  return {
    supplierCostInput: pounds(record.supplierCostPence),
    supplierCostIdrInput:
      record.supplierCostIdr !== null ? String(record.supplierCostIdr) : "",
    freightInput: pounds(record.freightPence),
    dutyVatInput: pounds(record.dutyVatPence),
    handlingInput: pounds(record.handlingPence),
    otherInput: pounds(record.otherPence),
    markupPctInput:
      record.markupPct !== null && Number.isFinite(record.markupPct)
        ? record.markupPct.toFixed(1)
        : String(DEFAULT_MARKUP_PCT),
    notes: record.notes ?? "",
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

function parseMarkup(raw: string): number {
  const trimmed = raw.trim();
  if (trimmed === "") return DEFAULT_MARKUP_PCT;
  const n = Number.parseFloat(trimmed);
  if (!Number.isFinite(n) || n < 0 || n > 10_000) return DEFAULT_MARKUP_PCT;
  return Math.round(n * 10) / 10;
}

function formatPenceLabel(pence: number | null): string {
  if (pence === null) return "—";
  return new Intl.NumberFormat("en-GB", {
    style: "currency",
    currency: "GBP",
  }).format(pence / 100);
}

export interface LandedCostEditorProps {
  readonly productId: string;
  readonly productName: string | null;
  readonly actualPricePence: number | null;
  readonly landed: LandedCostRecord;
  readonly revalidatePath?: string;
  readonly onSaved?: () => void;
}

export function LandedCostEditor({
  productId,
  productName,
  actualPricePence,
  landed,
  revalidatePath,
  onSaved,
}: LandedCostEditorProps): React.JSX.Element {
  const router = useRouter();
  const [draft, setDraft] = React.useState<Draft>(() => recordToDraft(landed));
  const [saving, setSaving] = React.useState(false);
  const [feedback, setFeedback] = React.useState<string | null>(null);

  React.useEffect(() => {
    setDraft(recordToDraft(landed));
  }, [landed]);

  const supplierCostPence = parsePounds(draft.supplierCostInput);
  const freightPence = parsePounds(draft.freightInput);
  const dutyVatPence = parsePounds(draft.dutyVatInput);
  const handlingPence = parsePounds(draft.handlingInput);
  const otherPence = parsePounds(draft.otherInput);
  const markupPct = parseMarkup(draft.markupPctInput);

  const { landedUnitCostPence, recommendedPricePence, isProvisional } =
    computeLandedAndRecommended(
      {
        supplierCostPence,
        freightPence,
        dutyVatPence,
        handlingPence,
        otherPence,
      },
      markupPct,
    );

  const diffFromActual =
    recommendedPricePence !== null && actualPricePence !== null
      ? recommendedPricePence - actualPricePence
      : null;
  const diffPercent =
    recommendedPricePence !== null && actualPricePence !== null && actualPricePence > 0
      ? ((recommendedPricePence - actualPricePence) / actualPricePence) * 100
      : null;

  async function handleSave(evt: React.FormEvent): Promise<void> {
    evt.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      const result = await upsertLandedCostAction({
        productId,
        supplierCostPence,
        supplierCostIdr: parseIntField(draft.supplierCostIdrInput),
        freightPence,
        dutyVatPence,
        handlingPence,
        otherPence,
        markupPct,
        notes: draft.notes.trim() === "" ? null : draft.notes.trim(),
        revalidatePath,
      });
      if (result.ok) {
        setFeedback("Saved · recommendation only, selling price unchanged.");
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

  return (
    <form
      onSubmit={handleSave}
      data-nex-hq-landed-cost-editor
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
        Landed cost · 45 % markup · HQ only
      </div>

      {/* Owner-invariant reminder · rulebook Part 8. */}
      <div
        style={{
          padding: "6px 10px",
          borderRadius: 7,
          background: WARN_BG,
          border: `1px dashed ${WARN_BORDER}`,
          fontSize: 11,
          color: CREAM_INK,
          marginBottom: 8,
          lineHeight: 1.4,
        }}
      >
        <strong>Recommendation only.</strong> Saving this form NEVER changes the
        actual X-Rated selling price. If you want to apply the recommended
        price, open <em>Edit product</em> separately and update the price field
        there.
        {productName ? (
          <span style={{ color: CREAM_INK_DIM }}> ({productName})</span>
        ) : null}
      </div>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
          gap: 10,
        }}
      >
        <div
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
            Cost components (GBP)
          </div>
          <FieldRow label="Supplier">
            <input
              type="number"
              step="0.01"
              min="0"
              value={draft.supplierCostInput}
              onChange={(e) =>
                setDraft({ ...draft, supplierCostInput: e.target.value })
              }
              data-nex-hq-landed-cost-supplier
              style={inputStyle}
              placeholder="£ per unit"
            />
            <input
              type="number"
              step="1"
              min="0"
              value={draft.supplierCostIdrInput}
              onChange={(e) =>
                setDraft({ ...draft, supplierCostIdrInput: e.target.value })
              }
              data-nex-hq-landed-cost-supplier-idr
              style={{ ...inputStyle, width: 120 }}
              placeholder="IDR (optional)"
              title="Supplier cost in IDR. Optional — informational only, not used in landed-cost arithmetic."
            />
          </FieldRow>
          <FieldRow label="Freight">
            <input
              type="number"
              step="0.01"
              min="0"
              value={draft.freightInput}
              onChange={(e) =>
                setDraft({ ...draft, freightInput: e.target.value })
              }
              data-nex-hq-landed-cost-freight
              style={inputStyle}
              placeholder="£ per unit"
            />
          </FieldRow>
          <FieldRow label="Duty / VAT">
            <input
              type="number"
              step="0.01"
              min="0"
              value={draft.dutyVatInput}
              onChange={(e) =>
                setDraft({ ...draft, dutyVatInput: e.target.value })
              }
              data-nex-hq-landed-cost-duty-vat
              style={inputStyle}
              placeholder="£ per unit"
            />
          </FieldRow>
          <FieldRow label="Handling">
            <input
              type="number"
              step="0.01"
              min="0"
              value={draft.handlingInput}
              onChange={(e) =>
                setDraft({ ...draft, handlingInput: e.target.value })
              }
              data-nex-hq-landed-cost-handling
              style={inputStyle}
              placeholder="£ per unit"
            />
          </FieldRow>
          <FieldRow label="Other">
            <input
              type="number"
              step="0.01"
              min="0"
              value={draft.otherInput}
              onChange={(e) =>
                setDraft({ ...draft, otherInput: e.target.value })
              }
              data-nex-hq-landed-cost-other
              style={inputStyle}
              placeholder="£ per unit"
            />
          </FieldRow>
        </div>

        <div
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
            Recommendation (auto)
          </div>
          <SummaryRow
            label="Landed unit cost"
            value={formatPenceLabel(landedUnitCostPence)}
            testAttr="data-nex-hq-landed-cost-landed-total"
          />
          <FieldRow label="Markup">
            <input
              type="number"
              step="0.1"
              min="0"
              max="10000"
              value={draft.markupPctInput}
              onChange={(e) =>
                setDraft({ ...draft, markupPctInput: e.target.value })
              }
              data-nex-hq-landed-cost-markup
              style={{ ...inputStyle, width: 80 }}
              placeholder={String(DEFAULT_MARKUP_PCT)}
            />
            <span style={{ fontSize: 11, color: CREAM_INK_DIM }}>
              % (default {DEFAULT_MARKUP_PCT} %)
            </span>
          </FieldRow>
          <SummaryRow
            label="Recommended price"
            value={formatPenceLabel(recommendedPricePence)}
            testAttr="data-nex-hq-landed-cost-recommended"
            emphasise
          />
          {isProvisional ? (
            <div
              data-nex-hq-landed-cost-provisional
              style={{
                marginTop: 4,
                fontSize: 10,
                fontWeight: 700,
                letterSpacing: "0.08em",
                textTransform: "uppercase",
                color: "#9A6A05",
              }}
              title="Some cost components are missing · recommendation is provisional"
            >
              Provisional · missing components
            </div>
          ) : null}
          <SummaryRow
            label="Current selling price"
            value={formatPenceLabel(actualPricePence)}
            testAttr="data-nex-hq-landed-cost-actual-price"
          />
          {diffFromActual !== null && diffPercent !== null ? (
            <div
              data-nex-hq-landed-cost-diff-from-actual
              style={{
                fontSize: 10.5,
                color: CREAM_INK_DIM,
                marginTop: 2,
              }}
              title="Difference between the recommended price and the current actual selling price. The actual price is NEVER changed by this editor."
            >
              {diffFromActual === 0
                ? "Recommended = current price"
                : `${diffFromActual > 0 ? "+" : "-"}${formatPenceLabel(Math.abs(diffFromActual))} (${diffFromActual > 0 ? "+" : "-"}${Math.abs(diffPercent).toFixed(1)} %) vs current`}
            </div>
          ) : null}
        </div>
      </div>

      <div style={{ marginTop: 8 }}>
        <label
          style={{
            display: "block",
            fontSize: 10,
            fontWeight: 700,
            letterSpacing: "0.1em",
            textTransform: "uppercase",
            color: CREAM_INK_MUTED,
            marginBottom: 4,
          }}
        >
          Notes
          <textarea
            value={draft.notes}
            onChange={(e) => setDraft({ ...draft, notes: e.target.value })}
            data-nex-hq-landed-cost-notes
            style={{
              ...inputStyle,
              display: "block",
              width: "100%",
              minHeight: 54,
              marginTop: 4,
              fontSize: 12,
              resize: "vertical",
            }}
            maxLength={2048}
            placeholder="e.g. supplier quote 2026-12-02 · freight estimated from previous shipment"
          />
        </label>
      </div>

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
          data-nex-hq-landed-cost-save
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
          {saving ? "Saving…" : "Save landed cost"}
        </button>
        {feedback ? (
          <span
            data-nex-hq-landed-cost-feedback
            style={{ fontSize: 11, color: CREAM_INK_DIM }}
          >
            {feedback}
          </span>
        ) : null}
      </div>
    </form>
  );
}

function SummaryRow({
  label,
  value,
  testAttr,
  emphasise = false,
}: {
  label: string;
  value: string;
  testAttr: string;
  emphasise?: boolean;
}): React.JSX.Element {
  const attrs: Record<string, string> = { [testAttr]: "" };
  return (
    <div
      {...attrs}
      style={{
        display: "flex",
        justifyContent: "space-between",
        alignItems: "baseline",
        gap: 8,
        padding: "2px 0",
      }}
    >
      <span style={{ fontSize: 11, color: CREAM_INK_DIM }}>{label}</span>
      <span
        style={{
          fontSize: emphasise ? 15 : 12.5,
          fontWeight: 700,
          color: CREAM_INK,
        }}
      >
        {value}
      </span>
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
