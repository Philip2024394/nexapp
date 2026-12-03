"use client";

// src/components/nex-native/hq/activate-live-button.tsx
//
// Owner-approved 2026-12-03 (Cycle-10 M6) · HQ-only "Activate Live"
// button for the landscape product card. Renders four states:
//
//   · already-live   — dimmed "✓ LIVE" chip, no-op click
//   · ready          — accent "Activate Live" button → confirm → call action
//   · blocked        — disabled "Blocked (N)" button + blocker chip list
//   · archived       — dimmed "Archived" chip, no-op click (archived
//                      products must be unarchived via Edit first)
//
// The button is PURELY a readiness-gated wrapper around
// `activateProductAction`. It NEVER flips `status` locally; the server
// is the source of truth and re-runs readiness server-side before
// touching the DB.
//
// The visible readiness result is a SNAPSHOT computed by the parent
// landscape card at render time (so the UI can show blockers without
// a network round-trip). The server re-computes on click; the action
// result overrides the snapshot if they disagree.

import * as React from "react";
import { HQ } from "./hq-palette";
import type {
  ReadinessBlocker,
  ReadinessResult,
} from "@/lib/nex-native/hq-shop/readiness";
import type { ActivateProductResult } from "@/app/nex-native/hq/shops/[businessSlug]/_activate-product-action";

export interface ActivateLiveButtonProps {
  readonly productId: string;
  readonly productName: string | null;
  readonly currentStatus: "draft" | "live" | "archived";
  /** Snapshot computed by the parent (landscape card) · the server
   *  re-computes authoritatively on click. */
  readonly readiness: ReadinessResult;
  /** Server action reference · injectable so the button can be used
   *  outside the shop-detail page without hard-wiring the import. */
  readonly onActivate: (input: {
    readonly productId: string;
  }) => Promise<ActivateProductResult>;
}

const buttonBase: React.CSSProperties = {
  width: "100%",
  padding: "7px 10px",
  borderRadius: 8,
  fontSize: 11.5,
  fontWeight: 700,
  letterSpacing: "0.04em",
  textTransform: "uppercase",
  cursor: "pointer",
  textAlign: "center",
  border: "1px solid transparent",
  lineHeight: 1.2,
};

const chipBase: React.CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  gap: 4,
  padding: "2px 7px",
  borderRadius: 999,
  fontSize: 10,
  fontWeight: 700,
  letterSpacing: "0.04em",
  textTransform: "uppercase",
  lineHeight: 1.25,
  border: "1px solid transparent",
};

