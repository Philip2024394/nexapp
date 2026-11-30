"use client";

// src/components/nex-native/business-chat/ShopChatInlineRegistrationPopup.tsx
//
// Owner-approved 2026-11-30 · supersedes the 2026-11-29 identity-before-
// send seal. Compose-first popup used on the anonymous shop chat
// composer's Send tap.
//
// Flow (owner-approved 2026-11-30):
//   1. Customer opens Ask Seller / Ask Question on a product.
//   2. Product-context chat opens.
//   3. Customer types their question into the composer (keypad-fixed
//      2026-11-30 · see nex-input.tsx portal change).
//   4. Customer presses Send.
//   5. THIS popup appears.
//   6. Customer enters: Full name · Email · Country selector · Phone
//      number with international dialling code. A password is also
//      required because Supabase account creation uses email+password
//      today — the field is labelled "Create a password" so the user
//      understands they are protecting their new account.
//   7. Account is created via the sealed `createNexAccountAction` server
//      action (same path the full /sign-in page uses). The action
//      redirects to the `next` URL (`/nex-native/<slug>?open-chat=1[&product=<id>]`).
//   8. The `[businessSlug]/page.tsx` entry resolves the conversation
//      and lands the user on `/conversations/<id>`. That client auto-
//      reads the sessionStorage draft and delivers it to the merchant.
//   9. Delivery is dedupe-guarded (`autoSendFiredRef` + sessionStorage
//      cleanup on success) so the message cannot be posted twice.
//
// Integrity guarantees:
//   · The message is NOT delivered to the merchant before account
//     creation succeeds — the server action only redirects to the
//     `next` URL after `auth.signUp()` returns a user.
//   · The draft is stashed in same-origin sessionStorage keyed by
//     businessId BEFORE this popup opens (see _anon-preview.tsx
//     requestSignup). Preserved through the auth roundtrip.
//   · Dedupe: `/conversations/<id>` auto-send pipeline fires once per
//     tab via `autoSendFiredRef` and clears sessionStorage on success.
//
// Portalled to document.body so it floats above the chat surface
// regardless of parent stacking context. Esc + backdrop click dismiss.

import * as React from "react";
import { createPortal } from "react-dom";
import { createNexAccountAction } from "@/app/nex-native/_actions";
import { COUNTRY_DIAL_CODES } from "@/lib/countryDialCodes";
import { buildSignedOutNextPath } from "@/lib/nex-native/business-chat/anon-next-path";

export interface ShopChatInlineRegistrationPopupProps {
  /** Shop display name · interpolated into the headline. */
  readonly shopName: string | null;
  /** Shop slug · used to build the post-signup `next` URL. */
  readonly shopSlug: string;
  /** Optional product id to preserve through the auth roundtrip. */
  readonly productId?: string | null;
  /** Shop accent hex · drives the primary CTA background colour. */
  readonly accent: string;
  /** Close handler · backdrop click / Esc / "Not now" all call this. */
  readonly onDismiss: () => void;
}

