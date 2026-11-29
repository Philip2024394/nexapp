"use client";

// src/app/nex-native/cart/_checkout-sheet.tsx
//
// Universal Chat-Based Order Submission · owner directive 2026-11-30.
// -----------------------------------------------------------------------------
// Supersedes the plaintext cart-order flow and the X-Rated-only variant.
// Every NEX shop uses the same form: name · email · delivery address ·
// optional phone · optional message. The order is delivered as a
// single end-to-end-encrypted peer-message bubble into the shop owner's
// chat. NEX never handles payment at checkout time · freight + payment
// are negotiated in chat after the owner reviews the order.
//
// Security posture (non-negotiable)
// ---------------------------------
//   · No plaintext order snapshot, delivery address, phone number or
//     buyer message is written to Supabase. Those fields travel only
//     inside the encrypted body emitted by `sendEncryptedCartOrder`.
//   · Account creation stores display_name only · no phone, no country,
//     no delivery address on auth.users.user_metadata.
//   · NEX_CHAT_PLAINTEXT_FREEZE is NOT disabled anywhere. The old
//     `sendCartOrderAction` plaintext path is not called from here.

import * as React from "react";
import { sendEncryptedCartOrder } from "@/lib/nex-native/cart-checkout/encrypted-order-submit";

// Owner directive 2026-11-29 · checkout repainted cream + orange with
// white fields, dark gray/black text, orange CTA. Full-height page
// (not a bottom sheet). Dark navy palette retired. Colour tokens kept
// under the same names so downstream references don't need to move.
const ORANGE = "#FF7200";                   // primary accent · labels, button, border
const ORANGE_SOFT = "rgba(255, 114, 0, 0.14)";
const CREAM = "#FAF8F4";                    // page background
const INK = "#0B0F1A";                      // primary dark text
const INK_DIM = "#3C4858";                  // secondary gray text (labels)
const INK_MUTED = "#6B7280";                // muted gray meta
const SURFACE = "#FFFFFF";                  // input field background
const BORDER = "rgba(255, 114, 0, 0.22)";
const BORDER_HI = "rgba(255, 114, 0, 0.55)";
const GOLD = ORANGE; // legacy alias retained for any downstream refs

