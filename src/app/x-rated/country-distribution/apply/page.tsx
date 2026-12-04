// src/app/x-rated/country-distribution/apply/page.tsx
//
// Owner-directive 2026-12-05 · dedicated application screen for the
// Country Distribution Partnership programme. The overview page
// (/x-rated/country-distribution) presents the opportunity and links
// here with a single button. This screen is the full form only —
// brief intro + XRatedDistributionApplicationClient (draft
// persistence + WhatsApp submission + confirmation view).

import * as React from "react";
import Link from "next/link";
import { XRATED } from "@/lib/nex-native/x-rated-public/palette";
import {
  XRatedHeader,
  XRatedBreadcrumb,
  XRatedPageShell,
} from "@/components/nex-native/x-rated-public/XRatedChrome";
import { XRatedDistributionApplicationClient } from "../_client";

export const dynamic = "force-dynamic";

export default function XRatedCountryDistributionApplyPage(): React.JSX.Element {
  const breadcrumb = (
    <XRatedBreadcrumb
      trail={[
        { label: "Home", href: "/x-rated" },
        { label: "Country Distribution", href: "/x-rated/country-distribution" },
        { label: "Apply" },
      ]}
    />
  );

  return (
    <XRatedPageShell
      header={<XRatedHeader breadcrumb={breadcrumb} />}
      activeTab="contact"
    >
      <section
        data-nex-xrated-distribution-apply-page
        style={{ display: "flex", flexDirection: "column", gap: 16 }}
      >
        <header style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <span
            style={{
              fontSize: 10.5,
              fontWeight: 900,
              letterSpacing: "0.22em",
              textTransform: "uppercase",
              color: XRATED.accentDeep,
            }}
          >
            Country Distribution · Application
          </span>
          <h1
            style={{
              margin: 0,
              fontSize: 24,
              lineHeight: 1.2,
              fontWeight: 900,
              letterSpacing: "0.005em",
              color: XRATED.inkPrimary,
            }}
          >
            Apply for Country Distribution
          </h1>
          <p
            style={{
              margin: 0,
              color: XRATED.inkBody,
              fontSize: 14,
              lineHeight: 1.55,
            }}
          >
            Tell us about your business and the market you want to develop.
            Our team will review your application and discuss whether a
            distribution partnership is appropriate.
          </p>
          <p
            style={{
              margin: 0,
              color: XRATED.inkDim,
              fontSize: 12.5,
              lineHeight: 1.55,
              fontStyle: "italic",
            }}
          >
            Submission does not automatically grant distribution rights,
            territory exclusivity or wholesale pricing. Any partnership
            requires a separately agreed written distribution agreement.
          </p>
          <Link
            href="/x-rated/country-distribution"
            style={{
              color: XRATED.accentDeep,
              fontSize: 12,
              fontWeight: 800,
              letterSpacing: "0.04em",
              textTransform: "uppercase",
              textDecoration: "underline",
              alignSelf: "flex-start",
            }}
          >
            ← Back to overview
          </Link>
        </header>

        <XRatedDistributionApplicationClient />
      </section>
    </XRatedPageShell>
  );
}
