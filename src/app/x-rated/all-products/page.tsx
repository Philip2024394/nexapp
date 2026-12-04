// src/app/x-rated/all-products/page.tsx
//
// Owner directive 2026-12-05 · Order-Enquiry Model + Navigation
// Doctrine · fourth drawer link. Shows every live family-lead
// product grouped by its category. Within each category the
// products are alphabetical by name.
//
// 2026-12-05 revision · owner request: remove the sticky horizontal
// category jump-to bar and the per-category count badges · add a
// product search input instead. The filter lives in a client
// component (`_search-client.tsx`) so the server fetch + grouped
// catalogue payload remains the same.

import * as React from "react";
import { XRATED } from "@/lib/nex-native/x-rated-public/palette";
import { loadXRatedCatalogue } from "@/lib/nex-native/x-rated-public/catalogue-data";
import {
  XRatedHeader,
  XRatedBreadcrumb,
  XRatedPageShell,
} from "@/components/nex-native/x-rated-public/XRatedChrome";
import { XRatedAllProductsSearch } from "./_search-client";

export const dynamic = "force-dynamic";

export default async function XRatedAllProductsPage(): Promise<React.JSX.Element> {
  const catalogue = await loadXRatedCatalogue();
  const sections = catalogue.sections.filter((s) => s.leadProducts.length > 0);
  const totalProducts = sections.reduce((n, s) => n + s.leadProducts.length, 0);
  const breadcrumb = (
    <XRatedBreadcrumb
      trail={[
        { label: "Home", href: "/x-rated" },
        { label: "All Products" },
      ]}
    />
  );
  return (
    <XRatedPageShell
      header={<XRatedHeader breadcrumb={breadcrumb} />}
      activeTab="categories"
    >
      <section data-nex-xrated-all-products-root>
        <h1
          style={{
            margin: "0 0 4px",
            fontSize: 22,
            fontWeight: 900,
            letterSpacing: "0.01em",
            color: XRATED.inkPrimary,
          }}
        >
          All Products
        </h1>
        <p
          style={{
            margin: "0 0 14px",
            color: XRATED.inkDim,
            fontSize: 13,
          }}
        >
          {sections.length === 0
            ? "No live products yet."
            : `${totalProducts} product${totalProducts === 1 ? "" : "s"} across ${sections.length} categor${sections.length === 1 ? "y" : "ies"}`}
        </p>

        {sections.length === 0 ? (
          <div
            data-nex-xrated-all-products-empty
            style={{
              padding: "24px 18px",
              borderRadius: 12,
              border: `1px dashed ${XRATED.border}`,
              background: XRATED.bgCard,
              color: XRATED.inkDim,
              textAlign: "center",
              fontSize: 13,
            }}
          >
            The catalogue is still being prepared. Check back soon or{" "}
            <a
              href="/x-rated/contact"
              style={{
                color: XRATED.accentDeep,
                fontWeight: 800,
                textDecoration: "underline",
              }}
            >
              contact us
            </a>{" "}
            for a direct enquiry.
          </div>
        ) : (
          <XRatedAllProductsSearch sections={sections} />
        )}
      </section>
    </XRatedPageShell>
  );
}
