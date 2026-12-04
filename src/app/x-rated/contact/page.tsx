// src/app/x-rated/contact/page.tsx
//
// Owner directive 2026-12-05 · Order-Enquiry Model + Navigation
// Doctrine. Renames the former /x-rated/enquire route to /contact
// because the drawer entry is "Contact Us". Content is identical
// WhatsApp-rail contact (checkmark rondel · supporting line ·
// WhatsApp + email CTAs · display phone · brand footer). The old
// /enquire route now redirects here so any existing links or
// bookmarks survive.

import * as React from "react";
import { XRATED } from "@/lib/nex-native/x-rated-public/palette";
import {
  XRATED_BRAND_NAME,
  isContactFullyConfigured,
} from "@/lib/nex-native/x-rated-public/config";
import {
  XRatedHeader,
  XRatedPageShell,
} from "@/components/nex-native/x-rated-public/XRatedChrome";
import { XRatedEnquireButtons } from "@/components/nex-native/x-rated-public/XRatedEnquireButtons";

export const dynamic = "force-dynamic";

export default function XRatedContactPage(): React.JSX.Element {
  const configured = isContactFullyConfigured();
  return (
    <XRatedPageShell header={<XRatedHeader />} activeTab="contact">
      <section
        data-nex-xrated-contact-root
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          gap: 20,
          paddingTop: 20,
          textAlign: "center",
        }}
      >
        <span
          aria-hidden
          style={{
            width: 90,
            height: 90,
            borderRadius: 999,
            background: XRATED.whatsapp,
            color: XRATED.whatsappInk,
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            fontSize: 44,
            fontWeight: 900,
            boxShadow: XRATED.shadowLift,
          }}
        >
          ✓
        </span>
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <h1
            style={{
              margin: 0,
              fontSize: 24,
              fontWeight: 900,
              color: XRATED.inkPrimary,
              letterSpacing: "0.01em",
            }}
          >
            Contact X-Rated Belts
          </h1>
          <p
            style={{
              margin: 0,
              color: XRATED.inkDim,
              fontSize: 14,
              lineHeight: 1.5,
              maxWidth: 360,
            }}
          >
            Questions, pricing, availability or bulk quotes — get in touch
            directly. We reply on WhatsApp during business hours.
          </p>
        </div>
        <div style={{ width: "100%", maxWidth: 360, display: "flex", flexDirection: "column", gap: 12 }}>
          <XRatedEnquireButtons
            context={{ subject: "Catalogue enquiry" }}
            layout="stack"
            showPhone
          />
          {!configured ? (
            <div
              role="status"
              data-nex-xrated-pending
              style={{
                padding: "10px 12px",
                borderRadius: 10,
                background: XRATED.accentSoft,
                border: `1px dashed ${XRATED.accentDeep}`,
                color: XRATED.accentDeep,
                fontSize: 11.5,
                lineHeight: 1.45,
                textAlign: "left",
              }}
            >
              <strong>Contact details pending.</strong> WhatsApp number
              and phone are placeholders. Set the real values in{" "}
              <code
                style={{
                  background: XRATED.bgCard,
                  padding: "1px 5px",
                  borderRadius: 4,
                  fontSize: 10.5,
                }}
              >
                src/lib/nex-native/x-rated-public/config.ts
              </code>{" "}
              to activate every Enquire button sitewide.
            </div>
          ) : null}
        </div>
        <div
          data-nex-xrated-contact-footer
          style={{
            marginTop: 10,
            padding: "14px 18px",
            borderTop: `1px solid ${XRATED.border}`,
            fontSize: 11,
            fontWeight: 800,
            letterSpacing: "0.3em",
            color: XRATED.inkDim,
            textTransform: "uppercase",
          }}
        >
          {XRATED_BRAND_NAME}
        </div>
      </section>
    </XRatedPageShell>
  );
}
