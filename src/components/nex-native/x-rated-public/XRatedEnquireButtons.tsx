// src/components/nex-native/x-rated-public/XRatedEnquireButtons.tsx
//
// Owner directive 2026-12-05 (revised) · WhatsApp-only enquiry. The
// catalogue funnels every enquiry through WhatsApp — email is OUT.
// The button degrades gracefully when the WhatsApp number is still
// a TODO_ placeholder · it renders as a disabled chip with a
// "pending" label instead of a dead link.

import * as React from "react";
import { XRATED } from "@/lib/nex-native/x-rated-public/palette";
import {
  whatsappLink,
  type EnquiryContext,
} from "@/lib/nex-native/x-rated-public/contact-links";
import {
  XRATED_DISPLAY_PHONE,
  isConfigured,
} from "@/lib/nex-native/x-rated-public/config";

export interface XRatedEnquireButtonsProps {
  readonly context?: EnquiryContext;
  /** Retained for API continuity · WhatsApp-only now so layout no
   *  longer splits side-by-side. Kept so existing call sites compile. */
  readonly layout?: "stack" | "inline";
  /** Optional caption shown underneath (phone number etc.). */
  readonly showPhone?: boolean;
}

export function XRatedEnquireButtons({
  context = {},
  layout = "stack",
  showPhone = false,
}: XRatedEnquireButtonsProps): React.JSX.Element {
  const wa = whatsappLink(context);
  const phoneConfigured = isConfigured(XRATED_DISPLAY_PHONE);
  return (
    <div
      data-nex-xrated-enquire-buttons
      style={{
        display: "flex",
        flexDirection: "column",
        gap: 10,
      }}
    >
      <WhatsAppButton href={wa} />
      {showPhone ? (
        <div
          data-nex-xrated-phone-line
          style={{
            marginTop: 4,
            textAlign: "center",
            fontSize: 12,
            color: XRATED.inkDim,
          }}
        >
          {phoneConfigured ? (
            <>Or call us at <strong style={{ color: XRATED.inkPrimary }}>{XRATED_DISPLAY_PHONE}</strong></>
          ) : (
            <span>Phone number coming soon</span>
          )}
        </div>
      ) : null}
    </div>
  );
}

function WhatsAppButton({ href }: { readonly href: string | null }): React.JSX.Element {
  const disabled = href === null;
  const common: React.CSSProperties = {
    textDecoration: "none",
    textAlign: "center",
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    padding: "14px 18px",
    borderRadius: 999,
    fontSize: 14,
    fontWeight: 900,
    letterSpacing: "0.02em",
    minHeight: 48,
  };
  if (disabled) {
    return (
      <span
        data-nex-xrated-whatsapp-cta
        data-disabled="1"
        aria-disabled="true"
        title="WhatsApp number not yet configured · update src/lib/nex-native/x-rated-public/config.ts"
        style={{
          ...common,
          background: XRATED.bgSoft,
          color: XRATED.inkMuted,
          border: `1px dashed ${XRATED.border}`,
          cursor: "not-allowed",
        }}
      >
        <span aria-hidden>💬</span>
        Chat on WhatsApp · pending
      </span>
    );
  }
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      data-nex-xrated-whatsapp-cta
      style={{
        ...common,
        background: XRATED.whatsapp,
        color: XRATED.whatsappInk,
        border: `1px solid ${XRATED.whatsappDeep}`,
      }}
    >
      <span aria-hidden>💬</span>
      Chat on WhatsApp
    </a>
  );
}

