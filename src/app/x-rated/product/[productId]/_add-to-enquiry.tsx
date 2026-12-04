"use client";

// src/app/x-rated/product/[productId]/_add-to-enquiry.tsx
//
// Owner-directive 2026-12-05 · "Add to Order Enquiry" control on the
// product page. Qty picker + Add button that writes into the shared
// nex_cart_v1 localStorage key via the x-rated-public/order-enquiry-
// client helpers. Enquiry-only — no stock reserve · no price lock ·
// no payment capture. Separate from the WhatsApp direct-enquire CTA
// (both coexist · WhatsApp = "message us now", Add = "queue this
// product for a multi-item enquiry").

import * as React from "react";
import { XRATED } from "@/lib/nex-native/x-rated-public/palette";
import {
  addXRatedLine,
  type XRatedAddPayload,
} from "@/lib/nex-native/x-rated-public/order-enquiry-client";

export function XRatedAddToEnquiry({
  product,
}: {
  readonly product: XRatedAddPayload;
}): React.JSX.Element {
  const [qty, setQty] = React.useState(1);
  const [added, setAdded] = React.useState(false);

  // Owner directive 2026-12-05 revision · the count + "View enquiry →"
  // row used to live at the bottom of this card. It was removed when
  // the header enquiry icon (XRatedHeaderEnquiryIcon) became the
  // single source of truth for "how many items are on my enquiry" +
  // one-tap navigation to the enquiry page. Keeping both would double
  // up the affordance and let the two counts visibly drift if a
  // future hydration race ever desynced them.

  function handleAdd(): void {
    addXRatedLine(product, qty);
    setAdded(true);
    // Clear the "Added" affordance after a short beat so a buyer who
    // keeps adding can see fresh feedback each time.
    window.setTimeout(() => setAdded(false), 2200);
  }

  return (
    <section
      data-nex-xrated-add-to-enquiry
      style={{
        display: "flex",
        flexDirection: "column",
        gap: 10,
        padding: 14,
        background: XRATED.bgCard,
        border: `1px solid ${XRATED.border}`,
        borderRadius: 16,
      }}
    >
      <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
        <span style={{ fontWeight: 900, fontSize: 14, color: XRATED.inkPrimary }}>
          Add to Order Enquiry
        </span>
        <span style={{ color: XRATED.inkDim, fontSize: 12, lineHeight: 1.4 }}>
          Building a multi-product enquiry? Select a quantity, add to your
          enquiry and continue browsing. Nothing is committed — we review
          and confirm availability + lead time before anything proceeds.
        </span>
      </div>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 10,
          flexWrap: "wrap",
        }}
      >
        <div
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 8,
            padding: "4px 6px",
            border: `1px solid ${XRATED.border}`,
            borderRadius: 999,
            background: XRATED.bgPage,
          }}
        >
          <button
            type="button"
            aria-label="Decrease quantity"
            onClick={() => setQty((q) => Math.max(1, q - 1))}
            style={{
              width: 30,
              height: 30,
              borderRadius: 999,
              background: XRATED.bgSoft,
              border: `1px solid ${XRATED.border}`,
              fontSize: 18,
              fontWeight: 900,
              cursor: "pointer",
              color: XRATED.inkPrimary,
            }}
          >
            −
          </button>
          <span
            data-nex-xrated-add-qty
            style={{
              minWidth: 28,
              textAlign: "center",
              fontWeight: 900,
              fontSize: 15,
              color: XRATED.inkPrimary,
            }}
          >
            {qty}
          </span>
          <button
            type="button"
            aria-label="Increase quantity"
            onClick={() => setQty((q) => q + 1)}
            style={{
              width: 30,
              height: 30,
              borderRadius: 999,
              background: XRATED.bgSoft,
              border: `1px solid ${XRATED.border}`,
              fontSize: 18,
              fontWeight: 900,
              cursor: "pointer",
              color: XRATED.inkPrimary,
            }}
          >
            +
          </button>
        </div>
        <button
          type="button"
          data-nex-xrated-add-submit
          onClick={handleAdd}
          style={{
            flex: "1 1 180px",
            padding: "12px 18px",
            borderRadius: 999,
            background: "#FF7A1A",
            color: "#000000",
            border: "1px solid #CC5200",
            fontSize: 13,
            fontWeight: 900,
            letterSpacing: "0.04em",
            textTransform: "uppercase",
            cursor: "pointer",
          }}
        >
          {added ? "Added ✓" : "Add to Order Enquiry"}
        </button>
      </div>
    </section>
  );
}
