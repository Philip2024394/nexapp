// src/components/nex-native/x-rated-public/XRatedHeaderEnquiryIcon.tsx
//
// Owner directive 2026-12-05 (revision) · persistent header affordance
// so buyers can always see how many items are on their enquiry and
// reach the /x-rated/order-enquiry page in one tap. Mirrors the
// existing nex-native HeaderCartIcon behaviour but is scoped to the
// X-Rated public cart slice:
//   - Reads only lines whose `shop_id === XRATED_BUSINESS_ID`
//     via readXRatedLines().
//   - Listens to `nex-xrated-order-enquiry-changed` + native `storage`
//     via subscribeXRatedCart (never the main nex-native cart event,
//     so a nex-native cart change in the same browser does NOT update
//     this badge).
//   - Links to `/x-rated/order-enquiry` (NOT `/nex-native/cart`).
// Aria label says "Order Enquiry" per the Order-Enquiry Model
// doctrine (2026-12-05) · the 🛒 glyph remains the visual shorthand.

"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { XRATED } from "@/lib/nex-native/x-rated-public/palette";
import {
  readXRatedLines,
  subscribeXRatedCart,
} from "@/lib/nex-native/x-rated-public/order-enquiry-client";

/** Sum of quantities across every X-Rated enquiry line. Treated as
 *  "units" (not line count) — matches the main-app cart icon so the
 *  number a buyer sees in the header equals the sum shown on the
 *  enquiry page's quantity column. */
function readUnitCount(): number {
  if (typeof window === "undefined") return 0;
  try {
    return readXRatedLines().reduce(
      (n, l) => n + Math.max(0, Math.floor(l.quantity || 0)),
      0,
    );
  } catch {
    return 0;
  }
}

export function XRatedHeaderEnquiryIcon(): React.JSX.Element {
  const [count, setCount] = useState(0);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    setCount(readUnitCount());
    setHydrated(true);
    const unsub = subscribeXRatedCart(() => setCount(readUnitCount()));
    return unsub;
  }, []);

  const label =
    count > 0
      ? `Open order enquiry · ${count} item${count === 1 ? "" : "s"}`
      : "Open order enquiry";

  return (
    <Link
      href="/x-rated/order-enquiry"
      aria-label={label}
      data-nex-xrated-header-enquiry
      style={{
        position: "relative",
        display: "inline-grid",
        placeItems: "center",
        width: 36,
        height: 36,
        padding: 0,
        borderRadius: "50%",
        background: XRATED.accent,
        color: "#FFFFFF",
        textDecoration: "none",
        boxShadow: "0 2px 8px rgba(255, 114, 0, 0.35)",
      }}
    >
      <span
        aria-hidden
        style={{
          fontSize: 18,
          lineHeight: 1,
          fontFamily:
            "'Apple Color Emoji', 'Segoe UI Emoji', 'Noto Color Emoji', sans-serif",
        }}
      >
        🛒
      </span>
      {hydrated && count > 0 ? (
        <span
          aria-hidden
          style={{
            position: "absolute",
            top: -5,
            right: -6,
            minWidth: 18,
            height: 18,
            padding: "0 5px",
            borderRadius: 999,
            background: "linear-gradient(180deg, #CC1818, #7A0000)",
            color: "#FFFFFF",
            fontSize: 10,
            fontWeight: 800,
            lineHeight: 1,
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            border: "1px solid #050f1e",
            boxShadow: "0 3px 8px rgba(122,0,0,0.55)",
            fontFamily:
              "Inter, ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif",
          }}
        >
          {count > 99 ? "99+" : count}
        </span>
      ) : null}
    </Link>
  );
}
