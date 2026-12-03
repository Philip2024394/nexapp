"use client";

// src/components/nex-native/hq/supplier-source-button.tsx
//
// HQ-only · "Open original supplier page" button.
// -----------------------------------------------------------------------------
// Owner directive 2026-12-02 (cycle 2): the HQ admin (platform admin
// AND shop owner) must be able to click one button on any admin
// product row and open the supplier page that product was originally
// sourced from. Appears on:
//   · HQ shop Panel 2b   (platform admin · /nex-native/hq/shops/[slug])
//   · merchant product list, merchant order detail, buyer-interest
//     page  (shop owner · /nex-native/manage/*)
//
// Doctrine
//   · NEVER customer-facing · caller is responsible for HQ / owner
//     gating before this component ever renders.
//   · External-link safety: `target="_blank"` + `rel="noopener
//     noreferrer nofollow"` so the supplier page can't control the HQ
//     tab and so SEO credit does not flow to the supplier.
//   · Fabrication-free: VERIFIED + a parseable https(s) URL is the
//     ONLY state that wires a working link. MISSING / DEAD / UNKNOWN
//     all render a disabled button with the reason — the user sees
//     exactly what the manifest says, no pretend link.
//   · Two-step click: the first click reveals an inline "Open supplier
//     page?" confirm row so a stray tap on a mobile list doesn't fling
//     the admin off-platform to a third-party page. Second click
//     actually navigates.

import { useState } from "react";
import type {
  SupplierEvidenceStatus,
  SupplierSourceRecord,
} from "@/lib/nex-native/hq-shop/supplier-source-service";
import { HQ } from "./hq-palette";

export interface SupplierSourceButtonProps {
  /** SKU of the product the admin is looking at. Always rendered so
   *  an operator can grep the UI for the SKU even in the MISSING
   *  state. */
  readonly sku: string | null;
  /** The supplier record for this SKU · null when the manifest has
   *  no entry for this SKU at all (i.e. the product is outside the
   *  X-Rated pilot scope). */
  readonly record: SupplierSourceRecord | null;
  /** Compact · for inline use in dense list rows (Panel 2b). */
  readonly compact?: boolean;
}

export function SupplierSourceButton({
  sku,
  record,
  compact = false,
}: SupplierSourceButtonProps) {
  const [confirming, setConfirming] = useState(false);

  // No record in manifest at all (product outside pilot scope).
  if (record == null) {
    return (
      <DisabledChip
        compact={compact}
        label="No supplier record"
        detail={sku ? `sku: ${sku}` : null}
      />
    );
  }

  const status: SupplierEvidenceStatus = record.evidenceStatus;
  const url = record.supplierUrl;

  if (status === "MISSING" || url == null) {
    return (
      <DisabledChip
        compact={compact}
        label="No source recorded"
        detail={record.brandHint ? `brand hint: ${record.brandHint}` : null}
      />
    );
  }
  if (status === "DEAD") {
    return (
      <DisabledChip
        compact={compact}
        label="Source URL dead"
        detail={record.supplierName ? `was: ${record.supplierName}` : null}
      />
    );
  }
  if (status === "UNKNOWN") {
    return (
      <DisabledChip
        compact={compact}
        label="Source status unknown"
        detail={null}
      />
    );
  }

  // VERIFIED + URL present · render the working two-step link.
  const supplierHost = (() => {
    try {
      return new URL(url).host.replace(/^www\./, "");
    } catch {
      return null;
    }
  })();

  // Owner directive 2026-12-02 · host-aware palette so an admin can
  // recognise the supplier platform at a glance (Shopee red, Tokopedia
  // green, Amazon yellow, eBay green). Fallback keeps the original
  // green so non-named hosts continue to render as before.
  //
  // Cycle 8 scope correction (owner-sealed 2026-12-02) · Alibaba and
  // 1688 are NOT approved X-Rated sourcing marketplaces. Their palette
  // branch has been removed; any legacy supplier URL pointing at those
  // hosts will now render with the default fallback palette rather than
  // being treated as an approved brand.
  const palette = hostPalette(supplierHost);

  // Cycle 4 · dark-bg treatment. The step-1 chip now uses a solid
  // brand-coloured background so it is clearly identified as a
  // branded CTA on the dark card chrome, rather than the earlier
  // light-cream chip which clashed on charcoal.
  const buttonStyle: React.CSSProperties = {
    appearance: "none",
    display: "inline-flex",
    alignItems: "center",
    gap: 6,
    padding: compact ? "4px 10px" : "6px 12px",
    border: `1px solid ${palette.border}`,
    background: palette.solidBg,
    color: palette.solidFg,
    borderRadius: 999,
    fontSize: compact ? 11 : 12.5,
    lineHeight: 1.2,
    fontWeight: 700,
    cursor: "pointer",
    fontFamily: "inherit",
    boxShadow: "0 1px 2px rgba(0,0,0,0.35)",
  };

  if (!confirming) {
    return (
      <button
        type="button"
        data-nex-supplier-source-button
        data-sku={sku ?? undefined}
        data-status="VERIFIED"
        onClick={() => setConfirming(true)}
        style={buttonStyle}
        aria-label={
          supplierHost
            ? `Open original supplier page at ${supplierHost}`
            : "Open original supplier page"
        }
        title={
          supplierHost ? `Open supplier page (${supplierHost})` : undefined
        }
      >
        <span aria-hidden="true">↗</span>
        <span>Open supplier page</span>
        {supplierHost ? (
          <span
            style={{
              opacity: 0.7,
              fontWeight: 500,
              fontFamily:
                "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace",
            }}
          >
            {supplierHost}
          </span>
        ) : null}
      </button>
    );
  }

  // Second step · the real external link. Clicking this really
  // navigates. A Cancel button alongside returns to step 1.
  return (
    <span
      data-nex-supplier-source-confirm
      data-sku={sku ?? undefined}
      data-nex-supplier-host-palette={palette.key}
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 6,
        padding: compact ? "3px 8px" : "5px 10px",
        border: `1px solid ${palette.border}`,
        background: HQ.bgSurface,
        borderRadius: 999,
        fontSize: compact ? 11 : 12.5,
        fontFamily: "inherit",
      }}
    >
      <span
        style={{
          color: HQ.inkBody,
          fontWeight: 600,
          marginRight: 2,
        }}
      >
        Open external page?
      </span>
      <a
        href={url}
        target="_blank"
        rel="noopener noreferrer nofollow"
        data-nex-supplier-source-link
        onClick={() => setConfirming(false)}
        style={{
          appearance: "none",
          padding: "3px 10px",
          border: `1px solid ${palette.border}`,
          background: palette.solidBg,
          color: palette.solidFg,
          borderRadius: 999,
          fontSize: compact ? 11 : 12.5,
          fontWeight: 700,
          textDecoration: "none",
          cursor: "pointer",
          boxShadow: "0 1px 2px rgba(0,0,0,0.3)",
        }}
      >
        Open ↗
      </a>
      <button
        type="button"
        onClick={() => setConfirming(false)}
        style={{
          appearance: "none",
          padding: "3px 10px",
          border: `1px solid ${HQ.borderStrong}`,
          background: "transparent",
          color: HQ.inkDim,
          borderRadius: 999,
          fontSize: compact ? 11 : 12.5,
          fontWeight: 600,
          cursor: "pointer",
          fontFamily: "inherit",
        }}
      >
        Cancel
      </button>
    </span>
  );
}