export interface CheckoutSheetProps {
  readonly shopDisplayName: string;
  readonly shopSlug: string;
  readonly shopId: string;
  readonly shopOwnerAccountId: string;
  readonly currency: string;
  /** Cart items for this shop. */
  readonly items: ReadonlyArray<{
    product_id: string;
    kind: "product" | "menu_item";
    name: string;
    price_pence: number;
    currency: string;
    quantity: number;
    image_url: string | null;
    variants: string[];
  }>;
  readonly subtotalLabel: string;
  /** Called after a successful encrypted send. The caller should clear
   *  this shop's items from localStorage and navigate the buyer to the
   *  chat thread. */
  readonly onDelivered: (peerAccountId: string, conversationId: string) => void;
  readonly onClose: () => void;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function formatRefusal(reason: string): string {
  switch (reason) {
    case "invalid_email":
      return "Enter a valid email so we can create your NEX account.";
    case "missing_name":
      return "Enter your full name.";
    case "missing_address":
      return "Enter your delivery address.";
    case "pre_existing_auth_user":
      return "An account with that email already exists. Sign in and resubmit the order.";
    case "unauthenticated":
      return "Session lost. Please try again.";
    case "self_message_refused":
      return "You cannot send an order to your own shop.";
    case "recipient_contacts_only":
      return "This shop currently only accepts messages from existing contacts.";
    case "no_peer_devices":
      return "This shop has not opened NEX on any device yet, so encrypted delivery is not possible. Please try again later.";
    case "no_self_devices":
      return "Encryption setup failed on this device. Reload and try again.";
    case "encrypt_failed":
      return "Encryption failed on this device. Reload and try again.";
    case "http_failed":
      return "Network error while sending the order. Please try again.";
    case "server_error":
      return "Something went wrong on our side. Please try again.";
    default:
      return "Unknown error. Please try again.";
  }
}

export function CheckoutSheet({
  shopDisplayName,
  shopSlug,
  shopId,
  shopOwnerAccountId,
  currency,
  items,
  subtotalLabel,
  onDelivered,
  onClose,
}: CheckoutSheetProps): React.JSX.Element {
  // `shopSlug` is kept on the surface for analytics / future routing
  // decisions but no longer gates behaviour.
  void shopSlug;
  void shopId;

  const [buyerName, setBuyerName] = React.useState("");
  const [buyerEmail, setBuyerEmail] = React.useState("");
  const [buyerPhone, setBuyerPhone] = React.useState("");
  const [deliveryAddress, setDeliveryAddress] = React.useState("");
  const [message, setMessage] = React.useState("");
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  // Fresh idempotency token on every open. Re-opens get a new UUID so
  // the server treats them as independent orders; duplicate taps inside
  // one submission reuse the same UUID so the partial-unique index on
  // (sender_account_id, send_intent_id) dedupes.
  const sendIntentId = React.useMemo(
    () =>
      typeof crypto !== "undefined" && "randomUUID" in crypto
        ? crypto.randomUUID()
        : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`,
    [],
  );

  React.useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !submitting) onClose();
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [onClose, submitting]);

  const canSend =
    !submitting &&
    buyerName.trim().length > 0 &&
    EMAIL_RE.test(buyerEmail.trim()) &&
    deliveryAddress.trim().length > 0;

  const handleSubmit = React.useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      if (!canSend) return;
      setSubmitting(true);
      setError(null);

      try {
        const outcome = await sendEncryptedCartOrder({
          shop: {
            id: shopId,
            slug: shopSlug,
            display_name: shopDisplayName,
            owner_account_id: shopOwnerAccountId,
          },
          currency,
          items,
          buyer: {
            name: buyerName.trim(),
            email: buyerEmail.trim(),
            phone: buyerPhone.trim() || null,
          },
          delivery_address: deliveryAddress.trim(),
          message: message.trim() || null,
          send_intent_id: sendIntentId,
        });

        if (!outcome.ok) {
          setError(formatRefusal(outcome.reason));
          setSubmitting(false);
          return;
        }

        onDelivered(outcome.peer_account_id, outcome.conversation_id);
      } catch (err) {
        console.warn("[checkout-sheet] unexpected submit failure", err);
        setError("Something went wrong. Please try again.");
        setSubmitting(false);
      }
    },
    [
      canSend,
      shopId,
      shopSlug,
      shopDisplayName,
      shopOwnerAccountId,
      currency,
      items,
      buyerName,
      buyerEmail,
      buyerPhone,
      deliveryAddress,
      message,
      sendIntentId,
      onDelivered,
    ],
  );

  return (
    <>
      {/* Owner directive 2026-11-29 · full-height page, not a bottom
          sheet. Full-viewport cream canvas aligns with the sealed
          NEX full-viewport rule (2026-11-24). No dim backdrop · the
          checkout IS the whole surface. */}
      <section
        role="dialog"
        aria-label={`Checkout with ${shopDisplayName}`}
        data-nex-checkout-sheet={shopId}
        style={{
          position: "fixed",
          inset: 0,
          height: "100dvh",
          width: "100%",
          background: CREAM,
          color: INK,
          zIndex: 101,
          display: "flex",
          flexDirection: "column",
          overflow: "hidden",
          fontFamily: "Inter, system-ui, sans-serif",
          animation: "nexCheckoutSheetFadeIn 200ms ease-out",
        }}
      >
        <style>{`@keyframes nexCheckoutSheetFadeIn { from { opacity: 0.2; } to { opacity: 1; } }`}</style>

        {/* Close button · top-right, safe-area aware */}
        <div
          style={{
            position: "relative",
            padding:
              "calc(env(safe-area-inset-top, 0px) + 12px) 14px 4px",
            display: "flex",
            alignItems: "center",
            justifyContent: "flex-end",
          }}
        >
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            aria-label="Close"
            style={{
              width: 34,
              height: 34,
              borderRadius: 999,
              background: SURFACE,
              color: INK,
              border: `1px solid ${BORDER_HI}`,
              cursor: submitting ? "not-allowed" : "pointer",
              fontSize: 18,
              lineHeight: 1,
              padding: 0,
              opacity: submitting ? 0.4 : 1,
              boxShadow: "0 2px 6px rgba(0,0,0,0.06)",
            }}
          >
            ×
          </button>
        </div>

        {/* Header · shop + subtotal */}
        <header
          style={{
            padding: "4px 16px 12px",
            borderBottom: `1px solid ${BORDER}`,
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 10,
          }}
        >
          <div style={{ minWidth: 0 }}>
            <span
              style={{
                display: "block",
                fontSize: 10,
                fontWeight: 900,
                letterSpacing: "0.12em",
                textTransform: "uppercase",
                color: ORANGE,
              }}
            >
              Checkout with
            </span>
            <span
              style={{
                display: "block",
                fontSize: 18,
                fontWeight: 900,
                color: INK,
                letterSpacing: "-0.01em",
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
              }}
            >
              🏪 {shopDisplayName}
            </span>
          </div>
          <div style={{ textAlign: "right" }}>
            <span
              style={{
                display: "block",
                fontSize: 10,
                color: INK_MUTED,
                letterSpacing: "0.1em",
                textTransform: "uppercase",
              }}
            >
              Subtotal
            </span>
            <span
              style={{
                display: "block",
                fontSize: 18,
                fontWeight: 900,
                color: ORANGE,
              }}
            >
              {subtotalLabel}
            </span>
          </div>
        </header>

        {/* Form body · scrollable */}
        <form
          onSubmit={handleSubmit}
          style={{
            flex: 1,
            display: "flex",
            flexDirection: "column",
          }}
        >
          <div
            style={{
              flex: 1,
              overflow: "auto",
              padding: "14px 16px 12px",
              display: "flex",
              flexDirection: "column",
              gap: 14,
            }}
          >
            {/* Name */}
            <div>
              <label htmlFor="co-name" style={LABEL_STYLE}>
                Your name
              </label>
              <input
                id="co-name"
                type="text"
                required
                placeholder="Full name"
                value={buyerName}
                onChange={(e) => setBuyerName(e.currentTarget.value)}
                style={FIELD_STYLE}
                maxLength={80}
                disabled={submitting}
              />
            </div>

            {/* Email · universal · identity key for account provision */}
            <div>
              <label htmlFor="co-email" style={LABEL_STYLE}>
                Email
              </label>
              <input
                id="co-email"
                type="email"
                required
                autoComplete="email"
                placeholder="you@example.com"
                value={buyerEmail}
                onChange={(e) => setBuyerEmail(e.currentTarget.value)}
                style={FIELD_STYLE}
                maxLength={254}
                disabled={submitting}
              />
              <span
                style={{
                  display: "block",
                  fontSize: 10,
                  color: INK_MUTED,
                  marginTop: 4,
                  lineHeight: 1.45,
                }}
              >
                If you're new to NEX, we'll create your account from these
                details so the order lands in a private chat with the shop.
              </span>
            </div>

            {/* Phone · optional */}
            <div>
              <label htmlFor="co-phone" style={LABEL_STYLE}>
                Phone / WhatsApp <span style={OPTIONAL_STYLE}>optional</span>
              </label>
              <input
                id="co-phone"
                type="tel"
                placeholder="+353 1 234 5678"
                value={buyerPhone}
                onChange={(e) => setBuyerPhone(e.currentTarget.value)}
                style={FIELD_STYLE}
                maxLength={32}
                disabled={submitting}
              />
            </div>

            {/* Delivery address · universal single multi-line textarea.
                Priced + verified by the shop in chat, so free-form. */}
            <div>
              <label htmlFor="co-address" style={LABEL_STYLE}>
                Delivery address
              </label>
              <textarea
                id="co-address"
                rows={3}
                required
                placeholder={
                  "Full address incl. city + postcode\n" +
                  "e.g. 12 Main Street, Dublin 2, D02 XY34"
                }
                value={deliveryAddress}
                onChange={(e) => setDeliveryAddress(e.currentTarget.value)}
                style={{
                  ...FIELD_STYLE,
                  fontFamily: "inherit",
                  resize: "vertical",
                  minHeight: 72,
                }}
                maxLength={400}
                disabled={submitting}
              />
            </div>

            {/* Optional message */}
            <div>
              <label htmlFor="co-message" style={LABEL_STYLE}>
                Message to the shop{" "}
                <span style={OPTIONAL_STYLE}>optional</span>
              </label>
              <textarea
                id="co-message"
                rows={2}
                placeholder="Delivery window · questions · anything else"
                value={message}
                onChange={(e) => setMessage(e.currentTarget.value)}
                style={{
                  ...FIELD_STYLE,
                  fontFamily: "inherit",
                  resize: "vertical",
                  minHeight: 54,
                }}
                maxLength={1500}
                disabled={submitting}
              />
            </div>

            {error ? (
              <div
                role="alert"
                data-nex-checkout-error
                style={{
                  padding: "10px 12px",
                  background: "rgba(200, 16, 46, 0.08)",
                  border: "1px solid rgba(200, 16, 46, 0.35)",
                  borderRadius: 10,
                  fontSize: 12.5,
                  color: "#7A0000",
                  lineHeight: 1.5,
                }}
              >
                {error}
              </div>
            ) : null}
          </div>

          {/* Submit row */}
          <div
            style={{
              padding:
                "12px 16px calc(env(safe-area-inset-bottom, 0px) + 14px)",
              borderTop: "1px solid rgba(0,0,0,0.08)",
              background: CREAM,
              display: "flex",
              flexDirection: "column",
              gap: 8,
            }}
          >
            <button
              type="submit"
              disabled={!canSend}
              data-nex-checkout-submit
              style={{
                padding: "15px 20px",
                minHeight: 52,
                borderRadius: 999,
                background: canSend ? ORANGE : "rgba(255, 114, 0, 0.35)",
                color: "#FFFFFF",
                fontSize: 15,
                fontWeight: 900,
                letterSpacing: "0.02em",
                textTransform: "none",
                border: "none",
                cursor: canSend ? "pointer" : "not-allowed",
                fontFamily: "inherit",
                boxShadow: canSend
                  ? "0 10px 24px rgba(255, 114, 0, 0.28)"
                  : "none",
              }}
            >
              {submitting ? "Sending…" : `Send order to ${shopDisplayName}`}
            </button>
            <span
              style={{
                display: "block",
                textAlign: "center",
                fontSize: 11,
                color: INK_MUTED,
                lineHeight: 1.45,
              }}
            >
              Encrypted end-to-end. Delivery and payment arranged with the
              shop in chat. NEX never handles payments.
            </span>
          </div>
        </form>
      </section>
    </>
  );
}

const FIELD_STYLE: React.CSSProperties = {
  width: "100%",
  padding: "12px 14px",
  background: SURFACE,
  color: INK,
  border: `1.5px solid ${BORDER_HI}`,
  borderRadius: 10,
  fontSize: 14,
  fontFamily: "inherit",
  boxSizing: "border-box",
  boxShadow: "0 1px 2px rgba(0,0,0,0.04)",
};

const LABEL_STYLE: React.CSSProperties = {
  display: "block",
  fontSize: 10.5,
  fontWeight: 900,
  letterSpacing: "0.1em",
  textTransform: "uppercase",
  color: INK_DIM,
  marginBottom: 6,
};

const OPTIONAL_STYLE: React.CSSProperties = {
  marginLeft: 6,
  fontSize: 9.5,
  fontWeight: 700,
  letterSpacing: "0.08em",
  color: INK_MUTED,
  textTransform: "uppercase",
};