export function ShopChatInlineRegistrationPopup({
  shopName,
  shopSlug,
  productId,
  accent,
  onDismiss,
}: ShopChatInlineRegistrationPopupProps): React.JSX.Element | null {
  const [mounted, setMounted] = React.useState(false);
  React.useEffect(() => {
    setMounted(true);
  }, []);
  React.useEffect(() => {
    if (typeof window === "undefined") return;
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === "Escape") onDismiss();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onDismiss]);

  const nextPath = React.useMemo(
    () => buildSignedOutNextPath(shopSlug, productId ?? null),
    [shopSlug, productId],
  );
  const trimmedShop = (shopName ?? "").trim();
  const shopLabel = trimmedShop.length > 0 ? trimmedShop : "this shop";

  if (!mounted || typeof document === "undefined") return null;

  return createPortal(
    <div
      data-nex-shop-chat-inline-registration-popup
      role="dialog"
      aria-modal="true"
      aria-labelledby="nex-shop-chat-inline-reg-headline"
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 300,
        display: "grid",
        placeItems: "center",
        padding: 16,
      }}
    >
      <div
        aria-hidden
        onClick={onDismiss}
        style={{
          position: "absolute",
          inset: 0,
          background: "rgba(0,0,0,0.65)",
          backdropFilter: "blur(3px)",
          WebkitBackdropFilter: "blur(3px)",
        }}
      />
      <form
        action={createNexAccountAction}
        style={{
          position: "relative",
          width: "100%",
          maxWidth: 360,
          background: "#FFFFFF",
          color: "#0A1526",
          borderRadius: 18,
          padding: "20px 18px 16px",
          boxShadow:
            "0 24px 60px rgba(0,0,0,0.5), 0 0 0 1px rgba(255,255,255,0.08)",
          fontFamily:
            "Inter, ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif",
          display: "flex",
          flexDirection: "column",
          gap: 10,
        }}
      >
        <h2
          id="nex-shop-chat-inline-reg-headline"
          style={{
            margin: 0,
            fontSize: 18,
            fontWeight: 900,
            letterSpacing: "-0.01em",
          }}
        >
          Send your question to {shopLabel}
        </h2>
        <p
          style={{
            margin: "0 0 4px",
            fontSize: 12.5,
            lineHeight: 1.45,
            color: "#3B4A5C",
          }}
        >
          Create your free NEX account so the shop can reply to you. Your
          account is YOUR own private NEX — not an account belonging to the
          shop. Replies arrive in your own NEX Chat.
        </p>

        {/* Hidden next-URL so the server action lands the user on the
            shop's conversation opener after successful signup. */}
        <input type="hidden" name="next" value={nextPath} />

        <label style={labelStyle}>
          <span style={labelTextStyle}>Full name</span>
          <input
            required
            type="text"
            name="full_name"
            placeholder="Your full name"
            autoComplete="name"
            minLength={1}
            maxLength={128}
            data-nex-inline-reg-input-name
            style={inputStyle}
          />
        </label>

        <label style={labelStyle}>
          <span style={labelTextStyle}>Email</span>
          <input
            required
            type="email"
            name="email"
            placeholder="you@example.com"
            autoComplete="email"
            data-nex-inline-reg-input-email
            style={inputStyle}
          />
        </label>

        <label style={labelStyle}>
          <span style={labelTextStyle}>
            Phone number · with country dialling code
          </span>
          <div
            style={{
              display: "flex",
              gap: 6,
              alignItems: "stretch",
              border: "1px solid #D4DAE2",
              borderRadius: 10,
              background: "#F7F9FC",
              padding: 2,
            }}
          >
            <select
              required
              name="phone_country_code"
              defaultValue="+44"
              aria-label="Country dial code"
              data-nex-inline-reg-input-country
              style={{
                flexShrink: 0,
                background: "transparent",
                border: "none",
                color: "#0A1526",
                fontSize: 14,
                padding: "10px 6px",
                outline: "none",
                fontFamily: "inherit",
                maxWidth: 110,
              }}
            >
              {COUNTRY_DIAL_CODES.map((c) => (
                <option key={`${c.iso2}-${c.dial}`} value={c.dial}>
                  {c.flag} {c.name} {c.dial}
                </option>
              ))}
            </select>
            <input
              required
              type="tel"
              name="phone_national_number"
              placeholder="Phone number"
              autoComplete="tel-national"
              inputMode="numeric"
              minLength={5}
              maxLength={20}
              pattern="[0-9\s\-()]{5,20}"
              data-nex-inline-reg-input-phone
              style={{
                ...inputStyle,
                border: "none",
                borderRadius: 8,
                background: "transparent",
                padding: "10px 10px",
              }}
            />
          </div>
        </label>

        <label style={labelStyle}>
          <span style={labelTextStyle}>Create a password</span>
          <input
            required
            type="password"
            name="password"
            placeholder="6+ characters"
            autoComplete="new-password"
            minLength={6}
            data-nex-inline-reg-input-password
            style={inputStyle}
          />
        </label>

        <button
          type="submit"
          data-nex-inline-reg-submit
          style={{
            marginTop: 6,
            width: "100%",
            minHeight: 48,
            background: accent,
            color: "#1A120A",
            border: "none",
            borderRadius: 12,
            fontSize: 14,
            fontWeight: 900,
            letterSpacing: "0.04em",
            textTransform: "uppercase",
            cursor: "pointer",
            fontFamily: "inherit",
            boxShadow: "0 8px 20px rgba(0,0,0,0.12)",
          }}
        >
          Create Account & Send Question
        </button>

        <button
          type="button"
          data-nex-inline-reg-dismiss
          onClick={onDismiss}
          style={{
            display: "block",
            margin: "4px auto 0",
            padding: "6px 10px",
            background: "transparent",
            color: "#5A6A7E",
            fontSize: 11,
            fontWeight: 600,
            letterSpacing: "0.04em",
            border: "none",
            cursor: "pointer",
            fontFamily: "inherit",
          }}
        >
          Not now
        </button>
      </form>
    </div>,
    document.body,
  );
}

const labelStyle: React.CSSProperties = {
  display: "flex",
  flexDirection: "column",
  gap: 4,
};

const labelTextStyle: React.CSSProperties = {
  fontSize: 11,
  fontWeight: 700,
  letterSpacing: "0.04em",
  textTransform: "uppercase",
  color: "#5A6A7E",
};

const inputStyle: React.CSSProperties = {
  width: "100%",
  boxSizing: "border-box",
  padding: "10px 12px",
  borderRadius: 10,
  border: "1px solid #D4DAE2",
  background: "#F7F9FC",
  color: "#0A1526",
  fontSize: 14,
  fontFamily: "inherit",
  outline: "none",
};
