// src/app/x-rated/search/page.tsx
//
// Owner directive 2026-12-05 · search tab (bottom bar on every
// screen). Server-component page that reads `?q=` from the URL,
// filters the catalogue, and renders the result grid. Submitting
// the <form> is the whole interaction · no client component needed.

import * as React from "react";
import { XRATED } from "@/lib/nex-native/x-rated-public/palette";
import {
  loadXRatedCatalogue,
  searchProducts,
} from "@/lib/nex-native/x-rated-public/catalogue-data";
import {
  XRatedHeader,
  XRatedBreadcrumb,
  XRatedPageShell,
} from "@/components/nex-native/x-rated-public/XRatedChrome";
import { XRatedProductGrid } from "@/components/nex-native/x-rated-public/XRatedProductCard";

export const dynamic = "force-dynamic";

type SearchParams = Record<string, string | string[] | undefined>;

export default async function XRatedSearchPage({
  searchParams,
}: {
  readonly searchParams: Promise<SearchParams>;
}): Promise<React.JSX.Element> {
  const params = await searchParams;
  const qRaw = params["q"];
  const q = Array.isArray(qRaw) ? qRaw[0] ?? "" : (qRaw ?? "");
  const catalogue = await loadXRatedCatalogue();
  const results = searchProducts(catalogue, q);
  const breadcrumb = (
    <XRatedBreadcrumb
      trail={[{ label: "Home", href: "/x-rated" }, { label: "Search" }]}
    />
  );
  return (
    <XRatedPageShell
      header={<XRatedHeader breadcrumb={breadcrumb} />}
      activeTab="search"
    >
      <section>
        <h1
          style={{
            margin: "0 0 10px",
            fontSize: 22,
            fontWeight: 900,
            color: XRATED.inkPrimary,
            letterSpacing: "0.01em",
          }}
        >
          Search
        </h1>
        <form
          method="get"
          action="/x-rated/search"
          role="search"
          style={{
            display: "flex",
            gap: 8,
            marginBottom: 14,
          }}
        >
          <input
            type="search"
            name="q"
            defaultValue={q}
            placeholder="Search belts, lanyards, tools…"
            aria-label="Search the X-Rated catalogue"
            style={{
              flex: 1,
              padding: "12px 14px",
              borderRadius: 999,
              border: `1px solid ${XRATED.border}`,
              background: XRATED.bgCard,
              color: XRATED.inkPrimary,
              fontSize: 14,
              outline: "none",
            }}
          />
          <button
            type="submit"
            style={{
              padding: "12px 18px",
              borderRadius: 999,
              background: XRATED.accent,
              color: XRATED.accentInk,
              border: `1px solid ${XRATED.accentDeep}`,
              fontWeight: 900,
              fontSize: 12,
              letterSpacing: "0.04em",
              textTransform: "uppercase",
              cursor: "pointer",
            }}
          >
            Search
          </button>
        </form>
        <p
          style={{
            margin: "0 0 12px",
            color: XRATED.inkDim,
            fontSize: 12,
          }}
        >
          {q.trim()
            ? `${results.length} result${results.length === 1 ? "" : "s"} for “${q.trim()}”`
            : `${results.length} products in the catalogue`}
        </p>
        <XRatedProductGrid products={results} />
      </section>
    </XRatedPageShell>
  );
}