// Owner directive 2026-12-02 · map supplier host → brand palette.
// `bg` + `fg` + `border` apply to the pill chip (step 1). `solidBg`
// + `solidFg` apply to the confirm "Open ↗" button (step 2). Hosts
// that aren't recognised fall through to the original green chip.
interface SupplierHostPalette {
  readonly key: string;
  readonly bg: string;
  readonly fg: string;
  readonly border: string;
  readonly solidBg: string;
  readonly solidFg: string;
}

function hostPalette(host: string | null): SupplierHostPalette {
  const h = (host ?? "").toLowerCase();
  if (h.includes("shopee")) {
    return {
      key: "shopee",
      bg: "#FFF1EE",
      fg: "#B22A14",
      border: "#EE4D2D",
      solidBg: "#EE4D2D",
      solidFg: "#FFFFFF",
    };
  }
  if (h.includes("tokopedia")) {
    return {
      key: "tokopedia",
      bg: "#E7F8E8",
      fg: "#026B08",
      border: "#03AC0E",
      solidBg: "#03AC0E",
      solidFg: "#FFFFFF",
    };
  }
  // Alibaba / 1688 palette removed 2026-12-02 (Cycle 8 scope correction).
  // Those hosts are NOT approved X-Rated sourcing marketplaces; any
  // legacy supplier URL on those hosts now falls through to the default
  // palette below rather than rendering as a recognised supplier brand.
  if (h.includes("amazon")) {
    return {
      key: "amazon",
      bg: "#FFF8CC",
      fg: "#0F1111",
      border: "#D9B70B",
      solidBg: "#FFD814",
      solidFg: "#0F1111",
    };
  }
  if (h.includes("ebay")) {
    return {
      key: "ebay",
      bg: "#F1F7E0",
      fg: "#3F5C04",
      border: "#86B817",
      solidBg: "#86B817",
      solidFg: "#FFFFFF",
    };
  }
  // Fallback · the original emerald scheme.
  return {
    key: "default",
    bg: "#ECFDF5",
    fg: "#065F46",
    border: "#047857",
    solidBg: "#047857",
    solidFg: "#FFFFFF",
  };
}

function DisabledChip(props: {
  compact: boolean;
  label: string;
  detail: string | null;
}) {
  return (
    <span
      data-nex-supplier-source-disabled
      data-reason={props.label}
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 6,
        padding: props.compact ? "3px 10px" : "5px 12px",
        border: `1px dashed ${HQ.borderStrong}`,
        background: HQ.bgSurface,
        color: HQ.inkDim,
        borderRadius: 999,
        fontSize: props.compact ? 11 : 12.5,
        fontWeight: 600,
        fontFamily: "inherit",
        cursor: "not-allowed",
      }}
      aria-disabled="true"
      title={props.detail ?? props.label}
    >
      <span aria-hidden="true" style={{ color: HQ.inkMuted }}>
        ⊘
      </span>
      <span>{props.label}</span>
      {props.detail ? (
        <span
          style={{
            opacity: 0.75,
            fontWeight: 500,
            color: HQ.inkMuted,
            fontFamily:
              "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace",
          }}
        >
          {props.detail}
        </span>
      ) : null}
    </span>
  );
}
