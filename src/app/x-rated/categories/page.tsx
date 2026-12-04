// src/app/x-rated/categories/page.tsx
//
// Owner directive 2026-12-05 · screen 2 of the reference. Vertical
// list of categories, each a large tile with cover image on the left
// and category name + chevron on the right. Tapping any tile opens
// the category page (screen 3).

import * as React from "react";
import { XRATED } from "@/lib/nex-native/x-rated-public/palette";
import { loadXRatedCatalogue } from "@/lib/nex-native/x-rated-public/catalogue-data";
import {
  XRatedHeader,
  XRatedBreadcrumb,
  XRatedPageShell,
} from "@/components/nex-native/x-rated-public/XRatedChrome";
import { XRatedCategoryTile } from "@/components/nex-native/x-rated-public/XRatedCategoryTile";

export const dynamic = "force-dynamic";

export default async function XRatedCategoriesPage(): Promise<React.JSX.Element> {
  const catalogue = await loadXRatedCatalogue();
  const breadcrumb = (
    <XRatedBreadcrumb
      trail={[{ label: "Home", href: "/x-rated" }, { label: "Categories" }]}
    />
  );
  return (
    <XRatedPageShell
      header={<XRatedHeader breadcrumb={breadcrumb} />}
      activeTab="categories"
    >
      <section>
        <h1
          style={{
            margin: "0 0 4px",
            fontSize: 24,
            fontWeight: 900,
            letterSpacing: "0.01em",
            color: XRATED.inkPrimary,
          }}
        >
          Categories
        </h1>
        <p
          style={{
            margin: "0 0 14px",
            color: XRATED.inkDim,
            fontSize: 13,
          }}
        >
          Browse our product categories
        </p>
        {catalogue.sections.length === 0 ? (
          <div
            style={{
              padding: "28px 16px",
              borderRadius: 14,
              background: XRATED.bgSoft,
              border: `1px dashed ${XRATED.border}`,
              color: XRATED.inkDim,
              textAlign: "center",
              fontSize: 13,
              lineHeight: 1.5,
            }}
          >
            No categories yet. Add product sections in HQ to populate this
            list.
          </div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            {catalogue.sections.map((s) => (
              <XRatedCategoryTile
                key={s.id}
                name={s.name}
                href={`/x-rated/category/${s.id}`}
                coverImageUrl={s.coverImageUrl}
                productCount={s.leadProducts.length}
              />
            ))}
          </div>
        )}
      </section>
    </XRatedPageShell>
  );
}
