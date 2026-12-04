"use client";

// src/app/x-rated/order-enquiry/_client.tsx
//
// Owner-directive 2026-12-05 · My Order Enquiry page. Reads the
// X-Rated-only slice of the shared nex_cart_v1 localStorage key,
// lets the buyer edit quantities, collects name + business + email
// + phone + delivery country + delivery address, and submits a
// formatted WhatsApp enquiry. No stock reserve · no price lock ·
// no payment capture. The submit button opens WhatsApp in a new
// tab · pressing "Submit Order Enquiry" never "places an order".

import * as React from "react";
import { XRATED } from "@/lib/nex-native/x-rated-public/palette";
import {
  XRATED_WHATSAPP_NUMBER,
  isConfigured,
} from "@/lib/nex-native/x-rated-public/config";
import {
  readXRatedLines,
  setXRatedLineQty,
  removeXRatedLine,
  clearXRatedLines,
  subscribeXRatedCart,
  readXRatedCustomerDetails,
  writeXRatedCustomerDetails,
  clearXRatedCustomerDetails,
  formatEnquiryMessage,
  type XRatedCustomerDetails,
  XRATED_CUSTOMER_EMPTY,
} from "@/lib/nex-native/x-rated-public/order-enquiry-client";
import type { NexCartItem } from "@/lib/nex-native/cart-types";

function formatPrice(pence: number, currency: string): string {
  try {
    return new Intl.NumberFormat("en-GB", {
      style: "currency",
      currency,
      minimumFractionDigits: 2,
    }).format(pence / 100);
  } catch {
    return `${(pence / 100).toFixed(2)} ${currency}`;
  }
}

/** Open WhatsApp with the pre-built enquiry text. Returns false when
 *  the WhatsApp number isn't configured — caller shows a fallback
 *  message pointing the buyer to the Contact page. */
