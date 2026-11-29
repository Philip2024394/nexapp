// src/app/nex-native/cart/page.tsx
//
// NEX Cart · buyer's multi-shop cart view.
// Owner-authorised 2026-11-06 · 2026-11-29 guest-access update.
// -----------------------------------------------------------------------------
// Thin server shell. Cart content is 100% client-side (localStorage
// NEX_CART_STORAGE_KEY) so the page re-renders instantly on every
// Add/Remove without a server round-trip.
//
// Auth posture (updated 2026-11-29 under X-Rated chat-checkout Step 1):
//   The page is OPEN to guests. The previous page-level redirect to
//   /sign-in was based on the premise that `sendCartOrderAction`
//   always needs a signed-in buyer. That premise is no longer
//   universal: the X-Rated chat-quote-only flow routes through
//   `registerAndSendCartOrderAction`, which provisions the buyer's
//   account from the checkout-sheet details before delegating to the
//   sealed send path. For every non-X-Rated shop the gate still fires
//   at the server-action level (`sendCartOrderAction` top of file
//   redirects unauth to /sign-in), so the submit-time gating is
//   preserved. Guests can now BROWSE their multi-shop cart without
//   being bounced to sign-in · the actual auth enforcement sits with
//   the chosen server action per shop.

import type * as React from "react";
import { CartPageClient } from "./_client";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Owner directive 2026-11-29 · cart page repainted light theme to
// match the full-page checkout · cream canvas + dark ink text. Prior
// dark navy drawer-bg retired (local constant only · global token
// `--nex-world-drawer-bg` is untouched).
const NEX_BG = "#FAF8F4";
const NEX_TEXT = "#0B0F1A";
const SANS =
  "Inter, ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif";

export default async function CartPage(): Promise<React.JSX.Element> {
  return (
    <>
      {/* Owner directive 2026-11-09 · cart page locked to the frame
          viewport · no scrollbar bouncing on the side when the cart
          is empty. The sealed phone-frame default is `overflow-y:
          auto`; we override to `hidden` on cart routes so an empty
          state never shows a vestigial scrollbar track. */}
      <style>{`
        html, body { background: ${NEX_BG}; }
        .nex-native-frame { overflow: hidden !important; }
      `}</style>
      <main
        data-nex-cart
        style={{
          position: "absolute",
          inset: 0,
          background: NEX_BG,
          color: NEX_TEXT,
          fontFamily: SANS,
          display: "flex",
          flexDirection: "column",
          overflow: "hidden",
          padding:
            "calc(env(safe-area-inset-top, 0px) + 18px) 20px calc(env(safe-area-inset-bottom, 0px) + 18px)",
          boxSizing: "border-box",
        }}
      >
        <CartPageClient />
      </main>
    </>
  );
}
