// src/app/x-rated/order-enquiry/page.tsx
//
// Owner-directive 2026-12-05 · My Order Enquiry (5th drawer link).
// Server page shell + client body. Reads products from the shared
// nex_cart_v1 localStorage key (X-Rated slice only) · collects
// customer details · submits a formatted WhatsApp enquiry · creates
// NO server-side order record and reserves NO stock.

import * as React from "react";
import { XRATED } from "@/lib/nex-native/x-rated-public/palette";
import {
  XRatedHeader,
  XRatedBreadcrumb,
  XRatedPageShell,
} from "@/components/nex-native/x-rated-public/XRatedChrome";
import { XRatedOrderEnquiryClient } from "./_client";

export const dynamic = "force-dynamic";

export default function XRatedOrderEnquiryPage(): React.JSX.Element {
  const breadcrumb = (
    <XRatedBreadcrumb
      trail={[
        { label: "Home", href: "/x-rated" },
        { label: "My Order Enquiry" },
      ]}
    />
  );
  return (
    <XRatedPageShell
      header={<XRatedHeader breadcrumb={breadcrumb} />}
      activeTab="contact"
    >
      <section data-nex-xrated-order-enquiry-page>
        <h1
          style={{
            margin: "0 0 4px",
            fontSize: 22,
            fontWeight: 900,
            letterSpacing: "0.01em",
            color: XRATED.inkPrimary,
          }}
        >
          My Order Enquiry
        </h1>
        <p
          style={{
            margin: "0 0 14px",
            color: XRATED.inkDim,
            fontSize: 13,
            lineHeight: 1.5,
          }}
        >
          Review your selected products, add your contact and delivery
          details, then submit your enquiry. We'll confirm availability,
          lead time and payment arrangements before anything proceeds.
        </p>
        <XRatedOrderEnquiryClient />
      </section>
    </XRatedPageShell>
  );
}