function openWhatsApp(text: string): boolean {
  if (!isConfigured(XRATED_WHATSAPP_NUMBER)) return false;
  const digits = XRATED_WHATSAPP_NUMBER.replace(/\D+/g, "");
  if (digits.length === 0) return false;
  const url = `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
  // Open in a new tab so the enquiry page stays visible for the
  // buyer to re-send / tweak. A plain anchor `target="_blank"` is
  // equivalent, but window.open keeps this flow synchronous.
  window.open(url, "_blank", "noopener,noreferrer");
  return true;
}

export function XRatedOrderEnquiryClient(): React.JSX.Element {
  // We can't read localStorage during SSR. Hold a `mounted` flag so
  // the first client render matches the server (empty state) and
  // then hydrate the real lines on effect.
  const [mounted, setMounted] = React.useState(false);
  const [lines, setLines] = React.useState<NexCartItem[]>([]);
  const [customer, setCustomer] =
    React.useState<XRatedCustomerDetails>(XRATED_CUSTOMER_EMPTY);
  const [submitMessage, setSubmitMessage] = React.useState<string | null>(null);

  const refresh = React.useCallback((): void => {
    setLines(readXRatedLines());
  }, []);

  React.useEffect(() => {
    setMounted(true);
    refresh();
    setCustomer(readXRatedCustomerDetails());
    const unsub = subscribeXRatedCart(refresh);
    return unsub;
  }, [refresh]);

  // Persist customer details on every change (debounce wouldn't add
  // real value for a form this small; writes are cheap).
  React.useEffect(() => {
    if (!mounted) return;
    writeXRatedCustomerDetails(customer);
  }, [customer, mounted]);

  const subtotalPence = lines.reduce(
    (s, l) => s + l.price_pence * l.quantity,
    0,
  );
  const currency = lines[0]?.currency ?? "GBP";
  const totalQty = lines.reduce((s, l) => s + l.quantity, 0);
  const waConfigured = isConfigured(XRATED_WHATSAPP_NUMBER);

  const formComplete =
    customer.name.trim() !== "" &&
    customer.business.trim() !== "" &&
    customer.email.trim() !== "" &&
    customer.phone.trim() !== "" &&
    customer.deliveryCountry.trim() !== "" &&
    customer.deliveryAddress.trim() !== "";

  function updateCustomer<K extends keyof XRatedCustomerDetails>(
    k: K,
    v: XRatedCustomerDetails[K],
  ): void {
    setCustomer((prev) => ({ ...prev, [k]: v }));
  }

  function handleSubmit(e: React.FormEvent<HTMLFormElement>): void {
    e.preventDefault();
    setSubmitMessage(null);
    if (lines.length === 0) {
      setSubmitMessage("Your enquiry is empty. Add products from the catalogue first.");
      return;
    }
    if (!formComplete) {
      setSubmitMessage("Please fill in every field so we can confirm your enquiry.");
      return;
    }
    const text = formatEnquiryMessage(lines, customer);
    const opened = openWhatsApp(text);
    if (!opened) {
      setSubmitMessage(
        "WhatsApp is temporarily unavailable. Visit the Contact page to reach us directly.",
      );
      return;
    }
    setSubmitMessage(
      "Enquiry sent to WhatsApp. We'll review your selection and confirm availability, lead time and payment arrangements before anything proceeds.",
    );
  }

  // Render an empty state until the effect hydrates lines so SSR and
  // first client render match — avoids hydration warnings.
  const hydratedLines = mounted ? lines : [];

  return (
    <div
      data-nex-xrated-order-enquiry-root
      style={{ display: "flex", flexDirection: "column", gap: 16 }}
    >
      {/* Enquiry-only notice · sealed doctrine wording. */}
      <div
        role="note"
        data-nex-xrated-order-enquiry-notice
        style={{
          padding: "10px 12px",
          borderRadius: 10,
          background: XRATED.accentSoft,
          border: `1px solid ${XRATED.accentDeep}`,
          color: XRATED.inkBody,
          fontSize: 12.5,
          lineHeight: 1.5,
        }}
      >
        <strong style={{ color: XRATED.accentDeep }}>Enquiry only.</strong>{" "}
        Submitting this form does not reserve stock, lock prices or capture
        payment. We'll review your selection and confirm availability, lead
        time and payment arrangements before anything proceeds.
      </div>

      {/* Lines block. */}
      {hydratedLines.length === 0 ? (
        <div
          data-nex-xrated-order-enquiry-empty
          style={{
            padding: "24px 18px",
            borderRadius: 12,
            border: `1px dashed ${XRATED.border}`,
            background: XRATED.bgCard,
            color: XRATED.inkDim,
            textAlign: "center",
            fontSize: 13,
            lineHeight: 1.5,
          }}
        >
          <p style={{ margin: "0 0 10px", fontWeight: 800, color: XRATED.inkPrimary }}>
            Your enquiry is empty.
          </p>
          <p style={{ margin: 0 }}>
            Browse the catalogue and tap <em>Add to Order Enquiry</em> on
            any product page. You'll see them listed here, ready to submit.
          </p>
          <a
            href="/x-rated/all-products"
            style={{
              display: "inline-block",
              marginTop: 14,
              padding: "10px 18px",
              borderRadius: 999,
              background: "#FF7A1A",
              color: "#000000",
              fontSize: 12,
              fontWeight: 900,
              letterSpacing: "0.04em",
              textTransform: "uppercase",
              textDecoration: "none",
              border: "1px solid #CC5200",
            }}
          >
            Browse All Products
          </a>
        </div>
      ) : (
        <section data-nex-xrated-order-enquiry-lines>
          <header
            style={{
              display: "flex",
              alignItems: "baseline",
              justifyContent: "space-between",
              padding: "0 2px 8px",
              borderBottom: `1px solid ${XRATED.border}`,
              marginBottom: 10,
            }}
          >
            <h2
              style={{
                margin: 0,
                fontSize: 13,
                fontWeight: 900,
                letterSpacing: "0.12em",
                textTransform: "uppercase",
                color: XRATED.inkDim,
              }}
            >
              Products in this enquiry
            </h2>
            <span style={{ fontSize: 11, color: XRATED.inkDim, fontWeight: 700 }}>
              {totalQty} item{totalQty === 1 ? "" : "s"}
            </span>
          </header>
          <ul
            style={{
              listStyle: "none",
              margin: 0,
              padding: 0,
              display: "flex",
              flexDirection: "column",
              gap: 10,
            }}
          >
            {hydratedLines.map((l) => (
              <li
                key={l.key}
                data-nex-xrated-order-enquiry-line
                data-product-id={l.id}
                style={{
                  // Owner directive 2026-12-05 revision · 2-column grid
                  // (image | content). The line subtotal used to live
                  // in its own `auto` third column with
                  // `whiteSpace: nowrap`, which caused overflow on
                  // narrow viewports (IDR totals can be 12+ chars).
                  // Now the subtotal sits inside the content column on
                  // the top row next to the name, which can wrap,
                  // while the subtotal keeps nowrap. minmax(0, 1fr)
                  // on the content column lets its children shrink
                  // instead of pushing the grid wider than the card.
                  display: "grid",
                  gridTemplateColumns: "72px minmax(0, 1fr)",
                  gap: 12,
                  padding: 10,
                  background: XRATED.bgCard,
                  border: `1px solid ${XRATED.border}`,
                  borderRadius: 12,
                  alignItems: "flex-start",
                }}
              >
                <div
                  style={{
                    width: 72,
                    height: 72,
                    borderRadius: 8,
                    overflow: "hidden",
                    background: XRATED.bgSoft,
                    border: `1px solid ${XRATED.border}`,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  {l.image_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={l.image_url}
                      alt={l.name}
                      style={{
                        width: "100%",
                        height: "100%",
                        objectFit: "cover",
                        display: "block",
                      }}
                    />
                  ) : (
                    <span style={{ color: XRATED.inkMuted, fontSize: 10, fontWeight: 700 }}>
                      Photo
                    </span>
                  )}
                </div>
                <div
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    gap: 4,
                    minWidth: 0,
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      alignItems: "baseline",
                      justifyContent: "space-between",
                      gap: 10,
                    }}
                  >
                    <span
                      title={l.name}
                      style={{
                        fontWeight: 800,
                        fontSize: 13,
                        color: XRATED.inkPrimary,
                        minWidth: 0,
                        flex: 1,
                        whiteSpace: "nowrap",
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                      }}
                    >
                      {l.name}
                    </span>
                    <span
                      style={{
                        fontWeight: 900,
                        fontSize: 14,
                        color: XRATED.accent,
                        whiteSpace: "nowrap",
                        flexShrink: 0,
                      }}
                    >
                      {formatPrice(l.price_pence * l.quantity, l.currency)}
                    </span>
                  </div>
                  {l.description && l.description.trim() !== "" ? (
                    <p
                      data-nex-xrated-order-enquiry-description
                      style={{
                        // Owner directive 2026-12-05 · short product
                        // blurb below the name+price row. Clamped to
                        // three lines so a long description doesn't
                        // blow the card height out of proportion.
                        margin: 0,
                        fontSize: 12,
                        lineHeight: 1.4,
                        color: XRATED.inkBody,
                        display: "-webkit-box",
                        WebkitLineClamp: 3,
                        WebkitBoxOrient: "vertical",
                        overflow: "hidden",
                      }}
                    >
                      {l.description}
                    </p>
                  ) : null}
                  <div
                    style={{
                      // Owner directive 2026-12-05 revision · allow the
                      // Remove button to drop to a new row when the
                      // viewport is too narrow to fit −/qty/+/Remove
                      // inline. flex (not inline-flex) + flexWrap lets
                      // it do that cleanly.
                      display: "flex",
                      alignItems: "center",
                      gap: 8,
                      marginTop: 4,
                      flexWrap: "wrap",
                      rowGap: 6,
                    }}
                  >
                    <button
                      type="button"
                      aria-label={`Decrease quantity of ${l.name}`}
                      onClick={() => setXRatedLineQty(l.id, l.quantity - 1)}
                      style={{
                        width: 28,
                        height: 28,
                        borderRadius: 8,
                        background: "#000000",
                        border: "1px solid #000000",
                        fontWeight: 900,
                        fontSize: 16,
                        cursor: "pointer",
                        color: "#FFFFFF",
                      }}
                    >
                      −
                    </button>
                    <span
                      data-nex-xrated-order-enquiry-qty
                      style={{
                        minWidth: 24,
                        textAlign: "center",
                        fontWeight: 900,
                        fontSize: 14,
                        color: XRATED.inkPrimary,
                      }}
                    >
                      {l.quantity}
                    </span>
                    <button
                      type="button"
                      aria-label={`Increase quantity of ${l.name}`}
                      onClick={() => setXRatedLineQty(l.id, l.quantity + 1)}
                      style={{
                        width: 28,
                        height: 28,
                        borderRadius: 8,
                        background: "#000000",
                        border: "1px solid #000000",
                        fontWeight: 900,
                        fontSize: 16,
                        cursor: "pointer",
                        color: "#FFFFFF",
                      }}
                    >
                      +
                    </button>
                    <button
                      type="button"
                      aria-label={`Remove ${l.name} from enquiry`}
                      data-nex-xrated-order-enquiry-remove
                      onClick={() => removeXRatedLine(l.id)}
                      style={{
                        // Owner directive 2026-12-05 revision · "Remove"
                        // text link replaced by a round red delete
                        // button with a trash icon. `marginLeft: auto`
                        // pushes it to the far-right end of the qty
                        // row — on narrow viewports where the qty row
                        // wraps, the button still sits right-aligned
                        // on the next line (bottom-right of the card).
                        marginLeft: "auto",
                        display: "inline-grid",
                        placeItems: "center",
                        width: 32,
                        height: 32,
                        padding: 0,
                        borderRadius: "50%",
                        background: "#CC1818",
                        border: "1px solid #7A0000",
                        color: "#FFFFFF",
                        cursor: "pointer",
                        boxShadow: "0 2px 6px rgba(122,0,0,0.35)",
                      }}
                    >
                      <span
                        aria-hidden
                        style={{
                          fontSize: 14,
                          lineHeight: 1,
                          fontFamily:
                            "'Apple Color Emoji', 'Segoe UI Emoji', 'Noto Color Emoji', sans-serif",
                        }}
                      >
                        🗑
                      </span>
                    </button>
                  </div>
                </div>
              </li>
            ))}
          </ul>

          {/* Subtotal + clear. The subtotal is explicitly labelled
              "indicative" — the owner's doctrine disallows price locks
              and stock reservations at enquiry stage. */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              marginTop: 12,
              padding: "10px 12px",
              background: XRATED.bgSoft,
              border: `1px solid ${XRATED.border}`,
              borderRadius: 10,
            }}
          >
            <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
              <span style={{ fontSize: 11, color: XRATED.inkDim, fontWeight: 700, letterSpacing: "0.08em", textTransform: "uppercase" }}>
                Indicative subtotal
              </span>
              <span
                style={{
                  fontSize: 18,
                  fontWeight: 900,
                  color: XRATED.inkPrimary,
                }}
              >
                {formatPrice(subtotalPence, currency)}
              </span>
              <span style={{ fontSize: 11, color: XRATED.inkMuted, fontStyle: "italic" }}>
                Final total confirmed with your enquiry.
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                if (window.confirm("Clear every product from this enquiry?")) {
                  clearXRatedLines();
                }
              }}
              style={{
                background: "#7A0000",
                color: "#FFFFFF",
                border: "1px solid #4D0000",
                padding: "6px 12px",
                fontSize: 11,
                fontWeight: 800,
                letterSpacing: "0.04em",
                textTransform: "uppercase",
                borderRadius: 999,
                cursor: "pointer",
                boxShadow: "0 2px 6px rgba(122,0,0,0.35)",
              }}
            >
              Clear
            </button>
          </div>
        </section>
      )}

      {/* Customer details form · required to submit. */}
      <form
        data-nex-xrated-order-enquiry-form
        onSubmit={handleSubmit}
        style={{ display: "flex", flexDirection: "column", gap: 12 }}
      >
        <header
          style={{
            borderBottom: `1px solid ${XRATED.border}`,
            paddingBottom: 6,
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 12,
            flexWrap: "wrap",
          }}
        >
          <h2
            style={{
              margin: 0,
              fontSize: 13,
              fontWeight: 900,
              letterSpacing: "0.12em",
              textTransform: "uppercase",
              color: XRATED.inkDim,
            }}
          >
            Your details
          </h2>
          {/* Shared-device safety · clears the persisted
              customer-details block from this browser so the next
              person using the device doesn't see the previous
              buyer's name, address or phone. Does NOT touch any
              cart lines. */}
          <button
            type="button"
            data-nex-xrated-clear-customer
            onClick={() => {
              if (
                window.confirm(
                  "Clear saved customer details from this browser? This will not remove products from your enquiry.",
                )
              ) {
                clearXRatedCustomerDetails();
                setCustomer(XRATED_CUSTOMER_EMPTY);
              }
            }}
            style={{
              background: "#7A0000",
              border: "1px solid #4D0000",
              color: "#FFFFFF",
              fontSize: 10.5,
              fontWeight: 800,
              letterSpacing: "0.06em",
              textTransform: "uppercase",
              padding: "5px 10px",
              borderRadius: 999,
              cursor: "pointer",
              boxShadow: "0 2px 6px rgba(122,0,0,0.35)",
            }}
            aria-label="Clear saved customer details from this browser"
          >
            Clear saved details
          </button>
        </header>
        <p
          style={{
            margin: 0,
            fontSize: 11,
            color: XRATED.inkMuted,
            lineHeight: 1.5,
            fontStyle: "italic",
          }}
        >
          Saved on this device only, so you don't have to retype them next time.
          Use <em>Clear saved details</em> on a shared device.
        </p>
        <TextField
          label="Name"
          value={customer.name}
          onChange={(v) => updateCustomer("name", v)}
          autoComplete="name"
          required
        />
        <TextField
          label="Business name"
          value={customer.business}
          onChange={(v) => updateCustomer("business", v)}
          autoComplete="organization"
          required
        />
        <TextField
          label="Email"
          type="email"
          value={customer.email}
          onChange={(v) => updateCustomer("email", v)}
          autoComplete="email"
          required
        />
        <TextField
          label="Phone"
          type="tel"
          value={customer.phone}
          onChange={(v) => updateCustomer("phone", v)}
          autoComplete="tel"
          required
        />
        <TextField
          label="Delivery country"
          value={customer.deliveryCountry}
          onChange={(v) => updateCustomer("deliveryCountry", v)}
          autoComplete="country-name"
          required
        />
        <TextAreaField
          label="Delivery address"
          value={customer.deliveryAddress}
          onChange={(v) => updateCustomer("deliveryAddress", v)}
          autoComplete="street-address"
          required
        />

        {/* Submit CTA. Uses the same vivid-orange as product-page
            View-Details for consistency. Disabled visual when the
            form or cart is empty; the handler still runs so the
            user gets a clear reason message below. */}
        <button
          type="submit"
          data-nex-xrated-order-enquiry-submit
          style={{
            // Owner directive 2026-12-05 revision · compact "Send
            // Enquire" pill. Was a full-width WhatsApp-green CTA
            // labelled "Submit Order Enquiry via WhatsApp"; now sized
            // like a secondary action, auto-width, aligned to the
            // start. WhatsApp-green kept when configured (the submit
            // rail still opens WhatsApp on click — only the label
            // and footprint changed).
            marginTop: 6,
            alignSelf: "flex-start",
            display: "inline-flex",
            alignItems: "center",
            gap: 8,
            padding: "8px 14px",
            borderRadius: 999,
            background: waConfigured ? "#25D366" : XRATED.bgSoft,
            color: waConfigured ? "#000000" : XRATED.inkMuted,
            border: waConfigured ? "1px solid #128C7E" : `1px dashed ${XRATED.border}`,
            fontSize: 11.5,
            fontWeight: 900,
            letterSpacing: "0.04em",
            textTransform: "uppercase",
            cursor: waConfigured ? "pointer" : "not-allowed",
            boxShadow: waConfigured ? "0 2px 6px rgba(18,140,126,0.25)" : "none",
          }}
        >
          {waConfigured ? (
            <>
              <span
                aria-hidden
                style={{
                  fontSize: 14,
                  lineHeight: 1,
                  fontFamily:
                    "'Apple Color Emoji', 'Segoe UI Emoji', 'Noto Color Emoji', sans-serif",
                }}
              >
                💬
              </span>
              <span>Send Enquire WhatsApp</span>
            </>
          ) : (
            <span>WhatsApp pending — see Contact Us</span>
          )}
        </button>

        {submitMessage ? (
          <div
            role="status"
            data-nex-xrated-order-enquiry-submit-message
            style={{
              padding: "10px 12px",
              borderRadius: 10,
              background: XRATED.bgCard,
              border: `1px solid ${XRATED.border}`,
              color: XRATED.inkBody,
              fontSize: 12.5,
              lineHeight: 1.5,
            }}
          >
            {submitMessage}
          </div>
        ) : null}
      </form>
    </div>
  );
}

/** Small controlled text input with a consistent X-Rated look. */
function TextField({
  label,
  value,
  onChange,
  type = "text",
  autoComplete,
  required,
}: {
  readonly label: string;
  readonly value: string;
  readonly onChange: (v: string) => void;
  readonly type?: string;
  readonly autoComplete?: string;
  readonly required?: boolean;
}): React.JSX.Element {
  return (
    <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
      <span style={{ fontSize: 11, fontWeight: 800, color: XRATED.inkDim, letterSpacing: "0.04em", textTransform: "uppercase" }}>
        {label}
        {required ? <span aria-hidden style={{ color: XRATED.accentDeep, marginLeft: 3 }}>*</span> : null}
      </span>
      <input
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        autoComplete={autoComplete}
        required={required}
        style={{
          padding: "10px 12px",
          borderRadius: 10,
          border: `1px solid ${XRATED.border}`,
          background: XRATED.bgCard,
          color: XRATED.inkPrimary,
          fontSize: 14,
          fontFamily: "inherit",
        }}
      />
    </label>
  );
}

/** Multi-line textarea with the same look as TextField. */
function TextAreaField({
  label,
  value,
  onChange,
  autoComplete,
  required,
}: {
  readonly label: string;
  readonly value: string;
  readonly onChange: (v: string) => void;
  readonly autoComplete?: string;
  readonly required?: boolean;
}): React.JSX.Element {
  return (
    <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
      <span style={{ fontSize: 11, fontWeight: 800, color: XRATED.inkDim, letterSpacing: "0.04em", textTransform: "uppercase" }}>
        {label}
        {required ? <span aria-hidden style={{ color: XRATED.accentDeep, marginLeft: 3 }}>*</span> : null}
      </span>
      <textarea
        value={value}
        onChange={(e) => onChange(e.target.value)}
        autoComplete={autoComplete}
        required={required}
        rows={3}
        style={{
          padding: "10px 12px",
          borderRadius: 10,
          border: `1px solid ${XRATED.border}`,
          background: XRATED.bgCard,
          color: XRATED.inkPrimary,
          fontSize: 14,
          fontFamily: "inherit",
          resize: "vertical",
        }}
      />
    </label>
  );
}