export function ActivateLiveButton({
  productId,
  productName,
  currentStatus,
  readiness,
  onActivate,
}: ActivateLiveButtonProps): React.JSX.Element {
  const [busy, setBusy] = React.useState(false);
  const [lastResult, setLastResult] =
    React.useState<ActivateProductResult | null>(null);
  const [confirmOpen, setConfirmOpen] = React.useState(false);

  // Pick an effective readiness: the last server result trumps the
  // client snapshot when present.
  const serverReadiness =
    lastResult && !lastResult.ok && lastResult.readiness
      ? lastResult.readiness
      : null;
  const effective = serverReadiness ?? readiness;

  if (currentStatus === "live") {
    return (
      <div
        data-nex-hq-activate-live-state="already-live"
        style={{
          ...buttonBase,
          background: HQ.passBg,
          color: HQ.passFg,
          border: `1px solid ${HQ.passBorder}`,
          cursor: "default",
        }}
      >
        ✓ Live
      </div>
    );
  }

  if (currentStatus === "archived") {
    return (
      <div
        data-nex-hq-activate-live-state="archived"
        title="Archived · unarchive via Edit before activating"
        style={{
          ...buttonBase,
          background: HQ.archivedBg,
          color: HQ.archivedFg,
          border: `1px solid ${HQ.borderSoft}`,
          cursor: "default",
        }}
      >
        Archived
      </div>
    );
  }

  // currentStatus === "draft" from here on.
  const isReady = effective.status === "READY";
  const blockerCount = effective.blockers.length;

  async function handleActivateClick(): Promise<void> {
    if (busy) return;
    setBusy(true);
    try {
      const result = await onActivate({ productId });
      setLastResult(result);
      setConfirmOpen(false);
      if (result.ok) {
        // The parent revalidatePath pipeline will refresh the row.
        // No further client-side state change is needed; the row
        // will re-render with currentStatus === "live".
      }
    } catch (err) {
      setLastResult({
        ok: false,
        code: "activation-failed",
        message:
          err instanceof Error ? err.message : "Unknown activation error",
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      data-nex-hq-activate-live
      data-nex-hq-activate-live-state={isReady ? "ready" : "blocked"}
      data-nex-hq-activate-live-blockers={String(blockerCount)}
      style={{
        display: "flex",
        flexDirection: "column",
        gap: 4,
      }}
    >
      {isReady ? (
        !confirmOpen ? (
          <button
            type="button"
            onClick={() => setConfirmOpen(true)}
            disabled={busy}
            data-nex-hq-activate-live-cta="ready"
            style={{
              ...buttonBase,
              background: HQ.accent,
              color: HQ.accentInk,
              border: `1px solid ${HQ.accent}`,
              opacity: busy ? 0.6 : 1,
            }}
          >
            Activate Live
          </button>
        ) : (
          <div
            data-nex-hq-activate-live-confirm
            style={{
              display: "flex",
              flexDirection: "column",
              gap: 4,
              padding: 6,
              borderRadius: 8,
              background: HQ.accentSoftBg,
              border: `1px solid ${HQ.accentSoftBorder}`,
            }}
          >
            <span
              style={{
                fontSize: 10,
                fontWeight: 700,
                letterSpacing: "0.04em",
                color: HQ.inkPrimary,
                textAlign: "center",
                lineHeight: 1.3,
              }}
            >
              Publish {productName ?? "this product"} to the live shop?
            </span>
            <div style={{ display: "flex", gap: 4 }}>
              <button
                type="button"
                onClick={handleActivateClick}
                disabled={busy}
                data-nex-hq-activate-live-cta="confirm"
                style={{
                  ...buttonBase,
                  flex: 1,
                  background: HQ.accent,
                  color: HQ.accentInk,
                  border: `1px solid ${HQ.accent}`,
                  opacity: busy ? 0.6 : 1,
                }}
              >
                {busy ? "…" : "Confirm"}
              </button>
              <button
                type="button"
                onClick={() => setConfirmOpen(false)}
                disabled={busy}
                data-nex-hq-activate-live-cta="cancel"
                style={{
                  ...buttonBase,
                  flex: 1,
                  background: HQ.bgTile,
                  color: HQ.inkPrimary,
                  border: `1px solid ${HQ.borderStrong}`,
                }}
              >
                Cancel
              </button>
            </div>
          </div>
        )
      ) : (
        <button
          type="button"
          disabled
          title={blockerCount > 0 ? "Readiness blockers prevent activation" : undefined}
          data-nex-hq-activate-live-cta="blocked"
          style={{
            ...buttonBase,
            background: HQ.missingBg,
            color: HQ.missingFg,
            border: `1px solid ${HQ.missingBorder}`,
            cursor: "not-allowed",
            opacity: 0.85,
          }}
        >
          {blockerCount === 0
            ? "Readiness pending"
            : `Blocked · ${blockerCount}`}
        </button>
      )}

      {/* Blocker chip list · only when BLOCKED. */}
      {!isReady && blockerCount > 0 ? (
        <ul
          data-nex-hq-activate-live-blocker-list
          style={{
            listStyle: "none",
            margin: 0,
            padding: 0,
            display: "flex",
            flexDirection: "column",
            gap: 3,
          }}
        >
          {effective.blockers.map((b: ReadinessBlocker) => (
            <li
              key={b.key}
              data-nex-hq-activate-live-blocker={b.key}
              title={b.detail ?? undefined}
              style={{
                ...chipBase,
                background: HQ.missingBg,
                color: HQ.missingFg,
                border: `1px solid ${HQ.missingBorder}`,
              }}
            >
              {b.label}
            </li>
          ))}
        </ul>
      ) : null}

      {/* Server result surface · shown when the last server call
          returned a diagnostic that the client should display. */}
      {lastResult && !lastResult.ok && lastResult.code === "activation-gate-closed" ? (
        <span
          data-nex-hq-activate-live-gate-closed
          style={{
            ...chipBase,
            background: HQ.reviewBg,
            color: HQ.reviewFg,
            border: `1px solid ${HQ.reviewBorder}`,
          }}
        >
          Gate closed · owner approval pending
        </span>
      ) : null}
      {lastResult && !lastResult.ok && lastResult.code === "activation-failed" ? (
        <span
          data-nex-hq-activate-live-failure
          style={{
            ...chipBase,
            background: HQ.missingBg,
            color: HQ.missingFg,
            border: `1px solid ${HQ.missingBorder}`,
          }}
        >
          Activation failed
        </span>
      ) : null}
    </div>
  );
}
