"use client";

// src/app/nex-native/hq/shops/[businessSlug]/_edit-product-drawer.tsx
//
// HQ admin · product edit slide-out drawer. Owner-authorised 2026-12-02.
// Opens from the right at 60vw with a dimmed backdrop, loads the full
// EditProductFormClient payload via the admin-only server action, and
// wires onSaved/onCancel so the drawer closes (and refreshes the HQ
// product list) instead of routing the whole app away.

import * as React from "react";
import { useRouter } from "next/navigation";
import { EditProductFormClient } from "@/app/nex-native/manage/products/[productId]/edit/_edit-client";
import {
  fetchEditProductInitialAction,
  type FetchEditProductInitialResult,
} from "./_edit-product-fetch-action";
import type { EditProductInitialPayload } from "@/lib/nex-native/hq-shop/edit-product-initial";
import type { PerProductInterestSummary } from "@/lib/nex-native/seller-insights/seller-insight-types";
import { HQ } from "@/components/nex-native/hq/hq-palette";

// Owner directive 2026-12-02 Cycle 7 · "edit product page is showing
// white color for product cards when select". Drawer chrome uses the
// HQ dark charcoal palette so the Edit surface matches the product
// cards behind it instead of blasting white.
const PANEL_BG = HQ.bgPanel;
const HEADER_BG = HQ.bgSurface;
const INK = HQ.inkPrimary;
const INK_DIM = HQ.inkDim;
const RIM = HQ.border;

export interface EditProductDrawerProps {
  /** Product id to edit · when null the drawer is closed. */
  readonly productId: string | null;
  /** Called when the drawer should close (× button, backdrop click, Esc). */
  readonly onClose: () => void;
  /**
   * Called after a successful save, with the saved product id.
   * The drawer refreshes the parent route and then calls onClose.
   */
  readonly onSaved?: (productId: string) => void;
}

export function EditProductDrawer(props: EditProductDrawerProps): React.JSX.Element | null {
  const router = useRouter();
  const open = props.productId !== null;

  const [state, setState] = React.useState<
    | { kind: "idle" }
    | { kind: "loading" }
    | { kind: "error"; message: string }
    | {
        kind: "ready";
        payload: EditProductInitialPayload;
        stats: PerProductInterestSummary | null;
      }
  >({ kind: "idle" });

  // Load payload whenever the drawer opens for a new productId.
  React.useEffect(() => {
    if (!open || props.productId === null) {
      setState({ kind: "idle" });
      return;
    }
    let cancelled = false;
    setState({ kind: "loading" });
    fetchEditProductInitialAction(props.productId)
      .then((res: FetchEditProductInitialResult) => {
        if (cancelled) return;
        if (!res.ok) {
          setState({ kind: "error", message: humanErrorFor(res.code) });
        } else {
          setState({ kind: "ready", payload: res.payload, stats: res.stats });
        }
      })
      .catch((e: unknown) => {
        if (cancelled) return;
        setState({
          kind: "error",
          message: e instanceof Error ? e.message : String(e),
        });
      });
    return () => {
      cancelled = true;
    };
  }, [open, props.productId]);

  // Esc to close.
  React.useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") props.onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, props]);

  // Lock body scroll while drawer is open.
  React.useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);

  if (!open) return null;

  const handleSaved = (savedId: string) => {
    if (props.onSaved) props.onSaved(savedId);
    router.refresh();
    props.onClose();
  };

  return (
    <div
      data-nex-hq-product-edit-drawer
      role="dialog"
      aria-modal="true"
      aria-label="Edit product"
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 1000,
      }}
    >
      {/* Full-page panel · owner directive 2026-12-02: edit uses the
          page area, not a narrow side box. */}
      <div
        style={{
          position: "absolute",
          inset: 0,
          background: PANEL_BG,
          overflowY: "auto",
          overflowX: "hidden",
          display: "flex",
          flexDirection: "column",
        }}
      >
        {/* Persistent header · always visible so a stuck state never
            traps the admin inside an empty panel. */}
        <header
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            padding: "12px 20px",
            borderBottom: `1px solid ${RIM}`,
            background: HEADER_BG,
            position: "sticky",
            top: 0,
            zIndex: 1,
            flex: "0 0 auto",
          }}
        >
          <div
            style={{
              fontSize: 13,
              fontWeight: 700,
              color: INK,
              fontFamily: "Inter, system-ui, sans-serif",
              letterSpacing: 0.2,
            }}
          >
            Edit product · admin
          </div>
          <button
            type="button"
            onClick={props.onClose}
            aria-label="Close drawer"
            style={{
              width: 32,
              height: 32,
              borderRadius: "50%",
              border: `1.5px solid ${HQ.borderStrong}`,
              background: HQ.bgCard,
              color: INK,
              fontSize: 18,
              lineHeight: 1,
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            ×
          </button>
        </header>
        <div style={{ flex: "1 1 auto", minHeight: 0 }}>
          {state.kind === "idle" || state.kind === "loading" ? (
            <DrawerStatus>Loading product…</DrawerStatus>
          ) : state.kind === "error" ? (
            <DrawerStatus tone="error">
              <strong style={{ display: "block", marginBottom: 6 }}>
                Could not load product
              </strong>
              {state.message}
            </DrawerStatus>
          ) : (
            <EditProductFormClient
              {...state.payload}
              embedded
              adminStats={state.stats}
              onSaved={handleSaved}
              onCancel={props.onClose}
            />
          )}
        </div>
      </div>
    </div>
  );
}

function humanErrorFor(
  code: Extract<FetchEditProductInitialResult, { ok: false }>["code"],
): string {
  switch (code) {
    case "not-signed-in":
      return "You are not signed in.";
    case "not-admin":
      return "Admin access required.";
    case "not-found":
      return "This product no longer exists.";
    case "no-spec":
      return "Product category spec is unresolved.";
    default:
      return "Unknown error.";
  }
}

function DrawerStatus(props: {
  readonly children: React.ReactNode;
  readonly tone?: "error";
}): React.JSX.Element {
  return (
    <div
      style={{
        padding: 24,
        color: props.tone === "error" ? "#C8102E" : INK_DIM,
        fontFamily: "Inter, system-ui, sans-serif",
        fontSize: 14,
      }}
    >
      {props.children}
    </div>
  );
}

